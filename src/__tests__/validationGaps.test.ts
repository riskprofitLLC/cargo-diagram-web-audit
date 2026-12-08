// Дополнительные тесты validation.ts и utils.ts: ветки, не закрытые базовыми наборами
// (обязательные поля v2, форма металла, нечисловые масса/количество, fallback newId).
import { describe, it, expect, vi } from "vitest";
import { validateRequest, validateWarnings } from "../validation";
import { newId } from "../utils";
import type { CalcRequest, WagonInfo } from "../api/types";

const COVERED: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
};

const base = (items: CalcRequest["items"]): CalcRequest => ({
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5, items,
});

const boxItem = (overrides: Partial<CalcRequest["items"][0]> = {}): CalcRequest["items"][0] => ({
  type_id: "a", length: 600, width: 400, height: 400, mass: 20, quantity: 1,
  stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny",
  allowed_orientations: ["xyz", "yxz"],
  ...overrides,
});

describe("validation: обязательные поля v2", () => {
  it("allowed_orientations отсутствует → ошибка поля", () => {
    const item = boxItem();
    delete (item as Partial<CalcRequest["items"][0]>).allowed_orientations;
    const errs = validateRequest(base([item]), COVERED);
    expect(errs.some((e) => e.field === "allowed_orientations")).toBe(true);
    expect(errs.find((e) => e.field === "allowed_orientations")?.message)
      .toContain("ориентацию");
  });

  it("allowed_orientations пустой массив → ошибка поля", () => {
    const errs = validateRequest(base([boxItem({ allowed_orientations: [] })]), COVERED);
    expect(errs.some((e) => e.field === "allowed_orientations")).toBe(true);
  });

  it("kind не указан → ошибка поля kind", () => {
    const item = boxItem();
    delete (item as Partial<CalcRequest["items"][0]>).kind;
    expect(validateRequest(base([item]), COVERED).some((e) => e.field === "kind")).toBe(true);
  });

  it("category не указана → ошибка поля category", () => {
    const item = boxItem();
    delete (item as Partial<CalcRequest["items"][0]>).category;
    expect(validateRequest(base([item]), COVERED).some((e) => e.field === "category")).toBe(true);
  });

  it("metal без metal_form → ошибка поля metal_form", () => {
    const errs = validateRequest(
      base([boxItem({ kind: "metal", category: "metal" })]), COVERED);
    expect(errs.some((e) => e.field === "metal_form")).toBe(true);
    expect(errs.find((e) => e.field === "metal_form")?.message).toContain("связка/штабель");
  });

  it("metal с metal_form=bundle → ошибки metal_form нет", () => {
    const errs = validateRequest(
      base([boxItem({ kind: "metal", category: "metal", metal_form: "bundle" })]), COVERED);
    expect(errs.filter((e) => e.field === "metal_form")).toEqual([]);
    expect(errs).toEqual([]);
  });
});

describe("validation: объёмные грузы (liquid/bulk/dumpcar)", () => {
  // Живой /v1/catalog/cargo отдаёт эти категории с null-габаритами и массой —
  // мест у них нет. Но контракт /v1/calc (schemas/models.py) требует длину,
  // ширину, высоту и массу больше нуля у КАЖДОГО места и форму из своего
  // списка: молчаливый пропуск уводил заявку в 422 вместо расчёта по объёму
  // котла/бункеров. Предел «влезает в кузов» к ним не применяется — его
  // считает сервер по объёму кузова.
  const TANK: WagonInfo = {
    wagon_id: "15-1755", type: "tank",
    inner: { length: 10774, width: 3000, height: 3000 }, payload_t: 68,
  };

  it("наливной груз без габаритов и массы не проходит молча: поля названы ошибками", () => {
    const item = boxItem({
      type_id: "tank-diesel", length: 0, width: 0, height: 0, mass: 0,
      category: "liquid", kind:"box" as never,
    });
    delete (item as { kind?: string }).kind;
    const errs = validateRequest(base([item]), TANK);
    for (const f of ["length", "width", "height", "mass"]) {
      expect(errs.some((e) => e.field === f), f).toBe(true);
      expect(errs.find((e) => e.field === f)?.message).toMatch(/больше нуля/);
    }
    // форма груза обязательна и при наливе; категория уже задана — ошибки нет
    expect(errs.some((e) => e.field === "kind")).toBe(true);
    expect(errs.some((e) => e.field === "category")).toBe(false);
    // проверка «влезает в кузов» к наливу не применяется
    expect(errs.some((e) => /не влезает/.test(e.message))).toBe(false);
  });

  it("штучный груз с нулевыми габаритами по-прежнему отклоняется", () => {
    const item = boxItem({ length: 0 });
    const errs = validateRequest(base([item]), COVERED);
    expect(errs.some((e) => e.field === "length")).toBe(true);
  });

  it("думпкар: место крупнее кузова названо до отправки, а не отказом сервера", () => {
    // приёмка зоны «думпкар», пятый круг: сервер размещает груз думпкара МЕСТАМИ и
    // на место крупнее кузова отвечает 422 («место … крупнее кузова вагона»).
    // Панель выводила объёмные категории из геометрической проверки и молча
    // отправляла заявку, которую сервер отвергнет — причина должна быть названа
    // до расчёта, как у штучного груза
    const DUMPCAR: WagonInfo = {
      wagon_id: "31-634", type: "open", open_kind: "dumpcar",
      inner: { length: 13400, width: 3150 }, payload_t: 90,
    };
    const item = boxItem({
      type_id: "dump-rock-chunks", length: 20000, width: 600, height: 600,
      category: "dumpcar",
    });
    const errs = validateRequest(base([item]), DUMPCAR);
    expect(errs.some((e) => /не влезает/.test(e.message))).toBe(true);
    expect(errs.find((e) => /не влезает/.test(e.message))?.message).toMatch(/13400×3150/);
  });

  it("насыпной груз в хоппере с размерами: проверка «влезает в кузов» не применяется", () => {
    const HOPPER: WagonInfo = {
      wagon_id: "19-752", type: "hopper",
      inner: { length: 11920, width: 3278 }, payload_t: 71,
    };
    const item = boxItem({ type_id: "bulk-coal", category: "bulk" });
    const errs = validateRequest(base([item]), HOPPER);
    // предел считает сервер по объёму бункеров — клиент не судит габариты
    expect(errs.some((e) => /не влезает/.test(e.message))).toBe(false);
    expect(errs.filter((e) => e.field && ["length","width","height","mass"].includes(e.field))).toEqual([]);
  });
});

