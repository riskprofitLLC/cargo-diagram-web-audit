// Хук useTheme: режим из localStorage, применение темы, реакция на системную тему.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useTheme } from "../useTheme";

const KEY = "cargo-diagram:theme";

// мок matchMedia с перехватом подписки на смену системной темы
function mockMatchMedia(matches: boolean) {
  let changeCb: ((e: MediaQueryListEvent) => void) | null = null;
  const mq = {
    matches,
    media: "(prefers-color-scheme: light)",
    addEventListener: vi.fn((_type: string, cb: (e: MediaQueryListEvent) => void) => { changeCb = cb; }),
    removeEventListener: vi.fn(),
  };
  vi.spyOn(window, "matchMedia").mockImplementation(() => mq as unknown as MediaQueryList);
  return {
    mq,
    fireChange: () => act(() => { changeCb?.(new Event("change") as MediaQueryListEvent); }),
  };
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useTheme hook", () => {
  it("читает режим dark из localStorage и применяет тему", () => {
    localStorage.setItem(KEY, "dark");
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("dark");
    expect(result.current[1]).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("без сохранённого режима — system + светлая системная тема", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("system");
    expect(result.current[1]).toBe("light");
  });

  it("system + тёмная системная тема → resolved dark", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("system");
    expect(result.current[1]).toBe("dark");
  });

  it("set сохраняет режим в localStorage и переключает тему", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useTheme());
    act(() => result.current[2]("light"));
    expect(result.current[0]).toBe("light");
    expect(result.current[1]).toBe("light");
    expect(localStorage.getItem(KEY)).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("set переживает недоступный localStorage", () => {
    mockMatchMedia(false);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const { result } = renderHook(() => useTheme());
    act(() => result.current[2]("dark"));
    expect(result.current[0]).toBe("dark");
    spy.mockRestore();
  });

  it("читает system при нечитаемом localStorage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    mockMatchMedia(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("system");
  });

  it("игнорирует мусор в localStorage", () => {
    localStorage.setItem(KEY, "neon");
    mockMatchMedia(false);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("system");
  });

  it("в режиме system следит за сменой системной темы", () => {
    const mq = mockMatchMedia(true);
    const { result } = renderHook(() => useTheme());
    expect(mq.mq.addEventListener).toHaveBeenCalledWith("change", expect.any(Function));
    mq.fireChange();
    expect(result.current[1]).toBe("light");
  });

  it("в режиме system применяет тёмную тему после смены системной", () => {
    const mq = mockMatchMedia(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current[1]).toBe("light");
    mq.mq.matches = false;
    mq.fireChange();
    expect(result.current[1]).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("в фиксированном режиме не подписывается на системную тему", () => {
    localStorage.setItem(KEY, "dark");
    const mq = mockMatchMedia(true);
    renderHook(() => useTheme());
    expect(mq.mq.addEventListener).not.toHaveBeenCalled();
  });

  it("снимает подписку при размонтировании", () => {
    const mq = mockMatchMedia(true);
    const { unmount } = renderHook(() => useTheme());
    unmount();
    expect(mq.mq.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
  });
});
