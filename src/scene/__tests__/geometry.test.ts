import { describe, it, expect } from "vitest";
import {
  MM, DOOR_SIDE, wagonGeom, doorRectMm, bogieCentersMm, bogieRectMm,
  planToScene, itemBoxScene, isContainer, colorForType, sceneHint, planHint, sceneViewHint,
  boxEdgePositions, cargoEdgesPositions, wagonKind,
} from "../geometry";
import type { WagonInfo } from "../../api/types";
import { WAGONS } from "../../api/client";

const PLATFORM: WagonInfo = WAGONS["13-401"];

const WAGON: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
};

describe("единый источник геометрии (мм → сцена)", () => {
  const g = wagonGeom(WAGON);

  it("1 единица сцены = 1 метр", () => { expect(MM).toBe(1000); });

  it("дверь строго посередине борта по X (а не у торца)", () => {
    const d = doorRectMm(g);
    expect(d.x + d.w / 2).toBeCloseTo(g.L / 2);
    expect(d.w).toBe(3794);
  });

  it("сторона двери единая: DOOR_SIDE=+1 → y=W в 2D и z=+W/2 в 3D", () => {
    expect(DOOR_SIDE).toBe(1);
    const d = doorRectMm(g);
    expect(d.y).toBe(g.W); // 2D: нижний борт
    // та же точка в сцене: z = +W/2
    const [, , sz] = planToScene(g, d.x + d.w / 2, d.y, 0);
    expect(sz).toBeCloseTo(g.W / 2 / MM);
  });

  it("тележки симметричны, центр = точка базы; прямоугольник центрирован на базе", () => {
    const [c1, c2] = bogieCentersMm(g);
    expect(c1 + c2).toBeCloseTo(g.L); // симметрия относительно середины
    expect(c2 - c1).toBeCloseTo(g.base);
    const r = bogieRectMm(c1, g);
    expect(r.x + r.w / 2).toBeCloseTo(c1); // центр прямоугольника = центр тележки
    expect(r.y + r.h / 2).toBeCloseTo(g.W / 2);
  });

  it("план→сцена: центр вагона в (0,0,0), ось вверх — Y", () => {
    const [sx, sy, sz] = planToScene(g, g.L / 2, g.W / 2, g.H);
    expect(sx).toBeCloseTo(0);
    expect(sy).toBeCloseTo(g.H / MM);
    expect(sz).toBeCloseTo(0);
  });

  it("itemBoxScene: размеры [l,h,w] и центр бокса в метрах", () => {
    const b = itemBoxScene(g, { x: 0, y: 0, z: 400, length: 600, width: 400, height: 400 });
    expect(b.size).toEqual([0.6, 0.4, 0.4]);
    expect(b.position[1]).toBeCloseTo(0.6); // z=400 + половина высоты 200 = 0.6 м вверх
    expect(b.position[0]).toBeCloseTo((300 - g.L / 2) / MM);
  });

  it("isContainer — единый для 2D и 3D", () => {
    expect(isContainer({ type_id: "cont-20ft" })).toBe(true);
    expect(isContainer({ type_id: "Контейнер 20" })).toBe(true);
    expect(isContainer({ type_id: "box", kind: "container" })).toBe(true);
    // 6-метровый лес/связка — не контейнер (длина не признак)
    expect(isContainer({ type_id: "timber-stack-6m" })).toBe(false);
    expect(isContainer({ type_id: "box" })).toBe(false);
  });

  it("цвет типа детерминирован: один тип = один цвет", () => {
    expect(colorForType("box-600x400x400")).toBe(colorForType("box-600x400x400"));
    expect(colorForType("a")).not.toBe(colorForType("b"));
  });
});

