// Дополнительные тесты geometry.ts: граничные случаи, полувагон, сцеп, isContainer, colorForType.
import { describe, it, expect } from "vitest";
import {
  DOOR_SIDE, wagonGeom, doorRectMm, bogieCentersMm, bogieRectMm,
  planToScene, itemBoxScene, isContainer, colorForType,
} from "../geometry";
import type { WagonInfo } from "../../api/types";

const WAGON: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
};

const GONDOLA: WagonInfo = {
  wagon_id: "12-132",
  type: "open",
  open_kind: "gondola",
  inner: { length: 12750, width: 2911, height: 2365 },
  wall_height_mm: 2365,
  floor_height_urg: 1415,
  payload_t: 69, tare_t: 25, tare_ct_mm: 1130,
  bogie_wheelbase_mm: 8650,
};

describe("geometry: граничные случаи", () => {
  it("wagonGeom: couplingWagons=0 → 1, couplingWagons=5 → 4", () => {
    expect(wagonGeom(WAGON, 0, 0).couplingWagons).toBe(1);
    expect(wagonGeom(WAGON, 0, 5).couplingWagons).toBe(4);
    expect(wagonGeom(WAGON, 0, -1).couplingWagons).toBe(1);
  });

  it("wagonGeom: полувагон — H = inner.height (стенки), boardH=0", () => {
    const g = wagonGeom(GONDOLA);
    expect(g.open).toBe(true);
    expect(g.openKind).toBe("gondola");
    expect(g.H).toBe(2365);
    expect(g.wallH).toBe(2365);
    expect(g.boardH).toBe(0);
    expect(g.doorW).toBe(0);
    expect(g.doorH).toBe(0);
  });

  it("wagonGeom: платформа — H = max(cargoTop, boardH), wallH=0", () => {
    const PLATFORM: WagonInfo = {
      wagon_id: "13-401", type: "open",
      inner: { length: 13300, width: 2770 },
      payload_t: 70, tare_t: 21, tare_ct_mm: 800,
      bogie_wheelbase_mm: 9720, board_height_mm: 500,
    };
    expect(wagonGeom(PLATFORM).H).toBe(500);
    expect(wagonGeom(PLATFORM, 2600).H).toBe(2600);
    expect(wagonGeom(PLATFORM, 300).H).toBe(500);
    expect(wagonGeom(PLATFORM).wallH).toBe(0);
  });

  it("doorRectMm: нулевая дверь у открытого ПС", () => {
    const g = wagonGeom(WAGON);
    const d = doorRectMm(g);
    expect(d.x + d.w / 2).toBeCloseTo(g.L / 2); // центр по X
    expect(d.w).toBe(3794);
    expect(d.h).toBe(2343);

    const open = wagonGeom({
      wagon_id: "13-401", type: "open",
      inner: { length: 13300, width: 2770 },
      payload_t: 70, tare_t: 21, tare_ct_mm: 800,
      bogie_wheelbase_mm: 9720, board_height_mm: 500,
    });
    const d2 = doorRectMm(open);
    expect(d2.w).toBe(0);
    expect(d2.h).toBe(0);
  });

  it("bogieCentersMm: симметрия и база", () => {
    const g = wagonGeom(WAGON);
    const [c1, c2] = bogieCentersMm(g);
    expect(c1 + c2).toBeCloseTo(g.L);
    expect(c2 - c1).toBeCloseTo(g.base);
    expect(c1).toBeLessThan(c2);
  });

  it("wagonGeom: база не больше длины кузова (хопперы v100, v107)", () => {
    // 11-740-01: база 8980 мм при длине кузова 8623 мм — тележки за торцами,
    // подписи «тележка» выходили за рамку чертежа. База ограничена длиной кузова
    const shortHopper: WagonInfo = {
      wagon_id: "11-740-01",
      type: "hopper",
      inner: { length: 8623, width: 3260 },
      payload_t: 64,
      tare_t: 20,
      bogie_wheelbase_mm: 8980,
    };
    const g = wagonGeom(shortHopper);
    expect(g.base).toBe(8623);
    const [c1, c2] = bogieCentersMm(g);
    expect(c1).toBeGreaterThanOrEqual(0);
    expect(c2).toBeLessThanOrEqual(g.L);
  });

  it("bogieRectMm: центрирован на базе", () => {
    const g = wagonGeom(WAGON);
    const [c1] = bogieCentersMm(g);
    const r = bogieRectMm(c1, g);
    expect(r.x + r.w / 2).toBeCloseTo(c1);
    expect(r.y + r.h / 2).toBeCloseTo(g.W / 2);
  });

  it("planToScene: оси X/Z/Y → r3f X/Y/Z", () => {
    const g = wagonGeom(WAGON);
    const [sx, , sz] = planToScene(g, 0, 0, 0);
    // (0,0,0) в плане = левый нижний угол пола
    expect(sx).toBeCloseTo(-g.L / 2 / 1000);
    expect(sz).toBeCloseTo(-DOOR_SIDE * g.W / 2 / 1000);
    // верх кузова → Y = H/MM
    const [, up] = planToScene(g, g.L / 2, g.W / 2, g.H);
    expect(up).toBeCloseTo(g.H / 1000);
  });

  it("itemBoxScene: размеры и позиция для контейнера и обычного груза", () => {
    const g = wagonGeom(WAGON);
    const box = itemBoxScene(g, { x: 1000, y: 500, z: 0, length: 1200, width: 800, height: 600 });
    expect(box.size).toEqual([1.2, 0.6, 0.8]);
    expect(box.position[1]).toBeCloseTo(0.3); // z=0 + h/2 = 300mm = 0.3m
    // центр бокса
    expect(box.position[0]).toBeCloseTo((1000 + 600 - g.L / 2) / 1000);

    const container = itemBoxScene(g, { x: 0, y: 0, z: 0, length: 6058, width: 2438, height: 2591, kind: "container" });
    expect(container.size[0]).toBeCloseTo(6.058);
  });

  it("isContainer: kind=container, type_id содержит cont/контейн", () => {
    expect(isContainer({ type_id: "cont-20ft" })).toBe(true);
    expect(isContainer({ type_id: "CONTAINER-40" })).toBe(true);
    expect(isContainer({ type_id: "контейнер-20" })).toBe(true);
    expect(isContainer({ type_id: "box", kind: "container" })).toBe(true);
    expect(isContainer({ type_id: "timber-stack-6m" })).toBe(false);
    expect(isContainer({ type_id: "box" })).toBe(false);
    expect(isContainer({ type_id: "rail-20m" })).toBe(false);
    expect(isContainer({ type_id: "" })).toBe(false);
  });

  it("colorForType: детерминирован, распределение по палитре", () => {
    expect(colorForType("a")).not.toBe(colorForType("b"));
    // те же входы → те же цвета
    expect(colorForType("test")).toBe(colorForType("test"));
    // все цвета из палитры
    const colors = new Set<string>();
    for (let i = 0; i < 100; i++) {
      colors.add(colorForType(`type${i}`));
    }
    // не больше 8 цветов (размер палитры)
    expect(colors.size).toBeLessThanOrEqual(8);
  });

  it("couplingWagons: сцеп удваивает длину, считает границы", () => {
    const PLATFORM: WagonInfo = {
      wagon_id: "13-401", type: "open",
      inner: { length: 13300, width: 2770 },
      payload_t: 70, tare_t: 21, tare_ct_mm: 800,
      bogie_wheelbase_mm: 9720, board_height_mm: 500,
    };
    const one = wagonGeom(PLATFORM, 0, 1);
    const two = wagonGeom(PLATFORM, 0, 2);
    const three = wagonGeom(PLATFORM, 0, 3);
    expect(one.L).toBe(13300);
    expect(two.L).toBe(26600);
    expect(three.L).toBe(39900);
    expect(one.couplingWagons).toBe(1);
    expect(two.couplingWagons).toBe(2);
    expect(three.couplingWagons).toBe(3);
  });
});