// Сводные числа по местам плана: один проход вместо трёх на каждый рендер.
// Панель перерисовывается при каждом наведении на место, поэтому тяжёлые
// сводки по всем местам считаются один раз на план (useMemo), а не на рендер.
import type { PlacedItem } from "../api/types";

/** Масса груза и координаты его центра тяжести (мм). */
export interface CargoCenter {
  totalMass: number;
  cx: number;
  cy: number;
}

/**
 * Центр тяжести груза по местам плана. Место без массы или без габаритов
 * не учитывается — план может не отдать эти поля. Пустой план или нулевая
 * масса дают центр в середине пола (cx = L/2, cy = W/2).
 */
export function cargoCenter(placed: PlacedItem[], floorL: number, floorW: number): CargoCenter {
  let totalMass = 0;
  let mx = 0;
  let my = 0;
  for (const p of placed) {
    const m = p.mass ?? 0;
    if (!Number.isFinite(m) || m <= 0) continue;
    totalMass += m;
    mx += m * (p.x + (p.length ?? 0) / 2);
    my += m * (p.y + (p.width ?? 0) / 2);
  }
  if (totalMass <= 0) return { totalMass: 0, cx: floorL / 2, cy: floorW / 2 };
  return { totalMass, cx: mx / totalMass, cy: my / totalMass };
}

/** Масса груза подписью у центра тяжести на плане (килограммы на входе):
 *  тонны с одним знаком после запятой, но массу меньше пятидесяти килограммов
 *  называем килограммами — округление до тонн дало бы «0.0 т» и лёгкий груз
 *  выглядел бы безмассовым (ноль не должен выглядеть фактом). */
export function cargoMassText(massKgTotal: number): string {
  if (massKgTotal <  50) return `${Math.round(massKgTotal)} кг`;
  return `${(massKgTotal / 1000).toFixed(1)} т`;
}

/** Верх груза над полом (мм): нужен для высоты открытого вагона в 2D и 3D. */
export function cargoTop(placed: PlacedItem[]): number {
  let top = 0;
  for (const p of placed) {
    const z = p.z + (p.height ?? 0);
    if (z > top) top = z;
  }
  return top;
}

/** Места плана в порядке погрузки: копия, отсортированная по номеру места. */
export function sortedByIndex(placed: PlacedItem[]): PlacedItem[] {
  return [...placed].sort((a, b) => a.index - b.index);
}

/** Уникальные типы груза плана в порядке первого появления (легенда цветов). */
export function cargoTypeIds(placed: PlacedItem[]): string[] {
  return [...new Set(placed.map((p) => p.type_id))];
}