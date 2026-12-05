// Предрасчётная проверка против всего парка: заведомо невозможный комплект
// называем до отправки на сервер, человеческим языком и с числами.
import { describe, it, expect } from "vitest";
import { buildFleet, validateAgainstFleet, type FleetWagon } from "../validation";
import type { CalcRequest } from "../api/types";

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 10,
  seed: 1,
  items: [
    {
      type_id: "box-1",
      length: 1200,
      width: 800,
      height: 800,
      mass: 350,
      quantity: 40,
      stackable: true,
      max_load_on_top: 1000,
      kind: "box",
      category: "tarno-shtuchny",
      allowed_orientations: ["xyz", "yxz"],
    },
  ],
};

const FLEET: FleetWagon[] = [
  { wagon_id: "11-217", payload_t: 66, inner: { length: 1380, width: 2830, height: 2295 } },
  { wagon_id: "13-401", payload_t: 70, inner: { length: 13280, width: 2870 } },
];

describe("buildFleet — парк из каталога сервера и клиентского сида", () => {
  it("без каталога сервера парк — клиентский сид, у всех моделей есть паспорт", () => {
    const fleet = buildFleet(null);
    expect(fleet.length).toBeGreaterThan(0);
    for (const w of fleet) {
      expect(w.payload_t).toBeGreaterThan(0);
      expect(w.inner.length).toBeGreaterThan(0);
      expect(w.inner.width).toBeGreaterThan(0);
    }
    // сид знает и платформы без опубликованной высоты кузова
    expect(fleet.some((w) => w.inner.height === undefined)).toBe(true);
  });

  it("модель каталога сервера заменяет сид и дополняет парк новыми моделями", () => {
    const fleet = buildFleet([
      { wagon_id: "99-999", payload_t: 90, inner_mm: { length: 14000, width: 3000 }, cargo_categories: [] },
    ]);
    const added = fleet.find((w) => w.wagon_id === "99-999");
    expect(added).toEqual({ wagon_id: "99-999", payload_t: 90, inner: { length: 14000, width: 3000, height: undefined } });
    // модель сида осталась на месте
    expect(fleet.some((w) => w.wagon_id === "11-217")).toBe(true);
    // каталог главнее сида для той же модели
    const overridden = buildFleet([
      { wagon_id: "11-217", payload_t: 68, inner_mm: { length: 1380, width: 2830, height: 2295 }, cargo_categories: [] },
    ]).find((w) => w.wagon_id === "11-217");
    expect(overridden?.payload_t).toBe(68);
    expect(overridden?.inner.height).toBe(2295);
  });

  it("модель без опубликованных габаритов или грузоподъёмности не судится", () => {
    const fleet = buildFleet([
      { wagon_id: "no-payload", inner_mm: { length: 1000, width: 1000 }, cargo_categories: [] },
      { wagon_id: "no-dims", payload_t: 60, cargo_categories: [] },
    ]);
    expect(fleet.find((w) => w.wagon_id === "no-payload")).toBeUndefined();
    expect(fleet.find((w) => w.wagon_id === "no-dims")).toBeUndefined();
    // неполные модели не добавляются в парк пустышками
    expect(fleet.every((w) => w.payload_t > 0 && w.inner.length > 0 && w.inner.width > 0)).toBe(true);
  });
});

