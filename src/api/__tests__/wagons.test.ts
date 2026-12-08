// Справочник моделей на клиенте: офлайн-фолбэк и источник названий для панелей.
// Вынесен из client.ts отдельным модулем — общие словари панели берут названия
// отсюда и не зависят от моков клиента API в тестах.
import { describe, it, expect } from "vitest";
import { WAGONS, WAGON_LIST } from "../wagons";

describe("сид-справочник вагонов", () => {
  it("список моделей — те же записи, что и справочник по идентификатору", () => {
    expect(WAGON_LIST.length).toBe(Object.keys(WAGONS).length);
    for (const w of WAGON_LIST) {
      expect(WAGONS[w.wagon_id]).toBe(w);
    }
  });

  it("у каждой модели есть название, тип и грузоподъёмность", () => {
    // название используют панели как подпись строки; без него в таблицах
    // остался бы голый идентификатор вида «11-217»
    for (const w of WAGON_LIST) {
      expect(w.name && w.name.length > 0, w.wagon_id).toBe(true);
      expect(w.type && w.type.length > 0, w.wagon_id).toBe(true);
      expect(w.payload_t).toBeGreaterThan(0);
    }
  });

  it("крытый вагон 11-217 — база сравнения панели", () => {
    const base = WAGONS["11-217"];
    expect(base.inner).toEqual({ length: 13844, width: 2764, height: 2737 });
    expect(base.door?.width).toBe(3794);
    expect(base.door?.height).toBe(2343);
    expect(base.payload_t).toBe(68);
    expect(base.tare_t).toBe(24);
  });
});