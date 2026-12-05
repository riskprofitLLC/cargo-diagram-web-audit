// Сводные числа по местам плана: их считаем один раз на план, поэтому корректность
// на краевых планах (пустой, без массы, без габаритов) закрыта отдельно.
import { describe, it, expect } from "vitest";
import { cargoCenter, cargoMassText, cargoTop, cargoTypeIds } from "../planMath";
import type { PlacedItem } from "../../api/types";

function place(p: Partial<PlacedItem>): PlacedItem {
  return {
    type_id: "box-600x400x400",
    index: 1,
    x: 0,
    y: 0,
    z: 0,
    orientation: "xyz",
    length: 600,
    width: 400,
    height: 400,
    mass: 20,
    ...p,
  } as PlacedItem;
}

describe("cargoCenter", () => {
  it("пустой план — центр в середине пола", () => {
    expect(cargoCenter([], 13844, 2764)).toEqual({ totalMass: 0, cx: 6922, cy: 1382 });
  });

  it("нулевая масса — так же середина пола, а не деление на ноль", () => {
    const c = cargoCenter([place({ mass: 0 })], 1000, 800);
    expect(c).toEqual({ totalMass: 0, cx: 500, cy: 400 });
  });

  it("места без массы и без габаритов не ломают сводку", () => {
    const c = cargoCenter(
      [place({ index: 1, x: 0, y: 0 }), place({ index: 2, x: 1000, y: 500 })],
      2000,
      1000,
    );
    // оба места по 20 кг в центрах (300;200) и (1300;700)
    expect(c.totalMass).toBe(40);
    expect(c.cx).toBe(800);
    expect(c.cy).toBe(450);
  });

});

describe("cargoTop", () => {
  it("пустой план — верх груза на полу", () => {
    expect(cargoTop([])).toBe(0);
  });

  it("верх самого высокого места с учётом его высоты", () => {
    expect(cargoTop([place({ z: 0, height: 400 }), place({ z: 600, height: 600 })])).toBe(1200);
  });

  it("место без высоты не тянет верх вниз", () => {
    expect(cargoTop([place({ z: 800, height: undefined })])).toBe(800);
  });
});

describe("cargoTypeIds", () => {
  it("пустой план — легенда пуста", () => {
    expect(cargoTypeIds([])).toEqual([]);
  });

  it("типы уникальны и в порядке первого появления", () => {
    expect(cargoTypeIds([place({ type_id: "b" }), place({ type_id: "a" }), place({ type_id: "b" })])).toEqual(["b", "a"]);
  });
});
describe("cargoMassText", () => {
  it("тонны с одним знаком после запятой", () => {
    expect(cargoMassText(20000)).toBe("20.0 т");
    expect(cargoMassText(500)).toBe("0.5 т");
  });

  it("масса меньше пятидесяти килограммов — килограммами, а не «0.0 т»", () => {
    // округление до тонн дало бы «0.0 т» — лёгкий груз выглядел бы безмассовым
    expect(cargoMassText(40)).toBe("40 кг");
    expect(cargoMassText(49.4)).toBe("49 кг");
  });

  it("на границе пятидесяти килограммов — тонны", () => {
    expect(cargoMassText(50)).toBe("0.1 т");
  });
});
