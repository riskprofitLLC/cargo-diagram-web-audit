// Тесты useApiHealth: online/offline/reconnecting, интервал 15с, реконнект, отмена таймера при unmount.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useApiHealth } from "../useApiHealth";

describe("useApiHealth", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("начальное состояние: reconnecting", () => {
    const { result } = renderHook(() => useApiHealth());
    expect(result.current).toBe("reconnecting");
  });

  it("успешный /health -> online", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    const { result } = renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current).toBe("online");
  });

  it("degraded (БД или очередь недоступны) -> отдельное состояние, а не «на связи»", async () => {
    // /health отвечает 200 и {"status": "degraded"}, когда компонент недоступен:
    // панель смотрела только на код ответа и объявляла сервер на связи, хотя
    // расчёты при этом падают
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "degraded" }), { status: 200 }));
    const { result } = renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current).toBe("degraded");
  });

  it("ошибка /health -> offline", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    const { result } = renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current).toBe("offline");
  });

  it("401/429/503 -> offline", async () => {
    for (const status of [401, 429, 503]) {
      fetchMock.mockResolvedValue(new Response("", { status }));
      const { result } = renderHook(() => useApiHealth());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(result.current).toBe("offline");
    }
  });

  it("реконнект: offline -> online после успеха", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    const { result: reconnectResult } = renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(reconnectResult.current).toBe("offline");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(reconnectResult.current).toBe("online");
  });

  it("повторяет проверку каждые 15 секунд", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("отмена таймера при unmount", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    const { unmount } = renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    // после unmount fetch не должен вызываться снова
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("network error не ломает хук", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result: result3 } = renderHook(() => useApiHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result3.current).toBe("offline");
  });
});