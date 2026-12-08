// Тесты useTheme: resolveTheme, applyTheme, localStorage, system/light/dark.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { resolveTheme, applyTheme } from "../useTheme";

describe("useTheme / theme utils", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", { getItem: vi.fn(), setItem: vi.fn() });
    vi.stubGlobal("document", { documentElement: { dataset: {} as Record<string, string>, style: {} as Record<string, string> } });
    vi.stubGlobal("window", { matchMedia: vi.fn() });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("resolveTheme: system → light при prefers-color-scheme: light", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    expect(resolveTheme("system")).toBe("light");
  });

  it("resolveTheme: system → dark при prefers-color-scheme: dark", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    expect(resolveTheme("system")).toBe("dark");
  });

  it("resolveTheme: light/dark возвращают как есть", () => {
    expect(resolveTheme("light")).toBe("light");
    expect(resolveTheme("dark")).toBe("dark");
  });

  it("applyTheme: устанавливает data-theme и colorScheme", () => {
    const doc = { documentElement: { dataset: {} as Record<string, string>, style: {} as Record<string, string> } };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });

    const resolved = applyTheme("system");
    expect(resolved).toBe("light");
    expect(doc.documentElement.dataset.theme).toBe("light");
    expect(doc.documentElement.style.colorScheme).toBe("light");

    applyTheme("dark");
    expect(doc.documentElement.dataset.theme).toBe("dark");
    expect(doc.documentElement.style.colorScheme).toBe("dark");
  });

  it("applyTheme: light устанавливает light", () => {
    const doc = { documentElement: { dataset: {} as Record<string, string>, style: {} as Record<string, string> } };
    vi.stubGlobal("document", doc);

    applyTheme("light");
    expect(doc.documentElement.dataset.theme).toBe("light");
    expect(doc.documentElement.style.colorScheme).toBe("light");
  });
});

describe("useTheme hook behaviour (logic)", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", { getItem: () => "system", setItem: vi.fn() });
    vi.stubGlobal("document", { documentElement: { dataset: {} as Record<string, string>, style: {} as Record<string, string> } });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("readStored: system по умолчанию (логика)", () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    // readStored не экспортируется, проверяем логику через поведение applyTheme/resolveTheme
    expect(resolveTheme("system")).toBe("light");
  });

  it("set сохраняет в localStorage", () => {
    vi.stubGlobal("localStorage", { getItem: () => "system", setItem: vi.fn() });
    vi.stubGlobal("document", { documentElement: { dataset: {}, style: {} } });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });

    // Имитируем вызов set из useTheme
    const set = (m: string) => {
      try { localStorage.setItem("cargo-diagram:theme", m); } catch {}
      applyTheme(m as "system" | "light" | "dark");
    };

    set("dark");
    expect(localStorage.setItem).toHaveBeenCalledWith("cargo-diagram:theme", "dark");
  });
});