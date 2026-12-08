// Сид-справочник панели — зеркало сид-данных сервера: по нему считаются
// предрасчётные проверки и подписи плана, поэтому расхождение с сервером даёт
// ложную блокировку («масса превышает грузоподъёмность») или ложный пропуск.
// Тест читает серверные файлы напрямую, как сторож serverCodesHuman.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { WAGON_LIST } from "../wagons";

const SERVER_WAGONS = join(__dirname, "..", "..", "..", "..", "server", "data", "wagons");

interface ServerWagon {
  payload_t?: number;
  tare_t?: number;
  /** сид-файлы сервера держат габариты в inner, а дверной проём — в door */
  inner?: { length?: number; width?: number; height?: number };
  door?: { width?: number; height?: number };
  floor_height_urg?: number;
  bogie_wheelbase_mm?: number | null;
}

function serverWagon(id: string): ServerWagon | null {
  const path = join(SERVER_WAGONS, `${id}.json`);
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as ServerWagon) : null;
}

describe("сид-справочник панели ↔ сид-данные сервера", () => {
  it("у каждой модели панели есть файл на сервере", () => {
    const missing = WAGON_LIST.filter((w) => !serverWagon(w.wagon_id)).map((w) => w.wagon_id);
    expect(missing).toEqual([]);
  });

  it("грузоподъёмность и тара совпадают с сервером", () => {
    const diffs: string[] = [];
    for (const w of WAGON_LIST) {
      const s = serverWagon(w.wagon_id)!;
      if (s.payload_t !== undefined && s.payload_t !== w.payload_t) {
        diffs.push(`${w.wagon_id}: payload ${w.payload_t} → ${s.payload_t}`);
      }
      if (s.tare_t !== undefined && s.tare_t !== w.tare_t) {
        diffs.push(`${w.wagon_id}: tare ${w.tare_t} → ${s.tare_t}`);
      }
    }
    expect(diffs).toEqual([]);
  });

  it("внутренние габариты и дверной проём совпадают с сервером", () => {
    const diffs: string[] = [];
    for (const w of WAGON_LIST) {
      const s = serverWagon(w.wagon_id)!;
      const inner = w.inner;
      if (s.inner?.length !== undefined && s.inner.length !== inner.length) {
        diffs.push(`${w.wagon_id}: inner.length ${inner.length} → ${s.inner.length}`);
      }
      if (s.inner?.width !== undefined && s.inner.width !== inner.width) {
        diffs.push(`${w.wagon_id}: inner.width ${inner.width} → ${s.inner.width}`);
      }
      // высота кузова не у всех моделей: сверяем только когда есть на обеих сторонах
      if (s.inner?.height !== undefined && inner.height !== undefined && s.inner.height !== inner.height) {
        diffs.push(`${w.wagon_id}: inner.height ${inner.height} → ${s.inner.height}`);
      }
      if (s.door?.width !== undefined && s.door.width !== w.door?.width) {
        diffs.push(`${w.wagon_id}: door.width ${w.door?.width} → ${s.door.width}`);
      }
      if (s.door?.height !== undefined && s.door.height !== w.door?.height) {
        diffs.push(`${w.wagon_id}: door.height ${w.door?.height} → ${s.door.height}`);
      }
    }
    expect(diffs).toEqual([]);
  });

  it("высота пола и база тележек совпадают с сервером", () => {
    const diffs: string[] = [];
    for (const w of WAGON_LIST) {
      const s = serverWagon(w.wagon_id)!;
      // высота пола над УГР и база тележек — числа сцены и карточки модели:
      // сверяем только когда обе стороны их публикуют
      if (s.floor_height_urg !== undefined && w.floor_height_urg !== undefined && s.floor_height_urg !== w.floor_height_urg) {
        diffs.push(`${w.wagon_id}: floor_height_urg ${w.floor_height_urg} → ${s.floor_height_urg}`);
      }
      if (
        s.bogie_wheelbase_mm != null &&
        w.bogie_wheelbase_mm != null &&
        s.bogie_wheelbase_mm !== w.bogie_wheelbase_mm
      ) {
        diffs.push(`${w.wagon_id}: bogie_wheelbase_mm ${w.bogie_wheelbase_mm} → ${s.bogie_wheelbase_mm}`);
      }
    }
    expect(diffs).toEqual([]);
  });
});