describe("открытый ПС (платформа) в едином источнике геометрии", () => {
  const OPEN: WagonInfo = {
    wagon_id: "13-401", type: "open",
    inner: { length: 13300, width: 2770 }, // без height
    payload_t: 70, tare_t: 21, tare_ct_mm: 800,
    bogie_wheelbase_mm: 9720, board_height_mm: 500,
  };

  it("признак open, высота борта, нулевая дверь", () => {
    const g = wagonGeom(OPEN);
    expect(g.open).toBe(true);
    expect(g.boardH).toBe(500);
    expect(g.doorW).toBe(0);
    expect(g.doorH).toBe(0);
    expect(g.base).toBe(9720);
  });

  it("fallback высоты: без груза H = высота борта", () => {
    expect(wagonGeom(OPEN).H).toBe(500);
  });

  it("fallback высоты: H = max(верх груза, борт) — масштаб не ломается", () => {
    expect(wagonGeom(OPEN, 2600).H).toBe(2600);
    expect(wagonGeom(OPEN, 300).H).toBe(500);
  });

  it("у крытого вагона open=false и H из inner.height", () => {
    const g = wagonGeom(WAGON, 5000);
    expect(g.open).toBe(false);
    expect(g.H).toBe(2737);
    expect(g.boardH).toBe(0);
    expect(g.doorW).toBe(3794);
  });

  it("тележки платформы считаются от её базы 9720 мм", () => {
    const g = wagonGeom(OPEN);
    const [c1, c2] = bogieCentersMm(g);
    expect(c2 - c1).toBeCloseTo(9720);
    expect(c1 + c2).toBeCloseTo(g.L);
  });
});

describe("тележки сцепа", () => {
  it("у каждого вагона связки свои тележки, а не только у торцов", () => {
    // сцеп из двух платформ: панель рисовала две тележки на концах всей связки,
    // хотя каждая платформа держит свои две — на чертеже не хватало точек опоры
    const two = wagonGeom(PLATFORM, 0, 2);
    const centers = bogieCentersMm(two);
    expect(centers).toHaveLength(4);
    const wagonL = two.L / 2;
    // по две на вагон: первая пара у первого вагона, вторая — у второго
    expect(centers[0] + centers[1]).toBeCloseTo(wagonL);
    expect(centers[2] + centers[3]).toBeCloseTo(wagonL * 3);
    // внутри вагона расстояние между тележками — база
    expect(centers[1] - centers[0]).toBeCloseTo(two.base);
    expect(centers[3] - centers[2]).toBeCloseTo(two.base);
  });

  it("одиночный вагон — прежние две тележки (симметрия и база)", () => {
    const one = wagonGeom(PLATFORM);
    const centers = bogieCentersMm(one);
    expect(centers).toHaveLength(2);
    expect(centers[0] + centers[1]).toBeCloseTo(one.L);
    expect(centers[1] - centers[0]).toBeCloseTo(one.base);
  });
});

describe("зазор между вагонами сцепа", () => {
  it("длина геометрии включает зазоры: сервер размещает по ним груз", () => {
    // панель отправляет inter_wagon_gap_mm (web(v144)), и сервер кладёт места по
    // всей связке вместе с зазорами; геометрия считала длину как n × кузов без
    // зазоров — пол был короче реального на gap×(n−1), места и тележки съезжали
    const one = wagonGeom(PLATFORM);
    const twoNoGap = wagonGeom(PLATFORM, 0, 2);
    const twoGap = wagonGeom(PLATFORM, 0, 2, 600);
    expect(twoNoGap.L).toBe(one.L * 2);
    expect(twoGap.L).toBe(one.L * 2 + 600);
    // три вагона — два зазора
    expect(wagonGeom(PLATFORM, 0, 3, 600).L).toBe(one.L * 3 + 1200);
    // одиночный вагон зазор не растит
    expect(wagonGeom(PLATFORM, 0, 1, 600).L).toBe(one.L);
    // отрицательный зазор не уменьшает длину (контракт ge=0)
    expect(wagonGeom(PLATFORM, 0, 2, -50).L).toBe(twoNoGap.L);
  });
});

describe("сцеп (v5, длинномеры)", () => {
  it("длина геометрии умножается на число вагонов сцепа", () => {
    const one = wagonGeom(PLATFORM);
    const two = wagonGeom(PLATFORM, 0, 2);
    expect(one.L).toBe(13300);
    expect(two.L).toBe(26600);
    expect(two.couplingWagons).toBe(2);
  });

  it("число вагонов сцепа ограничено 1–4", () => {
    expect(wagonGeom(PLATFORM, 0, 0).couplingWagons).toBe(1);
    expect(wagonGeom(PLATFORM, 0, 9).couplingWagons).toBe(4);
  });
});

