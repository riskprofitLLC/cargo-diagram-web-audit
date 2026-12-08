// Офлайн-кэш планов: localStorage save/load/duplicates/limit.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { savePlanOffline, loadOfflinePlans, loadOfflinePlan } from "../offline";
import type { Plan } from "../types";

const mkPlan = (id: string): Plan => ({
  plan_id: id,
  wagon_id: "11-217",
  placed: [],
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
});

describe("офлайн-кэш планов", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("сохраняет и читает план", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });

    savePlanOffline(mkPlan("p1"));
    const plans = loadOfflinePlans();
    expect(plans.length).toBe(1);
    expect(plans[0].plan_id).toBe("p1");

    const loaded = loadOfflinePlan("p1");
    expect(loaded?.plan_id).toBe("p1");
    expect(loadOfflinePlan("nonexistent")).toBeNull();
  });

  it("дедуплицирует по plan_id (новый перезаписывает старый)", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });

    const p1 = mkPlan("p1");
    savePlanOffline(p1);
    savePlanOffline({ ...p1, wagon_id: "13-401" }); // тот же plan_id, другой вагон

    const plans = loadOfflinePlans();
    expect(plans.length).toBe(1);
    expect(plans[0].wagon_id).toBe("13-401"); // новый перезаписал
  });

  it("лимит 50 планов — старые отбрасываются", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });

    for (let i = 0; i < 55; i++) {
      savePlanOffline(mkPlan(`p${i}`));
    }
    const plans = loadOfflinePlans();
    expect(plans.length).toBe(50);
    // последние 50 должны остаться (p5...p54)
    expect(plans[0].plan_id).toBe("p54");
    expect(plans[49].plan_id).toBe("p5");
  });

  it("v137: восстановление по plan_id после перезапуска (loadOfflinePlan)", () => {
    // сценарий «у вагона без сети»: план сохранён, панель открывает его по id
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    savePlanOffline(mkPlan("p-a"));
    savePlanOffline({ ...mkPlan("p-b"), wagon_id: "13-401", result_status: "FAILED" });
    expect(loadOfflinePlan("p-b")?.wagon_id).toBe("13-401");
    expect(loadOfflinePlan("p-a")?.result_status).toBe("SUCCESS");
    expect(loadOfflinePlan("нет-такого")).toBeNull();
    // порядок: свежий сверху
    expect(loadOfflinePlans().map((p) => p.plan_id)).toEqual(["p-b", "p-a"]);
  });

  it("квота исчерпана — вытесняются старые планы, новый сохраняется", () => {
    // кэш хранит до  50 планов, но упёрся может и размер: план из сотен мест —
    // это сотни КБ, и setItem падает с QuotaExceededError. Прежний код молча
    // терял новый план: пользователь не видел его в «Истории» и не знал почему
    const store = new Map<string, string>();
    const QUOTA = 2000; // искусственный потолок размера записи
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > QUOTA) {
          const e = new Error("quota");
          e.name = "QuotaExceededError";
          throw e;
        }
        store.set(k, v);
      },
    });

    for (let i =  0; i <  40; i++) savePlanOffline(mkPlan(`p${i}`));
    const plans = loadOfflinePlans();
    // новый план на месте, часть старых вытеснена — но кэш не опустел и не молчит
    expect(plans[0].plan_id).toBe("p39");
    expect(plans.length).toBeGreaterThan(0);
    expect(plans.length).toBeLessThan(40);
  });

  it("возвращает [] при пустом/невалидном localStorage", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
    expect(loadOfflinePlans()).toEqual([]);
    expect(loadOfflinePlan("x")).toBeNull();

    vi.stubGlobal("localStorage", { getItem: () => "not json", setItem: vi.fn() });
    expect(loadOfflinePlans()).toEqual([]);
  });

  it("игнорирует ошибки localStorage (приватный режим)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("denied"); },
    });
    // не должно падать
    savePlanOffline(mkPlan("p1"));
    expect(loadOfflinePlans()).toEqual([]);
    expect(loadOfflinePlan("x")).toBeNull();
  });
});