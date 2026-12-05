// Причины из таблицы сравнения вагонов — словами и числами, без общих фраз.
// Модель называем человеческим названием (общий словарь панели), а не сырым
// идентификатором сервера: «Сравнимая модель одна — a» ничего не объясняет.
import type { CompareRow } from "../api/types";
import { modelLabelSameAsCompare } from "./labels";

/** Масса крепежа с одним знаком после запятой: в таблице «20» и «20.3» рядом
 *  выглядят как разная точность измерений, хотя это одно и то же число. */
function massKg(value: number): string {
  return value.toFixed(1);
}

/** Занятая доля грузоподъёмности. Сервер отдаёт её от ОДНОГО вагона, поэтому у
 *  комплекта в несколько вагонов число выходит за  100 % («480 %») — на экране
 *  это выглядит как поломка. Показываем среднюю заполняемость вагонов комплекта:
 *  она и есть занятая доля грузоподъёмности. */
/** Занятая доля грузоподъёмности В ПРОЦЕНТАХ НА ОДИН ВАГОН. Сервер отдаёт долю
 *  от ОДНОГО вагона, поэтому у комплекта в несколько вагонов сырое число выходит
 *  за  100 % («480 %»). Одно правило и для таблицы, и для причины выбора модели —
 *  иначе на экране рядом оказывались 85 % и 256 % одного показателя. */
export function utilizationPercent(wagonsNeeded: number, utilization: number): number {
  const perWagon = wagonsNeeded >  0 ? utilization / wagonsNeeded : utilization;
  return perWagon *  100;
}

export function utilizationText(wagonsNeeded: number, utilization: number): string {
  return `${utilizationPercent(wagonsNeeded , utilization).toFixed(1)}%`;
}

/** Почему лучшая модель выгоднее: перечисляем только те показатели,
 *  где она действительно не хуже остальных сравниваемых моделей. */
export function bestReasonText(rows: CompareRow[], best?: string | null): string | null {
  const win = rows.find((r) => r.wagon_id === best);
  if (!win) return null;
  // название модели — из общего словаря панели, тот же текст, что в строке таблицы
  const label = modelLabelSameAsCompare(win.wagon_id);
  const others = rows.filter((r) => r.wagon_id !== win.wagon_id);
  if (!others.length) {
    // та же доля на вагон, что в таблице: сырое число сервера у многовагонного
    // комплекта давало «256 %» рядом с «85 %» в строке той же модели
    const fill = utilizationPercent(win.wagons_needed , win.payload_utilization).toFixed(1);
    return `Сравнимая модель одна — ${label}: вагонов ${win.wagons_needed}, ` +
      `загрузка ${fill}%, крепёж ${massKg(win.hardware_mass_kg)} кг`;
  }
  const parts: string[] = [];
  // сравнение строгое: «меньше» и «выше» — только при настоящем преимуществе.
  // Сервер при равных показателях выбирает модель по алфавиту, и прежние >= / <=
  // выдавали равенство за выигрыш («вагонов нужно меньше (1)» у равных моделей)
  if (others.every((r) => r.wagons_needed > win.wagons_needed)) {
    parts.push(`вагонов нужно меньше (${win.wagons_needed})`);
  }
  if (others.every((r) => r.payload_utilization < win.payload_utilization)) {
    parts.push(`загрузка выше (${utilizationPercent(win.wagons_needed , win.payload_utilization).toFixed(1)}%)`);
  }
  if (others.every((r) => r.hardware_mass_kg > win.hardware_mass_kg)) {
    parts.push(`крепежа меньше (${massKg(win.hardware_mass_kg)} кг)`);
  }
  if (!parts.length) return `${label}: лучшая из сравниваемых моделей по итогам расчёта`;
  return `${label}: ${parts.join(", ")}`;
}

/** Почему рекомендована именно эта модель: в рекомендации крепёж и точки привязки
 * общие на все допустимые вагоны, поэтому причина — из числа вагонов и загрузки. */
export function recommendReasonText(
  wagons: { wagon_id: string; name?: string; wagons_needed: number; payload_utilization: number }[],
  best?: string | null,
): string | null {
  const win = wagons.find((w) => w.wagon_id === best);
  if (!win) return null;
  // название из паспорта модели, иначе — «модель NNN-NNN» из общего словаря
  const label = modelLabelSameAsCompare(win.wagon_id, win.name);
  const others = wagons.filter((w) => w.wagon_id !== win.wagon_id);
  if (!others.length) return `${label}: единственная допустимая модель для этого груза`;
  const parts: string[] = [];
  // строгое сравнение — как в причине сравнения: равенство не выигрыш
  if (others.every((w) => w.wagons_needed > win.wagons_needed)) {
    parts.push(`вагонов нужно меньше (${win.wagons_needed})`);
  }
  if (others.every((w) => w.payload_utilization < win.payload_utilization)) {
    parts.push(`загрузка выше (${utilizationPercent(win.wagons_needed , win.payload_utilization).toFixed(1)}%)`);
  }
  if (!parts.length) return `${label}: лучшая из допустимых моделей по итогам расчёта`;
  return `Рекомендуем ${label}: ${parts.join(", ")}`;
}