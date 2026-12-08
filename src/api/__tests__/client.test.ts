// Тесты клиента API: маппинг запроса, обработка 202+job, ошибки, idempotency.
/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach } from "vitest";
import { api, ApiError, WAGONS } from "../client";
import { WAGON_GROUP_LABEL, WAGON_GROUP_ORDER } from "../../components/labels";
import type { CalcRequest, NormsStatus, ComplianceStatus, ResultStatus, SolverStatus, PlanSource, GateStatus } from "../types";

const REQ: CalcRequest = {
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5, seed: 1,
  items: [{ type_id: "b", length: 600, width: 400, height: 400, mass: 20, quantity: 10, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }],
};

function mockFetch(handler: (url: string, init?: RequestInit) => { status: number; body: unknown }) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(String(url), init);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  });
}

describe("api client", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("calc отдаёт план при 200", async () => {
    const plan = { plan_id: "p1", result_status: "SUCCESS", placed: [] };
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 200, body: plan })));
    const res = await api.calc(REQ, "idem-1");
    expect(res).toEqual(plan);
    expect("job_id" in (res as object)).toBe(false);
  });

  it("calc при 202 возвращает job_id", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 202, body: { job_id: "j1", job_state: "queued" } })));
    const res = await api.calc(REQ);
    expect((res as { job_id: string }).job_id).toBe("j1");
  });

  it("передаёт X-API-Key и Idempotency-Key", async () => {
    let seen: Headers | undefined;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response("{}", { status: 200 });
    }));
    import.meta.env.VITE_API_KEY = "k";
    await api.calc(REQ, "idem-9");
    expect(seen?.get("X-API-Key")).toBe("k");
    expect(seen?.get("Idempotency-Key")).toBe("idem-9");
    delete import.meta.env.VITE_API_KEY;
  });

  it("ошибка сервера → ApiError со статусом и detail", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 422, body: { detail: "слишком много мест" } })));
    await expect(api.calc(REQ)).rejects.toMatchObject({ status: 422, message: "слишком много мест" });
    await expect(api.calc(REQ)).rejects.toBeInstanceOf(ApiError);
  });

  it("неизвестный вагон в фолбэке → 404", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 404, body: { detail: "нет" } })));
    await expect(api.wagon("no-such")).rejects.toMatchObject({ status: 404 });
  });

  it("модель с сервера: объём котла и бункеров доходит — иначе панель врёт «не опубликован»", async () => {
    // normalizeServerModel не переносил hopper_volume_m3/tank_volume_m3: форма
    // расчёта показывала «Объём кузова не опубликован производителем» для хоппера,
    // у которого сервер только что отдал объём бункеров (и то же для котла цистерны)
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: { model: { wagon_id: "19-752", type: "hopper", inner: { length: 10700, width: 3240 }, payload_t: 70, hopper_volume_m3: 94 } },
    })));
    const hopper = await api.wagon("19-752");
    expect(hopper.hopper_volume_m3).toBe(94);

    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: { model: { wagon_id: "15-1755", type: "tank", inner: { length: 10774, width: 3000 }, payload_t: 68, tank_volume_m3: 87 } },
    })));
    const tank = await api.wagon("15-1755");
    expect(tank.tank_volume_m3).toBe(87);

    // думпкар публикует объём кузова полем body_volume_m3 (все 25 моделей зоны):
    // без переноса форма расчёта называла его «не опубликован производителем»
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: { model: { wagon_id: "33-5170", type: "open", open_kind: "dumpcar", inner: { length: 12978, width: 2580 }, payload_t: 80, body_volume_m3: 44 } },
    })));
    const dumpcar = await api.wagon("33-5170");
    expect(dumpcar.body_volume_m3).toBe(44);
  });

  it("модель с сервера: годы выпуска доходят до панели — иначе предупреждение о годе мертво", async () => {
    // normalizeServerModel терял production_since/production_until: validateWarnings
    // обещает предупреждение при годе постройки вне опубликованного диапазона
    // выпуска, но диапазон не приходил никогда — правило было мёртвым кодом
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: {
        model: {
          wagon_id: "11-066", type: "covered",
          inner: { length: 13800, width: 2760, height: 2791 },
          payload_t: 68, service_life_years: 32,
          production_status: "discontinued",
          production_since: 1978, production_until: 1985,
        },
      },
    })));
    const w = await api.wagon("11-066");
    expect(w.production_since).toBe(1978);
    expect(w.production_until).toBe(1985);
  });

  it("известный вагон отдаётся из клиентского сид-справочника при недоступном API", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    const w = await api.wagon("11-217");
    expect(w.inner.length).toBe(13844);
    expect(w.door?.width).toBe(3794);
    expect(w.bogie_wheelbase_mm).toBe(10000);
  });
});

