// Синхронизация клиентского справочника с сид-данными сервера (v7).
// Авторитетный сторож расхождений — wagonsSeedSync.test.ts: он читает сид-файлы
// сервера напрямую, а этот снимок держит вторую, независимую проверку.
import { describe, it, expect } from "vitest";
import { WAGONS, WAGON_LIST } from "../client";

const SERVER_SEED: Record<string, { type: string; inner: Record<string, number> }> = {
  "11-217": { type: "covered", inner: { length: 13844, width: 2764, height: 2737 } },
  "11-066": { type: "covered", inner: { length: 13800, width: 2760, height: 2791 } },
  "11-280": { type: "covered", inner: { length: 15720, width: 2770, height: 2791 } },
  "11-264": { type: "covered", inner: { length: 13082, width: 2764, height: 2791 } },
  "11-270": { type: "covered", inner: { length: 13844, width: 2764, height: 2791 } },
  "11-276": { type: "covered", inner: { length: 13844, width: 2764, height: 2800 } },
  "11-286": { type: "covered", inner: { length: 15724, width: 2764, height: 2860 } },
  "11-260": { type: "covered", inner: { length: 16080, width: 2770, height: 3050 } },
  "11-1268": { type: "covered", inner: { length: 18270, width: 2890, height: 3450 } },
  "11-1807-01": { type: "covered", inner: { length: 17680, width: 2564, height: 2790 } },
  "13-401": { type: "open", inner: { length: 13300, width: 2770 } },
  "13-4085": { type: "open", inner: { length: 13380, width: 2870 } },
  "13-4012": { type: "open", inner: { length: 13300, width: 2770 } },
  "13-9004": { type: "open", inner: { length: 18300, width: 2310 } },
  "12-132": { type: "open", inner: { length: 12750, width: 2911, height: 2365 } },
  "12-2153-01": { type: "open", inner: { length: 12690, width: 2922, height: 2335 } },
  "12-9046": { type: "open", inner: { length: 12732, width: 2930, height: 2300 } },
};

describe("справочник вагонов клиента", () => {
  it("содержит все модели сида сервера с теми же габаритами", () => {
    for (const [id, seed] of Object.entries(SERVER_SEED)) {
      const w = WAGONS[id];
      expect(w, id).toBeDefined();
      expect(w.type).toBe(seed.type);
      for (const [k, v] of Object.entries(seed.inner)) {
        expect(w.inner[k as "length" | "width" | "height"], `${id}.${k}`).toBe(v);
      }
    }
  });

  it("библиотека покрывает не менее 28 моделей", () => {
    expect(WAGON_LIST.length).toBeGreaterThanOrEqual(28);
  });

  it("у каждой модели заполнены грузоподъёмность и база", () => {
    for (const w of WAGON_LIST) {
      expect(w.payload_t).toBeGreaterThan(0);
      expect(w.bogie_wheelbase_mm ?? 0).toBeGreaterThan(0);
    }
  });
});
