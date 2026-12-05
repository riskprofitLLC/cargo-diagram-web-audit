// Сводка мультивагонного расчёта: строка на каждый вагон, статус и причина отказа.
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MultiSummary } from "../MultiSummary";
import type { MultiWagonResult, Plan } from "../../api/types";

function plan(over: Partial<Plan>): Plan {
  return {
    plan_id: "p1",
    wagon_id: "11-217",
    placed: [],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "TYPICAL_SCHEME", checks: [] },
    result_status: "SUCCESS",
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "PASSED",
    failure_reason: [],
    warnings: [],
    versions: {},
    ...over,
  };
}

function multi(over: Partial<MultiWagonResult>): MultiWagonResult {
  return {
    wagon_id: "11-217",
    total_wagons: 2,
    estimated_min: 2,
    plans: [],
    unplaced: [],
    all_placed: true,
    ...over,
  };
}

/** Мультивагонный расчёт может набрать разные модели: строка сводки обязана
 *  назвать модель, а не только номер вагона в комплекте. */
const MIXED_MULTI = {
  wagon_id: "11-217",
  total_wagons:  2,
  estimated_min:  2,
  all_placed: true,
  unplaced: [],
  plans: [
    plan({ plan_id: "w1", wagon_id: "11-217" }),
    plan({ plan_id: "w2", wagon_id: "12-132", result_status: "PARTIALLY_PLACED" }),
  ],
};

