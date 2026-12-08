// Тесты useCalc для cancelled и NEEDS_DATA состояний
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCalc } from "../useCalc";
import type { CalcRequest, Plan, NormsStatus, ComplianceStatus, ResultStatus, SolverStatus, PlanSource, GateStatus } from "../../api/types";

const MOCK_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED" as NormsStatus, compliance_status: "NON_TYPICAL" as ComplianceStatus, checks: [] },
  result_status: "SUCCESS" as ResultStatus,
  solver_status: "OPTIMAL" as SolverStatus,
  plan_source: "L1" as PlanSource,
  gate1_status: "PASSED" as GateStatus,
  gate2_status: "PASSED" as GateStatus,
  failure_reason: [],
  warnings: [],
  versions: {},
};

const NEEDS_DATA_PLAN: Plan = {
  ...MOCK_PLAN,
  result_status: "NEEDS_DATA" as ResultStatus,
  norms: { ...MOCK_PLAN.norms, norms_status: "NEEDS_DATA" as NormsStatus, compliance_status: "NOT_CHECKED" as ComplianceStatus },
};

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 5,
  seed: 1,
  items: [{ type_id: "box", length: 600, width: 400, height: 400, mass: 20, quantity: 10, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }],
};

describe("useCalc — cancelled и NEEDS_DATA", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("cancel() отменяет задание и на сервере — план отменённого запуска не появляется в истории", async () => {
    // панель отменяла только fetch: сервер продолжал считать и план отменённого
    // запуска уходил в аудит-трейл — пользователь видел в истории расчёт,
    // который сам отменил
    const cancelJob = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") { cancelJob(url); return new Response(JSON.stringify({ job_id: "j1", job_state: "cancelled" }), { status: 200 }); }
      return new Response(JSON.stringify({ job_id: "j1", job_state: "queued" }), { status: 202 });
    }));
    const { result } = renderHook(() => useCalc());
    act(() => { result.current.run(REQ); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    act(() => { result.current.cancel(); });
    expect(result.current.state).toBe("cancelled");
    expect(cancelJob).toHaveBeenCalledWith(expect.stringContaining("/v1/calc/j1"));
  });

  it("cancel() -> state=cancelled", async () => {
    let resolve: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise(r => { resolve = r; })));
    const { result } = renderHook(() => useCalc());

    act(() => { result.current.run(REQ); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); result.current.cancel(); });

    expect(result.current.state).toBe("cancelled");
    resolve!(new Response(JSON.stringify(MOCK_PLAN), { status: 200 }));
  });

  it("NEEDS_DATA план приходит -> state=done, plan.result_status=NEEDS_DATA", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(NEEDS_DATA_PLAN), { status: 200 })));
    const { result } = renderHook(() => useCalc());

    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(result.current.state).toBe("done");
    expect(result.current.plan?.result_status).toBe("NEEDS_DATA");
    expect(result.current.plan?.norms.compliance_status).toBe("NOT_CHECKED");
  });
});