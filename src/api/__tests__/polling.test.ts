// Тесты polling job (аудит, пункт 8): 202→done, done без плана, отмена, таймаут, экспонента.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { awaitJob } from "../polling";
import type { Plan } from "../types";

const PLAN = { plan_id: "p1", result_status: "SUCCESS", placed: [] } as unknown as Plan;

function mockJobs(states: { state: string; plan?: unknown; plan_id?: string; error?: string; plan_evicted?: boolean }[]) {
  let i = 0;
  return vi.fn(async () => {
    const s = states[Math.min(i++, states.length - 1)];
    return new Response(JSON.stringify({ job_id: "j1", job_state: s.state, plan: s.plan, plan_id: s.plan_id, error: s.error, ...(s.plan_evicted ? { plan_evicted: true } : {}) }), { status: 200 });
  });
}

const noSleep = () => Promise.resolve();
const t0 = () => 0;

describe("awaitJob", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("done с планом -> возвращает план", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "running" }, { state: "done", plan: PLAN }]));
    const p = await awaitJob("j1", { sleep: noSleep, now: t0 });
    expect(p.plan_id).toBe("p1");
  });

  it("done с plan_id -> подтягивает план по id", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith("/v1/calc/j1")) {
        return new Response(JSON.stringify({ job_id: "j1", job_state: "done", plan_id: "p9" }), { status: 200 });
      }
      return new Response(JSON.stringify(PLAN), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const p = await awaitJob("j1", { sleep: noSleep, now: t0 });
    expect(p.plan_id).toBe("p1");
  });

  it("done с plan_evicted -> причина названа словами, а не жаргоном", async () => {
    // сервер отвечает {job_state: done, plan: null, plan_evicted: true}, когда
    // план вытеснен из памяти по ретеншну: панель бросала «задание завершено без
    // плана (done без plan/plan_id)» — оператор не понимал, что план существует,
    // но уже не в памяти, и что делать
    vi.stubGlobal("fetch", mockJobs([{ state: "done", plan: null, plan_evicted: true }]));
    await expect(awaitJob("j1", { sleep: noSleep, now: t0 })).rejects.toThrow(/вытеснен|истори/i);
  });

  it("done без плана и plan_id -> немедленная ошибка (аудит: не крутимся до таймаута)", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "done" }]));
    await expect(awaitJob("j1", { sleep: noSleep, now: t0 })).rejects.toThrow("без плана");
  });

  it("failed -> ошибка с текстом сервера", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "failed", error: "воркер упал" }]));
    await expect(awaitJob("j1", { sleep: noSleep, now: t0 })).rejects.toThrow("воркер упал");
  });

  it("таймаут 180 с -> ошибка словами, а не жаргоном", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "running" }]));
    let t = 0;
    await expect(awaitJob("j1", { sleep: noSleep, now: () => (t += 60_000) })).rejects.toThrow(
      "Расчёт не завершился за 180 с",
    );
  });

  it("свой потолок ожидания -> причина называет его в секундах", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "running" }]));
    let t = 0;
    await expect(
      awaitJob("j1", { sleep: noSleep, now: () => (t += 5_000), timeoutMs: 10_000 }),
    ).rejects.toThrow("Расчёт не завершился за 10 с");
  });

  it("отмена через AbortSignal", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "running" }]));
    const ac = new AbortController();
    const p = awaitJob("j1", { signal: ac.signal, sleep: async () => { ac.abort(); }, now: t0 });
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
  });

  it("экспоненциальная пауза между опросами", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "running" }, { state: "running" }, { state: "done", plan: PLAN }]));
    const delays: number[] = [];
    await awaitJob("j1", { sleep: async (ms) => { delays.push(ms); }, now: t0 });
    expect(delays[0]).toBe(1000);
    expect(delays[1]).toBe(2000);
  });
});