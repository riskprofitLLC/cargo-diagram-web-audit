// Тесты хуков: ветви отмены/ошибок, не закрытые базовыми наборами.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useApiHealth } from "../useApiHealth";
import type { Plan } from "../../api/types";

const PLAN: Plan = {
  plan_id: "p1", wagon_id: "11-217",
  placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
  unplaced: [], fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status:
"NON_TYPICAL", checks:
[] },
  result_status:
"SUCCESS", solver_status:
"OPTIMAL", plan_source:
"L1",
  gate1_status:
"PASSED", gate2_status:
"PASSED", failure_reason:
[], versions:
{},
};

describe("useApiHealth — ответ после unmount", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("успешный /health после unmount не планирует новый опрос", async () => {
    let resolve!: (r:
Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((r) => { resolve = r; })));
    const { unmount } = renderHook(() =>
useApiHealth());
    unmount();
    await act(async () => {
      resolve(new Response("{}", { status:
200 }));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("ошибка /health после unmount не планирует новый опрос", async () => {
    let reject!: (e:
Error) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((_r, rj) => { reject = rj; })));
    const { unmount } = renderHook(() =>
useApiHealth());
    unmount();
    await act(async () => {
      reject(new Error("network down"));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
import { useCalc } from "../useCalc";
import type { CalcRequest } from "../../api/types";

const REQ: CalcRequest = {
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5,
  items: [{ type_id:
"box", length:
600, width:
400, height:
400, mass:
20, quantity:
10, stackable:
true, max_load_on_top:
200, kind:
"box", category:
"tarno-shtuchny", allowed_orientations:
["xyz"] }],
};

describe("useCalc — ветви отмены и ошибок", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("cancel() вне running не меняет состояние", async () => {
    const { result } = renderHook(() =>
useCalc());
    expect(result.current.state).toBe("idle");
    act(() => { result.current.cancel(); });
    expect(result.current.state).toBe("idle");
  });

  it("отмена между ответом задания и применением плана → план не применяется", async () => {
    let resolveJob!: (r:
Response) => void;
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ job_id:
"j1", job_state:
"queued" }), { status:
202 }))
      .mockImplementationOnce(() => new Promise((r) => { resolveJob = r; })));
    const { result } = renderHook(() =>
useCalc());
    act(() => { result.current.run(REQ); });
    // ждём паузу опроса (1 с), чтобы ушёл запрос задания
    await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
    // сигнал отмены срабатывает внутри опроса задания
    await act(async () => {
      result.current.cancel();
      resolveJob(new Response(JSON.stringify({ job_id:
"j1", job_state:
"done", plan:
PLAN }), { status:
200 }));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state).toBe("cancelled");
    expect(result.current.plan).toBeNull();
  });

  it("ошибка не-Error (строка) → текст в state=error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue("сеть умерла"));
    const { result } = renderHook(() =>
useCalc());
    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state).toBe("error");
    expect(result.current.error).toBe("сеть умерла");
  });
});

import { useCalcMulti } from "../useCalcMulti";
import type { MultiWagonResult } from "../../api/types";

const MULTI: MultiWagonResult = {
  wagon_id: "11-217", total_wagons:
2, estimated_min:
5,
  plans:
[PLAN], unplaced:
[], all_placed:
true,
};

describe("useCalcMulti — ветви отмены и ошибок", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("cancel() вне running не меняет состояние", () => {
    const { result } = renderHook(() =>
useCalcMulti());
    act(() => { result.current.cancel(); });
    expect(result.current.state).toBe("idle");
  });

  it("отмена во время запроса → результат не применяется", async () => {
    let resolve!: (r:
Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((r) => { resolve = r; })));
    const { result } = renderHook(() =>
useCalcMulti());
    act(() => { result.current.run(REQ); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    await act(async () => {
      result.current.cancel();
      resolve(new Response(JSON.stringify(MULTI), { status:
200 }));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state).toBe("cancelled");
    expect(result.current.result).toBeNull();
  });

  it("ошибка не-Error (строка) → текст в state=error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue("мультисеть умерла"));
    const { result } = renderHook(() =>
useCalcMulti());
    await act(async () => {
      result.current.run(REQ);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state).toBe("error");
    expect(result.current.error).toBe("мультисеть умерла");
  });
});

describe("useCalc/useCalcMulti — коллбэк наReady и особые ошибки", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("onReady вызывается при синхронном 200", async () => {
    const ready = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(PLAN), { status:
200 })));
    const { result } = renderHook(() =>
useCalc(ready));
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(ready).toHaveBeenCalledWith(PLAN);
expect(result.current.state).toBe("done");
});