describe("подписи ограждений в шапках панелей (v70)", () => {
  const tank = wagonGeom(WAGONS["15-1755"]);
  const hopper = wagonGeom(WAGONS["19-752"]);
  const gondola = wagonGeom(WAGONS["12-132"]);
  const platform = wagonGeom(PLATFORM);

  it("крытый вагон — дверь посередине длинного борта, размеры с пояснением осей", () => {
    expect(sceneHint(wagonGeom(WAGON))).toBe("дверь посередине длинного борта");
    const hint = planHint(wagonGeom(WAGON));
    expect(hint).toContain("пол 13844×2764 мм (длина × ширина)");
    expect(hint).toContain("дверь 3794×2343 мм посередине борта");
  });

  it("высота проёма не опубликована — причиной, а не «×0» (v141)", () => {
    // паспорт части моделей высоту проёма не публикует: ноль в подписи выглядел
    // бы фактом («дверь 2400×0 мм»)
    const w: WagonInfo = { ...WAGON, door: { width: 2400, height: null, position: "center_side" } };
    const hint = planHint(wagonGeom(w));
    expect(hint).toContain("дверь 2400 мм, высота не опубликована");
    expect(hint).not.toContain("×0");
  });

  it("платформа — борт и отсутствие проёма, крыши нет", () => {
    expect(sceneHint(platform)).toBe("открытая платформа, борт 500 мм — крыши нет");
    expect(planHint(platform)).toContain("борт 500 мм · дверного проёма нет");
    expect(planHint(platform)).toContain("(длина × ширина)");
  });

  it("полувагон — стенки, а не «борт 0 мм»", () => {
    expect(sceneHint(gondola)).toBe("полувагон, стенки 2365 мм — груз лежит между ними");
    expect(planHint(gondola)).toContain("стенки 2365 мм · дверного проёма нет");
    expect(planHint(gondola)).not.toContain("борт");
  });

  it("объёмный вид описан так, как он нарисован: разреза сцена не делает", () => {
    // приёмка зоны «думпкар»: подпись под сценой уговаривала «продольный разрез —
    // ближняя половина вагона условно скрыта», но сцена рисует вагон целиком
    // (стены полупрозрачные, у открытого ПС крыши нет). Описание не должно
    // обещать то, чего на виде нет
    const dumpcar = wagonGeom({ ...WAGONS["13-401"], open_kind: "dumpcar" });
    const hint = sceneViewHint(dumpcar);
    expect(hint).not.toMatch(/разрез/i);
    expect(hint).not.toMatch(/скрыта/i);
    expect(hint).toMatch(/полупрозрачн/i);
    // у открытого ПС крыши нет — груз виден сверху, и подпись говорит об этом
    expect(hint).toMatch(/крыши нет/i);
    // у крытого вагона груз внутри виден через полупрозрачные стены и крышу
    const covered = sceneViewHint(wagonGeom(WAGON));
    expect(covered).not.toMatch(/разрез/i);
    expect(covered).toMatch(/груз внутри виден/i);
  });

  it("думпкар — откидные борта, а не борт платформы", () => {
    const dumpcar = wagonGeom({ ...WAGONS["13-401"], open_kind: "dumpcar" });
    expect(sceneHint(dumpcar)).toBe("думпкар: кузов с откидными бортами");
    expect(planHint(dumpcar)).toContain("откидные борта · дверного проёма нет");
  });

  it("цистерна и хоппер без двери — не «дверь 0×0»", () => {
    expect(sceneHint(tank)).toBe("цистерна: котёл на раме, дверного проёма нет");
    expect(sceneHint(hopper)).toBe("хоппер: кузов с воронками снизу, дверного проёма нет");
    for (const g of [tank, hopper]) {
      expect(planHint(g)).not.toContain("0×0");
      expect(planHint(g)).toContain("дверного проёма нет");
    }
  });
});

