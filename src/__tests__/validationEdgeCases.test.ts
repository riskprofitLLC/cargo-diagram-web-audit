// Дополнительные тесты validation.ts: граничные случаи, open PS, полувагоны, сцеп.
import { describe, it, expect } from "vitest";
import { validateRequest, validateWarnings } from "../validation";
import type { CalcRequest, WagonInfo } from "../api/types";

const COVERED: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
};

const PLATFORM: WagonInfo = {
  wagon_id: "13-401", type: "open",
  inner: { length: 13300, width: 2770 },
  payload_t: 70, tare_t: 21, tare_ct_mm: 800,
  bogie_wheelbase_mm: 9720, board_height_mm: 500,
};

const GONDOLA: WagonInfo = {
  wagon_id: "12-132", type: "open", open_kind: "gondola",
  inner: { length: 12750, width: 2911, height: 2365 },
  wall_height_mm: 2365,
  floor_height_urg: 1415,
  payload_t: 69, tare_t: 25, tare_ct_mm: 1130,
  bogie_wheelbase_mm: 8650,
};

const base = (items: CalcRequest["items"], wagon: WagonInfo = COVERED): CalcRequest => ({
  wagon_id: wagon.wagon_id, goal: "max_fit", time_limit_s: 5, items,
});

const boxItem = (overrides: Partial<CalcRequest["items"][0]> = {}): CalcRequest["items"][0] => ({
  type_id: "a", length: 600, width: 400, height: 400, mass: 20, quantity: 1, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"],
  ...overrides,
});

describe("валидация: пределы совпадают с контрактом сервера", () => {
  it("масса и габариты больше нуля, но меньше единицы, проходят — сервер их принимает", () => {
    // контракт /v1/calc: length/width/height/mass — float gt=0. Предпроверка
    // требовала «больше нуля», а отсекала всё, что меньше 1: мелкая деталь
    // массой 0,4 кг получала отказ с сообщением «масса должна быть больше нуля» —
    // причину, не совпадающую с введённым значением
    const item = boxItem({ mass: 0.4, length: 600, width: 400, height: 400 });
    expect(validateRequest(base([item]), COVERED)).toEqual([]);
  });

  it("ноль и отрицательные по-прежнему отклоняются", () => {
    for (const v of [0, -1]) {
      const errs = validateRequest(base([boxItem({ mass: v })]), COVERED);
      expect(errs.some((e) => e.field === "mass"), String(v)).toBe(true);
    }
  });
});