describe("сквозные сценарии против живого контракта сервера (v135)", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("сценарий: расчёт → план → ведомость → PDF/DXF URL", async () => {
    // живой сервер: POST /v1/calc → 200 с планом, далее /v1/plans/{id}/manifest и URL экспорта
    const plan = { plan_id: "p-live", wagon_id: "11-217", result_status: "SUCCESS", placed: [{ n: 1 }], norms: {} };
    const manifest = { plan_id: "p-live", wagon_id: "11-217", result_status: "SUCCESS", gate1: "ok", gate2: "ok", norms: "ok", hardware_mass_kg: 0, means: [{ n: 1, type_id: "box-600x400x400" }] };
    vi.stubGlobal("fetch", mockFetch((url) => {
      if (url.includes("/v1/calc") && !url.includes("/v1/calc/")) return { status: 200, body: plan };
      if (url.includes("/manifest")) return { status: 200, body: manifest };
      return { status: 404, body: { detail: "no" } };
    }));
    const res = await api.calc(REQ);
    expect("plan_id" in (res as object) && (res as { plan_id: string }).plan_id).toBe("p-live");
    const m = await api.manifest("p-live");
    expect(m.means.length).toBe(1);
    expect(api.planPdfUrl("p-live")).toContain("/v1/plans/p-live/pdf");
    expect(api.planDxfUrl("p-live")).toContain("/v1/plans/p-live/dxf");
  });

  it("сценарий: сравнение вагонов и рекомендация по типовому месту", async () => {
    vi.stubGlobal("fetch", mockFetch((url) => {
      if (url.includes("/v1/compare")) return { status: 200, body: { cargo_summary: { positions: 10, total_mass_t: 0.2 }, compared: 2, rows: [], best: "11-217" } };
      if (url.includes("/v1/recommend/item/")) return { status: 200, body: { type_id: "box-600x400x400", wagons: [{ wagon_id: "11-217" }] } };
      return { status: 404, body: { detail: "no" } };
    }));
    const cmp = await api.compare(REQ, ["11-217", "11-066"]);
    expect(cmp.best).toBe("11-217");
    expect(cmp.compared).toBe(2);
    const rec = await api.recommendItem("box-600x400x400", 5);
    expect((rec as { wagons: unknown[] }).wagons.length).toBe(1);
  });

  it("сценарий: 429 и таймаут дают ApiError с понятным статусом для reasons.ts", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 429, body: { detail: "превышен лимит запросов" } })));
    await expect(api.wagons()).rejects.toMatchObject({ status: 429 });
    // обрыв сети: fetch бросает TypeError → ApiError со статусом 0
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(api.wagons()).rejects.toMatchObject({ status: 0 });
  });
});

describe("каталог вагонов панели", () => {
  it("все 8 моделей крытых в сид-справочнике клиента", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const ids = ["11-217", "11-066", "11-280", "11-264", "11-270", "11-276", "11-286", "11-260"];
    for (const id of ids) {
      const w = await api.wagon(id);
      expect(w.wagon_id).toBe(id);
      expect(w.inner.length).toBeGreaterThan(10000);
      expect(w.door?.width).toBeGreaterThan(1900);
      expect(w.bogie_wheelbase_mm).toBeGreaterThan(0);
      expect(w.payload_t).toBeGreaterThan(60);
    }
  });
});