describe("validation: нечисловые масса и количество в сумме", () => {
  it("NaN массы не ломают сумму и не дают ложную перегрузку", () => {
    const errs = validateRequest(
      base([boxItem({ mass: Number.NaN })]), COVERED);
    // масса всё равно ≥1 проверяется отдельно
    expect(errs.some((e) => e.field === "mass")).toBe(true);
    // но суммарной перегрузки из NaN не возникает
    expect(errs.some((e) => e.message.includes("грузоподъёмность"))).toBe(false);
  });

  it("NaN количества не даёт перегрузки вагона", () => {
    const errs = validateRequest(
      base([boxItem({ quantity: Number.NaN })]), COVERED);
    expect(errs.some((e) => e.message.includes("грузоподъёмность"))).toBe(false);
    expect(errs.some((e) => e.field === "quantity")).toBe(true);
  });

  it("Infinity массы → ошибка массы и перегрузка вагона не считается молча", () => {
    const errs = validateRequest(
      base([boxItem({ mass: Number.POSITIVE_INFINITY })]), COVERED);
    expect(errs.some((e) => e.field === "mass")).toBe(true);
  });
});

describe("validationWarnings подписи без названия", () => {
  it("пустой type_id в предупреждении — «без названия»", () => {
    const req = base([boxItem({ type_id: "", max_load_on_top: null })]);
    expect(validateWarnings(req)[0]).toContain("без названия");
  });
});

describe("validationWarnings подписи без пресетных идентификаторов", () => {
  it("идентификатор справочника в предупреждении заменяется номером места", () => {
    const req = base([boxItem({ type_id: "cont-40ft-iso", max_load_on_top: null })]);
    const warn = validateWarnings(req)[0];
    expect(warn).toContain("«место 1»");
    expect(warn).not.toContain("cont-40ft-iso");
  });
});

describe("validateWarnings: год постройки против диапазона выпуска модели", () => {
  const wagonWithYears = (since?: number, until?: number): WagonInfo => ({
    wagon_id: "11-217",
    inner: { length: 13844, width: 2764, height: 2737 },
    payload_t: 68,
    ...(since !== undefined ? { production_since: since } : {}),
    ...(until !== undefined ? { production_until: until } : {}),
  });

  it("год раньше начала выпуска — предупреждение с опубликованным диапазоном", () => {
    const req = { ...base([boxItem()]), wagon_build_year: 1970 };
    const warn = validateWarnings(req, wagonWithYears(1978, 1985));
    expect(warn.some((w) => w.includes("1970") && w.includes("1978–1985"))).toBe(true);
  });

  it("год позже окончания выпуска — предупреждение тоже", () => {
    const req = { ...base([boxItem()]), wagon_build_year: 1990 };
    const warn = validateWarnings(req, wagonWithYears(1978, 1985));
    expect(warn.some((w) => w.includes("1990") && w.includes("1978–1985"))).toBe(true);
  });

  it("год внутри диапазона — предупреждения о диапазоне нет", () => {
    const req = { ...base([boxItem()]), wagon_build_year: 1980 };
    expect(validateWarnings(req, wagonWithYears(1978, 1985)).every((w) => !w.includes("вне опубликованного"))).toBe(true);
  });

  it("без вагона и без границ выпуска — предупреждения о диапазоне нет", () => {
    const req = { ...base([boxItem()]), wagon_build_year: 1990 };
    expect(validateWarnings(req).every((w) => !w.includes("вне опубликованного"))).toBe(true);
    expect(validateWarnings(req, wagonWithYears()).every((w) => !w.includes("вне опубликованного"))).toBe(true);
  });
});

describe("utils.newId без crypto.randomUUID", () => {
  it("fallback-ветка генерирует UUID v4 без крипто-API", () => {
    vi.stubGlobal("crypto", { randomUUID:
() =>
"FIXED-UUID" });
    expect(newId()).toBe("FIXED-UUID");
    vi.stubGlobal("crypto", {});
    try {
      const id = newId();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      // версия всегда «4», вариант — старшие биты установлены
      expect(id[14]).toBe("4");
      expect(["8", "9", "a", "b"]).toContain(id[19]);
      // разные вызовы дают разные строки
      expect(new Set([newId(), newId(), newId()]).size).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});