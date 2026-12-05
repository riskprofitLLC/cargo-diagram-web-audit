// Тесты utils.ts: idempotencyKey, newId (экспортируемые функции).
import { describe, it, expect, vi } from "vitest";
import { idempotencyKey, newId } from "../utils";
import type { CalcRequest } from "../api/types";

const REQ: CalcRequest = {
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5, seed: 1,
  items: [
    { type_id: "box-600x400x400", length: 600, width: 400, height: 400, mass: 20, quantity: 40, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] },
    { type_id: "box-1200x800x600", length: 1200, width: 800, height: 600, mass: 80, quantity: 20, stackable: true, max_load_on_top: 120, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] },
  ],
};

describe("utils: idempotencyKey", () => {
  it("одинаковое тело → одинаковый ключ", () => {
    expect(idempotencyKey(REQ)).toBe(idempotencyKey(structuredClone(REQ)));
  });

  it("порядок ключей не влияет (канонический JSON)", () => {
    const reordered = {
      items: REQ.items.map((it) => ({ max_load_on_top: it.max_load_on_top, quantity: it.quantity, mass: it.mass, height: it.height, width: it.width, length: it.length, stackable: it.stackable, type_id: it.type_id, kind: it.kind, category: it.category, allowed_orientations: it.allowed_orientations })),
      time_limit_s: REQ.time_limit_s, seed: REQ.seed, goal: REQ.goal, wagon_id: REQ.wagon_id,
    } as CalcRequest;
    expect(idempotencyKey(reordered)).toBe(idempotencyKey(REQ));
  });

  it("изменённое тело → другой ключ", () => {
    expect(idempotencyKey({ ...REQ, goal: "fit_all" })).not.toBe(idempotencyKey(REQ));
    expect(idempotencyKey({ ...REQ, time_limit_s: 30 })).not.toBe(idempotencyKey(REQ));
    const qty = { ...REQ, items: REQ.items.map((it, i) => (i === 0 ? { ...it, quantity: 41 } : it)) };
    expect(idempotencyKey(qty)).not.toBe(idempotencyKey(REQ));
  });

  it("ключ — hex-строка длины 16", () => {
    const k = idempotencyKey(REQ);
    expect(k).toMatch(/^[0-9a-f]{16}$/);
  });

  it("пустой объект → детерминированный ключ", () => {
    expect(idempotencyKey({})).toMatch(/^[0-9a-f]{16}$/);
  });

  it("null/undefined в теле → не падать", () => {
    expect(idempotencyKey({ items: null })).toMatch(/^[0-9a-f]{16}$/);
    expect(idempotencyKey(null)).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("utils: newId", () => {
  it("возвращает UUID-похожую строку", () => {
    const id = newId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it("разные вызовы → разные id", () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) ids.add(newId());
    expect(ids.size).toBe(100);
  });

  it("использует crypto.randomUUID, когда он есть", () => {
    vi.stubGlobal("crypto", { randomUUID:
() =>
"FIXED-UUID" });
    try {
      expect(newId()).toBe("FIXED-UUID");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("фолбэк генерирует UUID v4 без крипто-API", () => {
    vi.stubGlobal("crypto", {});
    try {
      const id = newId();
      expect(id).not.toBe("FIXED-UUID");
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      expect(new Set([newId(), newId(), newId()]).size).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
describe("utils: canonical с undefined", () => {
  it("JSON.stringify(undefined) → подставляем «null»", () => {
    // значение без сериализуемого представления не должно дать undefined в ключе
    expect(idempotencyKey({ a:
undefined })).toMatch(/^[0-9a-f]{16}$/);
    expect(idempotencyKey({ items:
[undefined,
null,
1] })).toMatch(/^[0-9a-f]{16}$/);
    expect(idempotencyKey(undefined)).toMatch(/^[0-9a-f]{16}$/);
  });
});
