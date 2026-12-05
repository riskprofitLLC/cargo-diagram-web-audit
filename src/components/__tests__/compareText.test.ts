// Причина выбора лучшей модели — только факты из таблицы сравнения.
// Модель называем человеческим названием из общего словаря, не сырым идентификатором.
import { describe, it, expect } from "vitest";
import { bestReasonText, recommendReasonText, utilizationPercent, utilizationText } from "../compareText";
import type { CompareRow } from "../../api/types";

function mk(id: string, wagons_needed: number, util: number, hw: number): CompareRow {
  return {
    wagon_id: id,
    wagons_needed,
    payload_utilization: util,
    hardware_mass_kg: hw,
    hardware_mass_total_t: (hw * wagons_needed) / 1000,
    tie_points_available: false,
  };
}

const winner = mk("11-217", 1, 0.5, 30);
const other = mk("13-401", 2, 0.25, 60);

describe("utilizationText — занятая доля грузоподъёмности", () => {
  it("комплект в несколько вагонов не показывает занятость выше  100 %", () => {
    // сервер отдаёт долю от ОДНОГО вагона: 4.8 при семи вагонах — это 480 %,
    // на экране такое выглядит как поломка
    expect(utilizationText(7, 4.8)).toBe("68.6%");
    expect(utilizationText(2, 1.6)).toBe("80.0%");
    // один вагон — доля как есть
    expect(utilizationText(1, 0.851)).toBe("85.1%");
    // неизвестное число вагонов не делим на ноль
    expect(utilizationText(0, 1.2)).toBe("120.0%");
    // то же правило числом: им пользуются причины выбора и рекомендации
    expect(utilizationPercent(3, 2.56)).toBeCloseTo(85.333,  3);
    expect(utilizationPercent(1, 0.851)).toBeCloseTo(85.1,  3);
  });
});

describe("bestReasonText", () => {
  it("перечисляет выигранные показатели с числами", () => {
    const text = bestReasonText([winner, other], "11-217");
    expect(text).toContain("вагонов нужно меньше (1)");
    expect(text).toContain("загрузка выше (50.0%)");
    expect(text).toContain("крепежа меньше (30.0 кг)");
  });

  it("молчит о показателе, где лучшая модель проигрывает", () => {
    // загрузка ниже, чем у другой модели — про загрузку не пишем
    const heavy = mk("13-401", 2, 0.9, 10);
    // модель называем полным названием из справочника, а не голым кодом
    expect(bestReasonText([winner, heavy], "11-217")).toContain(
      "вагонов нужно меньше (1)",
    );
    expect(bestReasonText([winner, heavy], "11-217")).not.toContain("загрузка");
  });

  it("равные показатели не называет выигранными: «меньше» и «выше» — только при строгом преимуществе", () => {
    // сервер при равных числе вагонов и загрузке выбирает модель по алфавиту —
    // причина выдавала «вагонов нужно меньше (1)» и «загрузка выше (50.0%)» у
    // модели, которая не меньше и не выше, а РАВНА. Ложное преимущество в
    // объяснении рекомендации
    const tieA = mk("11-217", 1, 0.5, 30);
    const tieB = mk("12-132", 1, 0.5, 30);
    const text = bestReasonText([tieA, tieB], "11-217");
    expect(text).not.toContain("вагонов нужно меньше");
    expect(text).not.toContain("загрузка выше");
    expect(text).not.toContain("крепежа меньше");
    expect(text).toContain("по итогам расчёта");
    // строгое преимущество по-прежнему называется
    const strict = bestReasonText([winner, other], "11-217");
    expect(strict).toContain("вагонов нужно меньше (1)");
  });

  it("не выдумывает причину: ни один показатель не лучше — честная общая фраза", () => {
    const bad = mk("a", 3, 0.5, 60);
    const good = mk("b", 2, 0.9, 40);
    // «a» вне справочника — название собираем из идентификатора, код не голый
    expect(bestReasonText([bad, good], "a")).toBe(
      "модель a: лучшая из сравниваемых моделей по итогам расчёта",
    );
  });

  it("причина называет загрузку на вагон, а не сырое число комплекта (v97)", () => {
    // сервер отдаёт долю от ОДНОГО вагона: у комплекта в три вагона сырое число
    // даёт 256 %, хотя таблица показывает ту же величину на вагон (85 %) — на
    // экране рядом оказывались два разных числа одного и того же показателя
    const best = mk("12-508", 3, 2.56, 20.4);
    const worse = mk("11-217", 4, 2.0, 30);
    expect(bestReasonText([best, worse], "12-508")).toContain("загрузка выше (85.3%)");
    expect(bestReasonText([best, worse], "12-508")).not.toContain("256");
    // единственная сравнимая модель — тем же правилом
    const solo = bestReasonText([best], "12-508");
    expect(solo).toContain("загрузка 85.3%");
    expect(solo).not.toContain("256");
  });

  it("для единственной модели называет её числа вместо сравнения", () => {
    const text = bestReasonText([other], "13-401");
    // название модели — из справочника («Платформа модели 13-401 …»), не голый код
    expect(text).toContain("Сравнимая модель одна — Платформа модели 13-401");
    expect(text).toContain("вагонов ".concat(String(other.wagons_needed)));
    expect(text).toContain("крепёж ".concat(String(other.hardware_mass_kg)));
  });

  it("возвращает null, если лучшая модель не выбрана или её нет в таблице", () => {
    expect(bestReasonText([winner, other], null)).toBeNull();
    expect(bestReasonText([winner, other], "нет-такой")).toBeNull();
  });
});

describe("recommendReasonText — причина рекомендации", () => {
  // та же болезнь, что в сравнении: многовагонная рекомендация печатала сырое
  // число сервера («256 %») вместо доли на вагон из таблицы (v97)
  it("рекомендация называет загрузку на вагон (v97)", () => {
    const w = (id: string, needed: number, util: number) =>
      ({ wagon_id: id, wagons_needed: needed, payload_utilization: util });
    expect(recommendReasonText([w("a", 3, 2.56), w("b", 4, 2.0)], "a")).toContain(
      "загрузка выше (85.3%)",
    );
  });

  const w = (id: string, needed: number, util: number) =>
    ({ wagon_id: id, wagons_needed: needed, payload_utilization: util });

  it("называет показатели, где рекомендленная модель не хуже остальных", () => {
    expect(recommendReasonText([w("a", 1, 0.206), w("b", 2, 0.2)], "a")).toBe(
      "Рекомендуем модель a: вагонов нужно меньше (1), загрузка выше (20.6%)",
    );
  });

  it("не выдумывает причину, когда показатели не лучше — честная общая фраза", () => {
    expect(recommendReasonText([w("a", 2, 0.2), w("b", 1, 0.9)], "a")).toBe(
      "модель a: лучшая из допустимых моделей по итогам расчёта",
    );
  });

  it("единственная допустимая модель названа причиной", () => {
    expect(recommendReasonText([w("a", 1, 0.5)], "a")).toContain("единственная допустимая модель");
  });

  it("без рекомендации причины нет", () => {
    expect(recommendReasonText([w("a", 1, 0.5), w("b", 1, 0.4)], null)).toBeNull();
    expect(recommendReasonText([w("a", 1, 0.5)], "нет-такой")).toBeNull();
  });
});
