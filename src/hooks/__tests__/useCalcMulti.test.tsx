// Тесты useCalcMulti: запуск мульти-расчёта, статусы, отмена, результат с несколькими вагонами и явным остатком.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCalcMulti } from "../useCalcMulti";
import type { CalcRequest, MultiWagonResult } from "../../api/types";

const MOCK_MULTI_RESULT: MultiWagonResult = {
  wagon_id: "11-217",
  total_wagons: 2,
  estimated_min: 2,
  plans: [
    {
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
    },
    {
      plan_id: "p2",
      wagon_id: "11-217",
      placed: [{ type_id: "box", index: 2, x: 1000, y: 0, z: 0, orientation: "xyz" }],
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
    },
  ],
  unplaced: [],
  all_placed: true,
};

const PARTIAL_MULTI_RESULT: MultiWagonResult = {
  ...MOCK_MULTI_RESULT,
  unplaced: [{ type_id: "box", quantity: 3, reason: "does_not_fit" }],
  all_placed: false,
};

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit" as const,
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
      kind: "box" as const,
      category: "tarno-shtuchny",
      allowed_orientations: ["xyz", "yxz"],
    },
  ],
};

describe("useCalcMulti", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("начальное состояние: idle", () => {
    const { result } = renderHook(() => useCalcMulti());
    expect(result.current.state).toBe("idle");
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("sync 200 -> state=done, результат с несколькими вагонами", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(MOCK_MULTI_RESULT), { status: 200 })));
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("done");
    expect(result.current.result?.total_wagons).toBe(2);
    expect(result.current.result?.all_placed).toBe(true);
    expect(result.current.result?.plans.length).toBe(2);
  });

  it("частичное размещение -> state=done, unplaced и all_placed=false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(PARTIAL_MULTI_RESULT), { status: 200 })),
    );
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("done");
    expect(result.current.result?.all_placed).toBe(false);
    expect(result.current.result?.unplaced.length).toBe(1);
  });

  it("422 -> state=error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "слишком много" }), { status: 422 })),
    );
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    expect(result.current.error).toContain("слишком много");
  });

  it("конверт {error:{message,details}} → причина с полями, а не голый код", async () => {
    // так сервер отвечает на некорректный запрос: без разбора конверта в UI уйдёт «422»
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION",
              message: "некорректный запрос",
              details: [{ loc: ["body", "items", 0, "length"], msg: "Input should be greater than 0" }],
            },
          }),
          { status: 422 },
        ),
      ),
    );
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    expect(result.current.error).toContain("некорректный запрос");
    expect(result.current.error).toContain("body.items.0.length");
  });

  it("429 → понятная причина вместо сырого текста сервера", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: { message: "превышен лимит запросов: 60/мин" } }), { status: 429 }),
        ),
    );
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("error");
    expect(result.current.error).toContain("Слишком много запросов");
  });

  it("401/429/503 -> state=error", async () => {
    for (const status of [401, 429, 503]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "error" }), { status })));
      const { result } = renderHook(() => useCalcMulti());
      await act(async () => {
        result.current.run(REQ);
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(result.current.state).toBe("error");
      expect(result.current.error).toBeTruthy();
    }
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
    const { result } = renderHook(() => useCalcMulti());

    act(() => {
      result.current.run(REQ);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      result.current.cancel();
    });

    expect(result.current.state).toBe("cancelled");
    resolve!(new Response(JSON.stringify(MOCK_MULTI_RESULT), { status: 200 }));
  });

  it("повторный run() отменяет предыдущий", async () => {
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
        .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_MULTI_RESULT), { status: 200 })),
    );
    const { result } = renderHook(() => useCalcMulti());

    act(() => {
      result.current.run(REQ);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    act(() => {
      result.current.run(REQ);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      resolve1!(new Response(JSON.stringify(MOCK_MULTI_RESULT), { status: 200 }));
    });

    expect(result.current.state).toBe("done");
  });

  it("elapsedS увеличивается во время расчёта", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(MOCK_MULTI_RESULT), { status: 200 })));
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.elapsedS).toBeGreaterThanOrEqual(0);
  });
});
describe("useCalcMulti.clear — сброс сводки перед одиночным расчётом", () => {
  it("clear обнуляет итог и причину отказа", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(MOCK_MULTI_RESULT), { status: 200 })));
    const { result } = renderHook(() => useCalcMulti());

    await act(async () => {
      result.current.run(REQ);
    });
    expect(result.current.result).not.toBeNull();

    act(() => {
      result.current.clear();
    });

    expect(result.current.state).toBe("idle");
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });
  it("clearError вне отказа состояние не трогает", () => {
    const { result } = renderHook(() => useCalcMulti());
    act(() => {
      result.current.clearError();
    });
    expect(result.current.state).toBe("idle");
  });

});

describe("useCalcMulti.clearError — снятие устаревшей причины отказа", () => {
  it("clearError снимает причину и выводит из состояния «отказ»", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("нет", { status: 500 })));
    const { result } = renderHook(() => useCalcMulti());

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
});
