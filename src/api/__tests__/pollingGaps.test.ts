// Тесты polling: ветви, не закрытые базовым набором (отмена на разных шагах цикла,
// onTick без прогресса и с прогрессом, терминальные состояния без текста ошибки).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { awaitJob } from "../polling";
import type { Plan } from "../types";

const PLAN = { plan_id: "p1", result_status: "SUCCESS", placed: [] } as unknown as Plan;

function mockJobs(states: { state: string; plan?: unknown; plan_id?: string; error?: string }[]) {
  let i = 0;
  return vi.fn(async () => {
    const s = states[Math.min(i++, states.length - 1)];
    return new Response(JSON.stringify({ job_id: "j1", job_state: s.state, plan: s.plan, plan_id: s.plan_id, error: s.error }), { status: 200 });
  });
}

const noSleep = () => Promise.resolve();
const t0 = () => 0;

describe("awaitJob — недостающие ветви", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("отмена во время ответа задания (проверка после api.job) → AbortError", async () => {
    const ac = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async () => {
      ac.abort(); // сигнал срабатывает внутри запроса — до второй проверки
      return new Response(JSON.stringify({ job_id: "j1", job_state: "running" }), { status: 200 });
    }));
    await expect(awaitJob("j1", { signal: ac.signal, sleep: noSleep, now: t0 }))
      .rejects.toMatchObject({ name: "AbortError" });
  });

  it("onTick вызывается с null, если прогресса в ответе нет", async () => {
    vi.stubGlobal("fetch", mockJobs([{ state: "running" }, { state: "done", plan: PLAN }]));
    const ticks: (number | null)[] = [];
    await awaitJob("j1", {
      sleep: noSleep, now: t0,
      onTick: (_elapsed, prog) => ticks.push(prog),
    });
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks.every((p) => p === null)).toBe(true);
  });

  it("onTick получает числовой прогресс сервера", async () => {
    let i = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      i += 1;
      const body = i === 1
        ? { job_id: "j1", job_state: "running", progress: 42 }
        : { job_id: "j1", job_state: "done", plan: PLAN };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    const progs: (number | null)[] = [];
    await awaitJob("j1", { sleep: noSleep, now: t0, onTick: (_e, p) => progs.push(p) });
    expect(progs).toEqual([42, null]); // второй тик — done без progress
  });

  it("терминальное состояние без error → текст «задание: <состояние>»", async () => {
    for (const state of ["cancelled", "timeout", "poison", "retry_exhausted"]) {
      vi.stubGlobal("fetch", mockJobs([{ state }]));
      await expect(awaitJob("j1", { sleep: noSleep, now: t0 }))
        .rejects.toThrow(`задание: ${state}`);
      vi.unstubAllGlobals();
    }
  });

  it("без onTick и без signal — дефолтные значения работают (done с plan_id)", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith("/v1/calc/j1")) {
        return new Response(JSON.stringify({ job_id: "j1", job_state: "done", plan_id: "p3" }), { status: 200 });
      }
      return new Response(JSON.stringify(PLAN), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const p = await awaitJob("j1", { sleep: noSleep, now: t0 });
    expect(p.plan_id).toBe("p1");
  });
});

describe("awaitJob — значения opts по умолчанию", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("без now/sleep работают стандартные Date.now и setTimeout", async () => {
    // задание сразу готово — один опрос через настоящий setTimeout
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      job_id:
"j1", job_state:
"done", plan:
PLAN,
    }), { status:
200 })));
    const p = await awaitJob("j1");
    expect(p.plan_id).toBe("p1");
  });
});