describe("validation: граничные случаи", () => {
  it("time_limit_s: дробное значение → ошибка", () => {
    const req = base([boxItem()], COVERED);
    Object.defineProperty(req, "time_limit_s", { value: 30.5, writable: true, configurable: true });
    const errs = validateRequest(req, COVERED);
    expect(errs.some((e) => e.field === "time_limit_s")).toBe(true);
  });

  it("time_limit_s: 0 → ошибка", () => {
    const req = base([boxItem()], COVERED);
    req.time_limit_s = 0;
    expect(validateRequest(req, COVERED).some((e) => e.field === "time_limit_s")).toBe(true);
  });

  it("time_limit_s: 601 → ошибка", () => {
    const req = base([boxItem()], COVERED);
    req.time_limit_s = 601;
    expect(validateRequest(req, COVERED).some((e) => e.field === "time_limit_s")).toBe(true);
  });

  it("крытый вагон: груз влезает поворотом (3000×400×400)", () => {
    const req = base([boxItem({ length: 3000, width: 400, height: 400, mass: 20, max_load_on_top: 0 })], COVERED);
    expect(validateRequest(req, COVERED).filter((e) => e.message.includes("не влезает"))).toEqual([]);
  });

  it("крытый вагон: груз не влезает ни в одной ориентации", () => {
    const req = base([boxItem({ length: 20000, width: 400, height: 400, mass: 20, max_load_on_top: 0 })], COVERED);
    expect(validateRequest(req, COVERED).some((e) => e.message.includes("не влезает"))).toBe(true);
  });

  it("платформа (open): груз без высоты кузова — проверка только L×W", () => {
    const req = base([boxItem({ length: 13000, width: 2700, height: 5000, mass: 20, max_load_on_top: 0 })], PLATFORM);
    expect(validateRequest(req, PLATFORM).filter((e) => e.message.includes("не влезает"))).toEqual([]);
  });

  it("платформа: груз шире пола в любой ориентации → ошибка", () => {
    const req = base([boxItem({ length: 10000, width: 2800, height: 2800, mass: 20, max_load_on_top: 0 })], PLATFORM);
    expect(validateRequest(req, PLATFORM).some((e) => e.message.includes("не влезает"))).toBe(true);
  });

  it("полувагон (gondola): предел высоты = inner.height (стенки)", () => {
    const req = base([boxItem({ length: 12000, width: 2800, height: 2400, mass: 20, max_load_on_top: 0 })], GONDOLA);
    expect(validateRequest(req, GONDOLA).some((e) => e.message.includes("не влезает"))).toBe(true);
    const req2 = base([boxItem({ length: 12000, width: 2800, height: 2300, mass: 20, max_load_on_top: 0 })], GONDOLA);
    expect(validateRequest(req2, GONDOLA).filter((e) => e.message.includes("не влезает"))).toEqual([]);
  });

  it("масса: отрицательная/нулевая → ошибка", () => {
    const req = base([boxItem({ mass: 0 })], COVERED);
    expect(validateRequest(req, COVERED).some((e) => e.field === "mass")).toBe(true);
  });

  it("quantity: отрицательная/нулевая → ошибка", () => {
    const req = base([boxItem({ quantity: 0 })], COVERED);
    expect(validateRequest(req, COVERED).some((e) => e.field === "quantity")).toBe(true);
  });

  it("габариты: отрицательные/нулевые → ошибки по каждому полю", () => {
    const req = base([boxItem({ length: -1, width: 0, height: 400, mass: 20, max_load_on_top: 0 })], COVERED);
    const errs = validateRequest(req, COVERED);
    expect(errs.some((e) => e.field === "length")).toBe(true);
    expect(errs.some((e) => e.field === "width")).toBe(true);
  });

  it("суммарная масса > грузоподъёмности → ошибка", () => {
    const req = base([boxItem({ length: 600, width: 400, height: 400, mass: 1000, quantity: 100, max_load_on_top: 0 })], COVERED);
    expect(validateRequest(req, COVERED).some((e) => e.message.includes("грузоподъёмность"))).toBe(true);
  });

  it("дубль type_id (с пробелами) → ошибка", () => {
    const req = base([
      boxItem({ max_load_on_top: 0 }),
      boxItem({ type_id: "  a  ", max_load_on_top: 0 }),
    ], COVERED);
    expect(validateRequest(req, COVERED).some((e) => e.message.includes("Дубль"))).toBe(true);
  });

  it("пустой массив items → ошибка с причиной и действием", () => {
    const req = base([], COVERED);
    const errs = validateRequest(req, COVERED);
    expect(errs.some((e) => e.item === undefined && e.field === undefined)).toBe(true);
    // называем причину и что делать: добавить груз из справочника или кнопкой
    expect(errs.some((e) => /нет ни одного груза/.test(e.message) && /добавьте/i.test(e.message))).toBe(true);
  });

  it("validateWarnings: max_load_on_top=null → предупреждение", () => {
    const req = base([boxItem({ max_load_on_top: null })], COVERED);
    expect(validateWarnings(req)).toHaveLength(1);
    expect(validateWarnings(req)[0]).toContain("нагрузка сверху");
  });

  it("validateWarnings: max_load_on_top=0 → предупреждений нет", () => {
    const req = base([boxItem({ max_load_on_top: 0 })], COVERED);
    expect(validateWarnings(req)).toEqual([]);
  });

  it("validateWarnings: несколько грузов с null → несколько предупреждений", () => {
    const req = base([
      boxItem({ type_id: "a", max_load_on_top: null }),
      boxItem({ type_id: "b", max_load_on_top: null }),
    ], COVERED);
    expect(validateWarnings(req)).toHaveLength(2);
  });

  it("сцеп (coupling): вагон_id не влияет на валидацию габаритов (длина умножается на сервере)", () => {
    const req = base([
      boxItem({ type_id: "rail", length: 20000, width: 1500, height: 1500, mass: 5000, quantity: 1, stackable: false, max_load_on_top: 0, kind: "long", category: "long" }),
    ], COVERED);
    req.coupling = { wagons: 2, support: "two", cover_platforms: 2 };
    expect(validateRequest(req, COVERED).some((e) => e.message.includes("не влезает"))).toBe(true);
  });
});