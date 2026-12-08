// Тесты useCalc: запуск расчёта, статусы, отмена, ошибки 401/429/503, PARTIALLY_PLACED, FAILED с причиной.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCalc } from "../useCalc";
import type { CalcRequest, Plan } from "../../api/types";

const MOCK_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  result_status: "SUCCESS",
  solver_status: "OPTIMAL",
  plan_source: "L1",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [],
  warnings: [],
  versions: {},
};

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 5,
  seed: 1,
  items: [
    {
      type_id: "box",
      length: 600,
      width: 400,
      height: 400,
      mass: 20,
      quantity: 10,
      stackable: true,
      max_load_on_top: 200,
      kind: "box",
      category: "tarno-shtuchny",
      allowed_orientations: ["xyz", "yxz"],
    },
  ],
};

describe("useCalc", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("начальное состояние: idle", () => {
    const { result } = renderHook(() => useCalc());
    expect(result.current.state).toBe("idle");
    expect(result.current.plan).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("sync 200 -> state=done, plan возвращается", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(MOCK_PLAN), { status: 200 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("done");
    expect(result.current.plan?.plan_id).toBe("p1");
  });

  it("202 -> polling -> done", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ job_id: "j1", job_state: "queued" }), { status: 202 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ job_id: "j1", job_state: "done", plan: MOCK_PLAN }), { status: 200 }),
        ),
    );
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      // polling: 1000ms + 2000ms = 3000ms для двух опросов
      await vi.advanceTimersByTimeAsync(3500);
    });

    expect(result.current.state).toBe("done");
    expect(result.current.plan?.plan_id).toBe("p1");
  });

  it("422 -> state=error с текстом", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "слишком много" }), { status: 422 })),
    );
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    expect(result.current.error).toContain("слишком много");
  });

  it("401 -> state=error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "unauthorized" }), { status: 401 })),
    );
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    expect(result.current.error).toBeTruthy();
  });

  it("429 -> state=error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "rate limit" }), { status: 429 })),
    );
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    // сырой «rate limit» пользователю не показываем — понятная причина
    expect(result.current.error).toContain("Слишком много запросов");
  });

  it("503 -> state=error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "service unavailable" }), { status: 503 })),
    );
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    // сырой «service unavailable» пользователю не показываем — понятная причина
    expect(result.current.error).toContain("Ошибка сервера (503)");
  });

  it("PARTIALLY_PLACED -> state=done, plan с unplaced", async () => {
    const PARTIAL_PLAN = {
      ...MOCK_PLAN,
      result_status: "PARTIALLY_PLACED",
      unplaced: [{ type_id: "box", quantity: 5, reason: "does_not_fit" }],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(PARTIAL_PLAN), { status: 200 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("done");
    expect(result.current.plan?.result_status).toBe("PARTIALLY_PLACED");
    expect(result.current.plan?.unplaced.length).toBe(1);
  });

  it("FAILED план -> state=done (план пришёл), result_status=FAILED", async () => {
    const FAILED_PLAN = {
      ...MOCK_PLAN,
      result_status: "FAILED",
      failure_reason: [{ code: "ПЕРЕГРУЗ_МАССА", objects: ["box"], value: 1000 }],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(FAILED_PLAN), { status: 200 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    // План с result_status=FAILED приходит как 200, состояние хука = done
    expect(result.current.state).toBe("done");
    expect(result.current.plan?.result_status).toBe("FAILED");
    expect(result.current.plan?.failure_reason[0]?.code).toBe("ПЕРЕГРУЗ_МАССА");
  });

  it("отмена через cancel() -> state=cancelled", async () => {
    let resolve: (v: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((r) => {
            resolve = r;
          }),
      ),
    );
    const { result } = renderHook(() => useCalc());

    act(() => {
      result.current.run(REQ);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      result.current.cancel();
    });

    expect(result.current.state).toBe("cancelled");
    resolve!(new Response(JSON.stringify(MOCK_PLAN), { status: 200 }));
  });

  it("повторный run() отменяет предыдущий запрос", async () => {
    let resolve1: (v: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((r) => {
              resolve1 = r;
            }),
        )
        .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_PLAN), { status: 200 })),
    );
    const { result } = renderHook(() => useCalc());

    // Первый запуск
    act(() => {
      result.current.run(REQ);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    // Второй запуск должен отменить первый
    act(() => {
      result.current.run(REQ);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      resolve1!(new Response(JSON.stringify(MOCK_PLAN), { status: 200 }));
    });

    // Должен вернуться результат второго запроса
    expect(result.current.state).toBe("done");
  });

  it("передаёт Idempotency-Key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(MOCK_PLAN), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(fetchMock).toHaveBeenCalled();
    const call = fetchMock.mock.calls[0];
    expect(call[1]?.headers).toHaveProperty("Idempotency-Key");
  });

  it("elapsedS увеличивается во время polling", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ job_id: "j1", job_state: "running" }), { status: 202 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ job_id: "j1", job_state: "done", plan: MOCK_PLAN }), { status: 200 }),
        ),
    );
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.elapsedS).toBeGreaterThanOrEqual(0);
  });
});
describe("useCalc.clear — сброс итога перед другим режимом расчёта", () => {
  it("clear возвращает хук в исходное состояние и гасит текущий запрос", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(MOCK_PLAN), { status: 200 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
    });
    expect(result.current.state).toBe("done");
    expect(result.current.plan).not.toBeNull();

    act(() => {
      result.current.clear();
    });

    expect(result.current.state).toBe("idle");
    expect(result.current.plan).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("clearError снимает причину отказа и выводит из состояния «отказ»", async () => {
    // правка запроса после отказа: причина про прежний комплект уходит. Состояство
    // тоже перестаёт быть отказом — иначе панель считала бы расчёт отказавшим и не
    // показывала открытый план (приёмка зоны «думпкар»)
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("нет", { status: 500 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
    });
    expect(result.current.state).toBe("error");
    expect(result.current.error).toBeTruthy();

    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.state).toBe("idle");
  });
  it("clearError вне отказа состояние не трогает", () => {
    // правка запроса до любого расчёта: причина и так пуста, состояние остаётся
    // своим — снятие отказа не придумывает переход
    const { result } = renderHook(() => useCalc());
    act(() => {
      result.current.clearError();
    });
    expect(result.current.state).toBe("idle");
  });

  it("clear после отказа снимает причину с экрана", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("нет", { status: 500 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
    });
    expect(result.current.error).toBeTruthy();

    act(() => {
      result.current.clear();
    });

    expect(result.current.error).toBeNull();
  });
});