describe("validateAgainstFleet — заведомо невозможный комплект", () => {
  it("пустой парк не судим: нет данных — нет и предупреждений", () => {
    expect(validateAgainstFleet(REQ, [])).toEqual([]);
  });

  it("вместимый комплект предупреждений не даёт", () => {
    expect(validateAgainstFleet(REQ, FLEET)).toEqual([]);
  });

  it("груз тяжелее самой грузоподъёмной модели парка — причина с числами до сервера", () => {
    const heavy: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], mass: 2000, quantity: 40 }],
    };
    const out = validateAgainstFleet(heavy, FLEET);
    expect(out).toHaveLength(1);
    // 80 т против 70 т у самой грузоподъёмной модели
    expect(out[0]).toContain("80.0 т");
    expect(out[0]).toContain("70 т — 13-401");
    expect(out[0]).toContain("разделите груз между вагонами или уменьшите массу");
  });

  it("место крупнее любого кузова парка — названы габариты места и кузова", () => {
    const big: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], length: 140000, width: 30000, height: 1000 }],
    };
    const out = validateAgainstFleet(big, FLEET);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("140000×30000×1000 мм");
    // самый большой кузов по площади пола — платформа
    expect(out[0]).toContain("13280×2870 мм — 13-401");
    expect(out[0]).toContain("разделите его на части");
  });

  it("объёмный груз не судим по габаритам кузова: сервер считает его по объёму котла", () => {
    // у налива/насыпи сервер не размещает места геометрически, а сверяет ОБЪЁМ
    // комплекта с объёмом котла/бункеров (precheck._capacity_violations). Панель
    // применяла к такому грузу ту же проверку «влезает в кузов», что и к ящикам,
    // и обещала отказ сервера там, где сервер считает по объёму и принимает
    const liquid: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], type_id: "tank-diesel", category: "liquid",
                length: 140000, width: 30000, height: 1000 }],
    };
    expect(validateAgainstFleet(liquid, FLEET)).toEqual([]);
  });

  it("место влезает поворотом: крупная сторона вдоль вагона", () => {
    const turned: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], length: 2830, width: 1200, height: 800 }],
    };
    expect(validateAgainstFleet(turned, FLEET)).toEqual([]);
  });

  it("у платформы высота кузова не опубликована — по высоте место не ограничиваем", () => {
    const tall: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], length: 1200, width: 800, height: 4000 }],
    };
    expect(validateAgainstFleet(tall, FLEET)).toEqual([]);
  });

  it("недозаполненную карточку не судим: о ней говорят поля валидации", () => {
    const empty: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], type_id: "", length: 0, width: 0, height: 0 }],
    };
    expect(validateAgainstFleet(empty, FLEET)).toEqual([]);
  });

  it("масса и габариты считаются по всем местам комплекта", () => {
    const two: CalcRequest = {
      ...REQ,
      items: [
        { ...REQ.items[0], mass: 1000, quantity: 40 },
        { ...REQ.items[0], type_id: "box-2", length: 1200, width: 800, height: 800, mass: 1000, quantity: 40 },
      ],
    };
    // 80 т тяжелее самой грузоподъёмной модели парка (70 т)
    const out = validateAgainstFleet(two, FLEET);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("80.0 т");
  });

  it("модель только с длиной кузова и грузоподъёмностью тоже не судится", () => {
    const fleet = buildFleet([
      { wagon_id: "no-width", payload_t: 60, inner_mm: { length: 1000 } as never, cargo_categories: [] },
    ]);
    expect(fleet.find((w) => w.wagon_id === "no-width")).toBeUndefined();
  });

  it("самый большой кузов с опубликованной высотой назван полностью", () => {
    const tallFleet: FleetWagon[] = [
      { wagon_id: "big-covered", payload_t: 70, inner: { length: 13800, width: 2900, height: 2300 } },
      { wagon_id: "13-401", payload_t: 70, inner: { length: 13280, width: 2870 } },
    ];
    const big: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], length: 140000, width: 30000, height: 1000 }],
    };
    const out = validateAgainstFleet(big, tallFleet);
    expect(out[0]).toContain("13800×2900×2300 мм — big-covered");
  });
it("место без названия в причине названо «без названия»", () => {
    const anon: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], type_id: "", length: 140000, width: 30000, height: 1000 }],
    };
    const out = validateAgainstFleet(anon, FLEET);
    expect(out[0]).toContain("«без названия»");
  });

  it("пресетный идентификатор в причине заменяется номером места", () => {
    // «box-600x400x400» — идентификатор справочника для сервера: на экран в
    // сообщении он не попадает, позиция называется номером карточки
    const preset: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], type_id: "box-600x400x400", length: 140000, width: 30000, height: 1000 }],
    };
    const out = validateAgainstFleet(preset, FLEET);
    expect(out[0]).toContain("«место 1»");
    expect(out[0]).not.toContain("box-600x400x400");
  });

  it("своё название позиции в причине остаётся как есть", () => {
    const named: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], type_id: "ящик с инструментом", length: 140000, width: 30000, height: 1000 }],
    };
    const out = validateAgainstFleet(named, FLEET);
    expect(out[0]).toContain("«ящик с инструментом»");
  });

  it("нечисловая масса или количество в сумму не идут", () => {
    const broken: CalcRequest = {
      ...REQ,
      items: [{ ...REQ.items[0], mass: Number.NaN, quantity: Number.NaN }],
    };
    expect(validateAgainstFleet(broken, FLEET)).toEqual([]);
  });
});
