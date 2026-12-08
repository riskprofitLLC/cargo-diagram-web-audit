// Пределы входа сервера (app/limits.py): MAX_ITEMS_TYPES=50, MAX_TOTAL_ITEMS=10000,
// год постройки не из будущего. Панель обязана называть их до отправки — иначе
// пользователь получает 422 вместо понятного сообщения.
import { describe, it, expect } from "vitest";
import { validateRequest } from "../validation";
import type { CalcRequest, WagonInfo } from "../api/types";

const COVERED: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
};

const boxItem = (n: number, overrides: Partial<CalcRequest["items"][0]> = {}): CalcRequest["items"][0] => ({
  type_id: `box-${n}`, length: 600, width: 400, height: 400, mass: 20, quantity: 1,
  stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny",
  allowed_orientations: ["xyz", "yxz"],
  ...overrides,
});

const base = (items: CalcRequest["items"], extra: Partial<CalcRequest> = {}): CalcRequest => ({
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5, items, ...extra,
});

describe("пределы входа сервера (app/limits.py)", () => {
  it("больше 50 типов груза — ошибка до отправки", () => {
    const items = Array.from({ length: 51 }, (_, i) => boxItem(i));
    const errs = validateRequest(base(items), COVERED);
    expect(errs.some((e) => /50/.test(e.message))).toBe(true);
  });

  it("ровно 50 типов — ошибки про лимит типов нет", () => {
    const items = Array.from({ length: 50 }, (_, i) => boxItem(i));
    const errs = validateRequest(base(items), COVERED);
    expect(errs.some((e) => /50/.test(e.message))).toBe(false);
  });

  it("суммарное количество мест больше 10000 — ошибка до отправки", () => {
    const items = [boxItem(1, { quantity: 10001 })];
    const errs = validateRequest(base(items), COVERED);
    expect(errs.some((e) => /10000/.test(e.message))).toBe(true);
  });

  it("суммарное количество ровно 10000 — ошибки про лимит мест нет", () => {
    const items = [boxItem(1, { quantity: 10000, mass: 1 })];
    const errs = validateRequest(base(items), COVERED);
    expect(errs.some((e) => /10000/.test(e.message))).toBe(false);
  });

  it("год постройки из будущего — ошибка до отправки", () => {
    const nextYear = new Date().getFullYear() + 1;
    const errs = validateRequest(base([boxItem(1)], { wagon_build_year: nextYear }), COVERED);
    expect(errs.some((e) => e.field === "wagon_build_year")).toBe(true);
  });

  it("текущий год — ошибки нет", () => {
    const errs = validateRequest(base([boxItem(1)], { wagon_build_year: new Date().getFullYear() }), COVERED);
    expect(errs.some((e) => e.field === "wagon_build_year")).toBe(false);
  });
});