it(
"onReady вызывается после polling-задания",
async () => {
const ready = vi.fn();
vi.stubGlobal("fetch", vi.fn()
.mockResolvedValueOnce(new Response(JSON.stringify({ job_id:"j1", job_state:"queued" }), { status:
202 }))
.mockResolvedValueOnce(new Response(JSON.stringify({ job_id:"j1", job_state:"done", plan:
PLAN }), { status:
200 })));
const { result } =
renderHook(() =>
useCalc(ready));
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(1100);
});
expect(ready).toHaveBeenCalledWith(PLAN);
});

it(
"DOMException с чужим именем не считается отменой",
async () => {
vi.stubGlobal("fetch", vi.fn(async () =>
{ throw new DOMException("таймер",
"TimeoutError"); }));
const { result } =
renderHook(() =>
useCalc());
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(result.current.state).toBe("error");
expect(result.current.error).toContain("таймер");
});

it(
"useCalcMulti: onReady вызывается при успехе",
async () => {
const ready = vi.fn();
vi.stubGlobal("fetch", vi.fn(async () =>
new Response(JSON.stringify(MULTI), { status:
200 })));
const { result } =
renderHook(() =>
useCalcMulti(ready));
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(ready).toHaveBeenCalledWith(MULTI);
});

it(
"useCalcMulti: DOMException с чужим именем не считается отменой",
async () => {
vi.stubGlobal("fetch", vi.fn(async () =>
{ throw new DOMException("таймер",
"TimeoutError"); }));
const { result } =
renderHook(() =>
useCalcMulti());
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(result.current.state).toBe("error");
expect(result.current.error).toContain("таймер");
});
});

describe("useCalc/useCalcMulti — AbortError без отменённого сигнала", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("useCalc: AbortError от сети молча возвращает управление", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
{ throw new DOMException(
"прервано",
"AbortError"); }));
const { result } =
renderHook(() =>
useCalc());
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(result.current.state).toBe(
"running");
expect(result.current.error).toBeNull();
});

it(
"useCalcMulti: AbortError от сети молча возвращает управление",
async () => {
vi.stubGlobal("fetch", vi.fn(async () =>
{ throw new DOMException(
"прервано",
"AbortError"); }));
const { result } =
renderHook(() =>
useCalcMulti());
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(result.current.state).toBe(
"running");
expect(result.current.error).toBeNull();
});
});

describe("обрыв связи во время расчёта", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("useCalc показывает понятное сообщение вместо «Failed to fetch»", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
{ throw new TypeError("Failed to fetch"); }));
const { result } =
renderHook(() =>
useCalc());
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(result.current.state).toBe(
"error");
expect(result.current.error).toBe(
"Сервер недоступен — проверьте связь и повторите запрос");
expect(result.current.error).not.toContain(
"fetch");
});

it(
"useCalcMulti показывает понятное сообщение вместо «Failed to fetch»",
async () => {
vi.stubGlobal(
"fetch",
vi.fn(async () =>
{ throw new TypeError(
"Failed to fetch"); }));
const { result }=
renderHook(() =>
useCalcMulti());
await act(async () => {
result.current.run(REQ);
await vi.advanceTimersByTimeAsync(100);
});
expect(result.current.state).toBe(
"error");
expect(result.current.error).toBe(
"Сервер недоступен — проверьте связь и повторите запрос");
});
});