describe("MultiSummary", () => {
  it("строка на каждый вагон с числом мест и массой", () => {
    render(
      <MultiSummary
        multi={multi({
          plans: [
            plan({
              plan_id: "w1",
              placed: [
                { type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", mass: 20000 },
                { type_id: "box", index: 2, x: 0, y: 0, z: 0, orientation: "xyz", mass: 10000 },
              ],
            }),
            plan({ plan_id: "w2", result_status: "PARTIALLY_PLACED" }),
          ],
        })}
      />,
    );
    expect(screen.getByText("Вагоны комплекта (2)")).toBeInTheDocument();
    // ЦМ-943 расшифрован при первом показе: правила перевозки грузов
    expect(screen.getByText(/минимальное число вагонов по правилам перевозки грузов \(ТУ ЦМ-943, глава 10\)/)).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    // шапка + по строке на вагон
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toContain("30.0"); // масса груза первого вагона, т
    expect(screen.getByText("размещено полностью")).toBeInTheDocument();
    expect(screen.getByText("размещено частично")).toBeInTheDocument();
  });

  it("отказ вагона показан текстом причины, а не сырым кодом", () => {
    render(
      <MultiSummary
        multi={multi({
          plans: [
            plan({
              plan_id: "w1",
              result_status: "FAILED",
              failure_reason: [
                { code: "OVERLOAD", objects: [] },
                { code: "OVERLOAD", objects: [] },
                { code: "CT_OUT_OF_ZONE", objects: [] },
              ],
            }),
          ],
        })}
      />,
    );
    // одинаковые коды схлопнуты со счётчиком, текст причины вместо кода
    expect(screen.getByText(/Превышена грузоподъёмность.*\u00d72/)).toBeInTheDocument();
    expect(screen.getByText(/Центр тяжести вне допустимой зоны/)).toBeInTheDocument();
    expect(screen.queryByText("OVERLOAD")).not.toBeInTheDocument();
  });

  it("причина отказа словами (v298): reason сервера виден в ячейке статуса", () => {
    render(
      <MultiSummary
        multi={multi({
          plans: [
            plan({
              plan_id: "w1",
              result_status: "FAILED",
              failure_reason: [
                {
                  code: "МЕСТО_ЗАБЛОКИРОВАНО",
                  objects: [],
                  reason: "высота дверного проёма модели не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА)",
                },
              ],
            }),
          ],
        })}
      />,
    );
    expect(screen.getByText(/Причина: высота дверного проёма модели не размечена/)).toBeInTheDocument();
    expect(screen.queryByText(/ТРЕБУЕТСЯ/)).not.toBeInTheDocument();
  });

  it("у цистерны причина отказа по проёму названа без совета про дверь", () => {
    render(
      <MultiSummary
        hasDoor={false}
        multi={multi({
          plans: [
            plan({
              plan_id: "w1",
              result_status: "FAILED",
              failure_reason: [{ code: "МЕСТО_ЗАБЛОКИРОВАНО", objects: [] }],
            }),
          ],
        })}
      />,
    );
    expect(screen.getByText(/Проёма для грузовых мест у этой модели нет/)).toBeInTheDocument();
  });

  it("статус вне контракта — человеческой фразой, сырой код только в подсказке", () => {
    render(
      <MultiSummary
        multi={multi({
          plans: [plan({ plan_id: "w1", result_status: "WEIRD_STATUS" as Plan["result_status"] })],
        })}
      />,
    );
    expect(screen.getByTitle("WEIRD_STATUS")).toBeInTheDocument();
    expect(screen.queryByText("WEIRD_STATUS")).not.toBeInTheDocument();
    expect(screen.queryByText("undefined")).not.toBeInTheDocument();
  });

  it("вагоны с одинаковым номером плана не дают дублей ключей строк", () => {
    // мультивагонный расчёт приходит с номером «local» у каждого вагона: ключ
    // по одному plan_id давал React-предупреждение о дублях и путал строки
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <MultiSummary
        multi={multi({
          total_wagons: 3,
          plans: [
            plan({ plan_id: "local", placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", mass: 10000 }] }),
            plan({ plan_id: "local" }),
            plan({ plan_id: "local" }),
          ],
        })}
      />,
    );
    // шапка + по строке на каждый вагон комплекта
    expect(screen.getAllByRole("row")).toHaveLength(4);
    const dup = err.mock.calls.some((c) => /same key/.test(String(c[0])));
    expect(dup, "React сообщил о двух строках с одним ключом").toBe(false);
    err.mockRestore();
  });

  it("неразмещённый груз комплекта назван в сводке", () => {
    render(
      <MultiSummary
        multi={multi({
          all_placed: false,
          unplaced: [{ type_id: "box-1200x800x600", quantity: 3, reason: "does_not_fit" }],
        })}
      />,
    );
    const line = screen.getByText(/Не поместилось ни в один вагон/).textContent ?? "";
    // код пресета не показываем — название из справочника (v77)
    expect(line).toContain("Ящик 1200×800×600×3");
    expect(line).not.toContain("box-1200x800x600");
  });
});

describe("MultiSummary — не поместившийся груз с причиной (v76)", () => {
  it("причина «не поместилось» — словами, а не кодом", () => {
    render(
      <MultiSummary
        multi={multi({
          all_placed: false,
          unplaced: [{ type_id: "box-1200x800x600", quantity: 3, reason: "does_not_fit" }],
        })}
      />,
    );
    expect(screen.getByText(/Не поместилось ни в один вагон/).textContent).toContain("не влезает по габаритам");
    expect(screen.queryByText("does_not_fit")).not.toBeInTheDocument();
  });

  it("мультивагон без причины у невошедшего — честный факт, а не «неизвестный код»", () => {
    // /v1/calc/multi отдаёт unplaced без reason — панель не должна утверждать,
    // что причина «не расшифрована» и её надо передавать разработчикам
    render(
      <MultiSummary
        multi={multi({
          all_placed: false,
          unplaced: [{ type_id: "box-1200x800x600", quantity: 3 }],
        })}
      />,
    );
    const line = screen.getByText(/Не поместилось ни в один вагон/).textContent ?? "";
    expect(line).toContain("причина не названа сервером");
    expect(line).not.toContain("не расшифрована");
  });

  it("кнопка «показать» отдаёт план этого вагона комплекта (v124)", () => {
    // места, последовательность и ведомость любого вагона комплекта должны быть
    // доступны: без кнопки сводка оставалась снимком только первого вагона
    const second = plan({ plan_id: "w2", wagon_id: "13-401" });
    const onShowPlan = vi.fn();
    render(
      <MultiSummary
        multi={multi({ plans: [plan({ plan_id: "w1" }), second] })}
        onShowPlan={onShowPlan}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Показать план вагона 2 комплекта" }));
    expect(onShowPlan).toHaveBeenCalledWith(second);
  });

  it("показанный вагон помечен aria-pressed, остальные — нет", () => {
    render(
      <MultiSummary
        multi={multi({ plans: [plan({ plan_id: "w1" }), plan({ plan_id: "w2" })] })}
        onShowPlan={vi.fn()}
        shownIndex={1}
      />,
    );
    expect(screen.getByRole("button", { name: "Показать план вагона 2 комплекта" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Показать план вагона 1 комплекта" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("без onShowPlan кнопок показа нет — сводка остаётся снимком", () => {
    render(<MultiSummary multi={multi({ plans: [plan({ plan_id: "w1" })] })} />);
    expect(screen.queryByRole("button", { name: /Показать план вагона/ })).not.toBeInTheDocument();
  });

  it("строка сводки называет модель вагона, а не только его номер (v85)", () => {
    render(<MultiSummary multi={MIXED_MULTI as unknown as MultiWagonResult} />);
    // модель из справочника — полным названием, вне справочника — «модель NNN»
    expect(screen.getByText(/Крытый вагон модели 11-217/)).toBeInTheDocument();
    expect(screen.getByText(/Полувагон модели 12-132/)).toBeInTheDocument();
    // точный идентификатор и порядок вагона остаются в подсказке строки
    const first = screen.getAllByTitle(/вагон \d комплекта; модель:/)[0];
    expect(first).toHaveAttribute("title", "вагон 1 комплекта; модель: 11-217");
  });
});