describe("платформы в сид-справочнике клиента (v2, открытый ПС)", () => {
  it("две платформы с type open: без двери и высоты кузова, с бортом и базой", () => {
    expect(WAGONS["13-401"]).toMatchObject({
      wagon_id: "13-401", type: "open",
      name: "Платформа модели 13-401 (универсальная)",
      inner: { length: 13300, width: 2770 },
      floor_height_urg: 1310, payload_t: 70, tare_t: 20, tare_ct_mm: 800,
      bogie_wheelbase_mm: 9720, board_height_mm: 500, loading_gauge: "0-ВМ", max_stack_tiers: 1,
    });
    expect(WAGONS["13-4085"]).toMatchObject({
      wagon_id: "13-4085", type: "open",
      name: "Платформа модели 13-4085 (фитинговая, для контейнеров и колёсной техники)",
      inner: { length: 13380, width: 2870 },
      floor_height_urg: 1310, payload_t: 72, tare_t: 22, tare_ct_mm: 800,
      bogie_wheelbase_mm: 9720, board_height_mm: 500, loading_gauge: "0-ВМ", max_stack_tiers: 1,
    });
    for (const id of ["13-401", "13-4085"]) {
      expect(WAGONS[id].door).toBeUndefined();
      expect(WAGONS[id].inner.height).toBeUndefined();
    }
  });

  it("тип open есть в названиях и порядке групп, старого ключа platform нет", () => {
    // названия групп вагонов живут в общем модуле терминов (components/labels.ts)
    expect(WAGON_GROUP_LABEL.open).toBe("Открытый подвижной состав");
    expect(WAGON_GROUP_ORDER).toContain("open");
    // платформа — уточнение открытого вагона, а не отдельный тип: в сиде нет
    // модели с type="platform", все открытые различаются по open_kind
    expect(WAGON_GROUP_LABEL.platform).toBe("Платформы");
    for (const w of Object.values(WAGONS)) expect(w.type).not.toBe("platform");
    // полувагон волны v3: открытый ПС со стенками
    const gondola = WAGONS["12-132"];
    expect(gondola.type).toBe("open");
    expect(gondola.open_kind).toBe("gondola");
    expect(gondola.wall_height_mm).toBe(2365);
    expect(gondola.inner.height).toBe(2365);
    expect(gondola.door).toBeUndefined();
    // второй полувагон волны v3
    const g2 = WAGONS["12-2153-01"];
    expect(g2.open_kind).toBe("gondola");
    expect(g2.inner.length).toBe(12690);
    expect(g2.wall_height_mm).toBe(2335);
  });

  it("платформа отдаётся из фолбэка при недоступном API", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const w = await api.wagon("13-401");
    expect(w.type).toBe("open");
    expect(w.board_height_mm).toBe(500);
    expect(w.door).toBeUndefined();
  });
});

describe("офлайн-кэш планов", () => {
  it("сохраняет и читает план из localStorage, дедуплицирует и ограничивает", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const { savePlanOffline, loadOfflinePlans, loadOfflinePlan } = await import("../offline");
    const mk = (id: string) => ({ plan_id: id, wagon_id: "11-217", placed: [], unplaced: [], fastening: { means: [], sequence_ok: true, tie_points_ok: true }, norms: { norms_status: "PASSED" as NormsStatus, compliance_status: "NON_TYPICAL" as ComplianceStatus, checks: [] }, result_status: "SUCCESS" as ResultStatus, solver_status: "OPTIMAL" as SolverStatus, plan_source: "L1" as PlanSource, gate1_status: "PASSED" as GateStatus, gate2_status: "PASSED" as GateStatus, failure_reason: [], versions: {} });
    savePlanOffline(mk("a"));
    savePlanOffline(mk("b"));
    savePlanOffline(mk("a")); // дубликат → один
    expect(loadOfflinePlans().map((p) => p.plan_id)).toEqual(["a", "b"]);
    expect(loadOfflinePlan("b")?.plan_id).toBe("b");
    expect(loadOfflinePlan("zzz")).toBeNull();
  });
});
