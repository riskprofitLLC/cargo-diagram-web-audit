import { describe, it, expect } from "vitest";
import { idempotencyKey } from "../utils";
import type { CalcRequest } from "../api/types";

const base: CalcRequest = {
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5, seed: 1,
  items: [
    { type_id: "box-600x400x400", length: 600, width: 400, height: 400, mass: 20, quantity: 40, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] },
    { type_id: "box-1200x800x600", length: 1200, width: 800, height: 600, mass: 80, quantity: 20, stackable: true, max_load_on_top: 120, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] },
  ],
};

describe("idempotencyKey — производный от тела запроса", () => {
  it("одинаковое тело → одинаковый ключ (сервер переигрывает план)", () => {
    expect(idempotencyKey(base)).toBe(idempotencyKey(structuredClone(base)));
  });

  it("порядок ключей объекта не влияет (канонический JSON)", () => {
    const reordered = {
      items: base.items.map((it) => ({ max_load_on_top: it.max_load_on_top, quantity: it.quantity, mass: it.mass, height: it.height, width: it.width, length: it.length, stackable: it.stackable, type_id: it.type_id, kind: it.kind, category: it.category, allowed_orientations: it.allowed_orientations })),
      time_limit_s: base.time_limit_s, seed: base.seed, goal: base.goal, wagon_id: base.wagon_id,
    } as CalcRequest;
    expect(idempotencyKey(reordered)).toBe(idempotencyKey(base));
  });

  it("изменённое тело → другой ключ (иначе сервер вернёт 422)", () => {
    expect(idempotencyKey({ ...base, goal: "fit_all" })).not.toBe(idempotencyKey(base));
    expect(idempotencyKey({ ...base, time_limit_s: 30 })).not.toBe(idempotencyKey(base));
    const qty = { ...base, items: base.items.map((it, i) => (i === 0 ? { ...it, quantity: 41 } : it)) };
    expect(idempotencyKey(qty)).not.toBe(idempotencyKey(base));
    const noSeed = { ...base } as Partial<CalcRequest>;
    delete noSeed.seed;
    expect(idempotencyKey(noSeed)).not.toBe(idempotencyKey(base));
  });

  it("ключ — печатаемая hex-строка фиксированной длины", () => {
    const k = idempotencyKey(base);
    expect(k).toMatch(/^[0-9a-f]{16}$/);
  });
});
