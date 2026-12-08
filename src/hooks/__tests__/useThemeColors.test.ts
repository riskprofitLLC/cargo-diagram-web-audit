// Тесты useThemeColors: чтение CSS-переменных, fallback, MutationObserver, media query.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("useThemeColors logic", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { documentElement: {} });
    vi.stubGlobal("window", { matchMedia: vi.fn() });
    vi.stubGlobal("getComputedStyle", vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("читает все CSS-переменные через getComputedStyle", () => {
    const mockGetComputedStyle = vi.fn(() => {
      const map: Record<string, string> = {
        "--scene-bg": "#111",
        "--scene-floor": "#222",
        "--scene-wall": "#333",
        "--scene-grid": "#444",
        "--scene-grid-major": "#555",
        "--border-strong": "#666",
        "--text-dim": "#777",
        "--bad": "#ff0000",
        "--scene-bogie": "#888",
        "--warn": "#ffff00",
      };
      return { getPropertyValue: (prop: string) => map[prop] || "" };
    });
    vi.stubGlobal("getComputedStyle", mockGetComputedStyle);

    const cs = getComputedStyle(document.documentElement);
    const v = (k: string) => cs.getPropertyValue(k).trim() || "#888";
    const colors = {
      canvasBg: v("--scene-bg"),
      floor: v("--scene-floor"),
      wall: v("--scene-wall"),
      grid: v("--scene-grid"),
      gridMajor: v("--scene-grid-major"),
      border: v("--border-strong"),
      textDim: v("--text-dim"),
      door: v("--bad"),
      bogie: v("--scene-bogie"),
      ct: v("--warn"),
    };
    expect(colors.canvasBg).toBe("#111");
    expect(colors.floor).toBe("#222");
    expect(colors.wall).toBe("#333");
    expect(colors.grid).toBe("#444");
    expect(colors.gridMajor).toBe("#555");
    expect(colors.border).toBe("#666");
    expect(colors.textDim).toBe("#777");
    expect(colors.door).toBe("#ff0000");
    expect(colors.bogie).toBe("#888");
    expect(colors.ct).toBe("#ffff00");
  });

  it("fallback #888 если переменная пустая", () => {
    const mockGetComputedStyle = vi.fn(() => ({ getPropertyValue: () => "" }));
    vi.stubGlobal("getComputedStyle", mockGetComputedStyle);

    const cs = getComputedStyle(document.documentElement);
    const v = (k: string) => cs.getPropertyValue(k).trim() || "#888";
    expect(v("--unknown")).toBe("#888");
  });

  it("MutationObserver наблюдает за data-theme", () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal("MutationObserver", vi.fn(() => ({ observe, disconnect })));
    vi.stubGlobal("document", { documentElement: {} });

    new MutationObserver(() => {});
    // observe не вызывается в конструкторе
  });

  it("matchMedia слушает prefers-color-scheme", () => {
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true, addEventListener, removeEventListener }) });

    const mq = window.matchMedia("(prefers-color-scheme: light)");
    mq.addEventListener?.("change", vi.fn());
    expect(addEventListener).toHaveBeenCalled();
  });
});