// Тесты useThemeColors: чтение CSS-токенов темы, fallback, реакция на смену темы и системной схемы.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useThemeColors } from "../useThemeColors";

const VARS: Record<string, string> = {
  "--scene-bg": "#101418",
  "--scene-floor": "#1b2230",
  "--scene-wall": "#232c3b",
  "--scene-grid": "#2c3646",
  "--scene-grid-major": "#3a4759",
  "--border-strong": "#46536a",
  "--text-dim": "#8b96a8",
  "--bad": "#e5484d",
  "--scene-bogie": "#5b6779",
  "--warn": "#f5a524",
};

let systemSchemeCb: ((e: Event) => void) | null = null;
const removeSchemeListener = vi.fn();

beforeEach(() => {
  systemSchemeCb = null;
  removeSchemeListener.mockClear();
  for (const k of Object.keys(VARS)) delete VARS[k];
  Object.assign(VARS, {
    "--scene-bg": "#101418",
    "--scene-floor": "#1b2230",
    "--scene-wall": "#232c3b",
    "--scene-grid": "#2c3646",
    "--scene-grid-major": "#3a4759",
    "--border-strong": "#46536a",
    "--text-dim": "#8b96a8",
    "--bad": "#e5484d",
    "--scene-bogie": "#5b6779",
    "--warn": "#f5a524",
  });
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    () => ({ getPropertyValue: (k: string) => VARS[k] ?? "" }) as unknown as CSSStyleDeclaration
  );
  vi.spyOn(window, "matchMedia").mockImplementation(
    () =>
      ({
        matches: false,
        addEventListener: (_t: string, cb: (e: Event) => void) => { systemSchemeCb = cb; },
        removeEventListener: removeSchemeListener,
      }) as unknown as MediaQueryList
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useThemeColors", () => {
  it("читает все цвета из CSS-переменных темы", () => {
    const { result } = renderHook(() => useThemeColors());
    expect(result.current).toEqual({
      canvasBg: "#101418",
      floor: "#1b2230",
      wall: "#232c3b",
      grid: "#2c3646",
      gridMajor: "#3a4759",
      border: "#46536a",
      textDim: "#8b96a8",
      door: "#e5484d",
      bogie: "#5b6779",
      ct: "#f5a524",
    });
  });

  it("пустая переменная даёт fallback #888", () => {
    for (const k of Object.keys(VARS)) delete VARS[k];
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.canvasBg).toBe("#888");
    expect(result.current.door).toBe("#888");
    expect(result.current.ct).toBe("#888");
  });

  it("обновляет цвета при смене data-theme на корне", async () => {
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.canvasBg).toBe("#101418");
    VARS["--scene-bg"] = "#000000";
    await act(async () => {
      document.documentElement.setAttribute("data-theme", "light");
      await Promise.resolve();
    });
    expect(result.current.canvasBg).toBe("#000000");
  });

  it("обновляет цвета при смене системной схемы", () => {
    const { result } = renderHook(() => useThemeColors());
    expect(systemSchemeCb).toBeTypeOf("function");
    VARS["--text-dim"] = "#ffffff";
    act(() => { systemSchemeCb?.(new Event("change")); });
    expect(result.current.textDim).toBe("#ffffff");
  });

  it("снимает наблюдение и подписку при размонтировании", () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect").mockImplementation(() => {});
    const { unmount } = renderHook(() => useThemeColors());
    unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(removeSchemeListener).toHaveBeenCalledWith("change", expect.any(Function));
  });
});