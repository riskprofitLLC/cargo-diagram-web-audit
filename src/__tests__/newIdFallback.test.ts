// newId: обе ветви выбора источника UUID (crypto.randomUUID и фолбэк).
import { describe, it, expect, vi } from "vitest";
import { newId } from "../utils";

describe("newId — источник UUID", () => {
  it("есть crypto.randomUUID → используем его", () => {
    vi.stubGlobal("crypto", { randomUUID:
() =>
"FIXED-UUID" });
    try {
      expect(newId()).toBe("FIXED-UUID");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("нет crypto.randomUUID → фолбэк даёт UUID v4", () => {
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