describe("рёбра мест плана одним массивом (производительность сцены)", () => {
  const g = wagonGeom(WAGON);

  it("бокс даёт 12 отрезков — 36 вершин на ребро", () => {
    const pos = boxEdgePositions([1, 2, 3], [0, 0, 0]);
    expect(pos).toHaveLength(72); // 12 рёбер × 2 вершины × 3 координаты
    // габариты соблюдены: половины размеров вокруг центра
    expect(Math.min(...pos)).toBeCloseTo(-1.5);
    expect(Math.max(...pos)).toBeCloseTo(1.5);
  });

  it("центр бокса учтён: вершины сдвинуты на position", () => {
    const pos = boxEdgePositions([2, 2, 2], [10, 0, -5]);
    // x от 9 до 11 (центр 10 ± 1), z от -6 до -4 (центр -5 ± 1)
    expect(Math.min(...pos)).toBeCloseTo(-6);
    expect(Math.max(...pos)).toBeCloseTo(11);
    expect(pos[0]).toBeCloseTo(9);
  });

  it("рёбра всех мест — один плоский массив Float32Array", () => {
    const items = [
      { x: 0, y: 0, z: 0, length: 600, width: 400, height: 400 },
      { x: 700, y: 0, z: 0, length: 600, width: 400, height: 400 },
      { x: 1400, y: 0, z: 0 },
    ];
    const pos = cargoEdgesPositions(g, items);
    expect(pos).toBeInstanceOf(Float32Array);
    // по 72 числа на место — ведомость рёбер собирается одним LineSegments
    expect(pos).toHaveLength(items.length * 72);
    // место без габаритов не даёт нулевых рёбер (минимум 10 мм)
    expect(Math.abs(pos[pos.length - 1])).toBeGreaterThan(0);
  });

  it("пустой список мест — пустой массив", () => {
    expect(cargoEdgesPositions(g, [])).toHaveLength(0);
  });
});

describe("wagonKind — выбор 3D-модели по типу вагона", () => {
  const base = WAGONS["11-217"];
  const kind = (over: Partial<WagonInfo>) => wagonKind({ ...base, ...over });

  it("крытый → covered, изотермический/рефрижератор → reefer", () => {
    expect(kind({ type: "covered" })).toBe("covered");
    expect(kind({ type: "covered", insulated: true })).toBe("reefer");
    expect(kind({ type: "covered", reefer: true })).toBe("reefer");
  });

  it("открытый ПС: платформа / полувагон / думпкар", () => {
    expect(kind({ type: "open", open_kind: "platform" })).toBe("platform");
    expect(kind({ type: "open", open_kind: "gondola" })).toBe("gondola");
    expect(kind({ type: "open", open_kind: "dumpcar" })).toBe("dumpcar");
    expect(kind({ type: "open" })).toBe("platform");
  });

  it("фитинговая платформа — по названию или номеру модели", () => {
    expect(kind({ type: "open", open_kind: "platform", name: "Платформа фитинговая 13-4085" })).toBe("fitting-platform");
    expect(kind({ type: "open", open_kind: "platform", wagon_id: "13-9009" })).toBe("fitting-platform");
  });

  it("двухъярусная платформа — по названию или номеру модели", () => {
    expect(kind({ type: "open", open_kind: "platform", name: "Платформа двухъярусная для автомобилей" })).toBe("double-deck-platform");
    expect(kind({ type: "open", open_kind: "platform", wagon_id: "13-479" })).toBe("double-deck-platform");
  });

  it("цистерна и хоппер — по type и флагам", () => {
    expect(kind({ type: "tank" })).toBe("tank");
    expect(kind({ type: "covered", tank: true })).toBe("tank");
    expect(kind({ type: "hopper" })).toBe("hopper");
    expect(kind({ type: "hopper", hopper: true })).toBe("hopper");
  });

  it("хоппер-дозатор — по слову в названии или номеру модели", () => {
    expect(kind({ type: "hopper", name: "Хоппер-дозатор балласта 55-76" })).toBe("hopper-dispenser");
    expect(kind({ type: "hopper", wagon_id: "55-76" })).toBe("hopper-dispenser");
  });

  it("неизвестный тип — generic", () => {
    expect(kind({ type: "mystery" })).toBe("generic");
    expect(kind({ type: undefined })).toBe("generic");
  });

  it("wagonGeom проставляет kind в геометрию", () => {
    expect(wagonGeom(WAGONS["15-1755"]).kind).toBe("tank");
    expect(wagonGeom(WAGONS["19-752"]).kind).toBe("hopper");
    expect(wagonGeom(WAGONS["11-1807-30"]).kind).toBe("reefer");
  });
});
