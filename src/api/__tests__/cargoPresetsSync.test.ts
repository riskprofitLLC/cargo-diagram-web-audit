// Пресеты панели — зеркало номенклатуры сервера (catalog/cargo_nomenclature.json,
// её же отдаёт /v1/catalog/cargo). Общий type_id с разными числами — два разных
// груза под одним именем: панель присылает в расчёт одно, каталог показывает
// другое. Тест читает номенклатуру напрямую, как сторож serverCodesHuman.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { ALL_PRESETS, itemFromPreset, presetDefaultMass } from "../cargo";

const NOMENCLATURE = join(__dirname, "..", "..", "..", "..", "server", "data", "catalog", "cargo_nomenclature.json");

interface NomItem {
  type_id: string;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  mass?: number | null;
  stackable?: boolean;
  max_load_on_top?: number | null;
}

function nomenclature(): Record<string, NomItem> {
  const doc = JSON.parse(readFileSync(NOMENCLATURE, "utf-8")) as {
    categories: { items: NomItem[] }[];
  };
  const out: Record<string, NomItem> = {};
  for (const cat of doc.categories) for (const it of cat.items) out[it.type_id] = it;
  return out;
}

describe("пресеты панели ↔ номенклатура грузов сервера", () => {
  const server = nomenclature();

  it("габариты, штабелирование и предел нагрузки совпадают с номенклатурой", () => {
    const diffs: string[] = [];
    for (const p of ALL_PRESETS) {
      const s = server[p.type_id];
      if (!s) continue; // пресет только панели — сверять не с чем
      for (const k of ["length", "width", "height"] as const) {
        if (s[k] != null && p[k] !== s[k]) diffs.push(`${p.type_id}.${k} ${p[k]} → ${s[k]}`);
      }
      if (s.stackable != null && p.stackable !== s.stackable) {
        diffs.push(`${p.type_id}.stackable ${p.stackable} → ${s.stackable}`);
      }
      // предел нагрузки сверху: у контейнера он нулевой по правилам главы 9,
      // у остальных — объявленный пресетом либо прежние 200 кг по умолчанию
      const top = p.kind === "container" ? 0 : (p.max_load_on_top ?? 200);
      if (s.max_load_on_top != null && top !== s.max_load_on_top) {
        diffs.push(`${p.type_id}.max_load_on_top ${top} → ${s.max_load_on_top}`);
      }
    }
    expect(diffs).toEqual([]);
  });

  it("типовая масса места совпадает с номенклатурой", () => {
    const diffs: string[] = [];
    for (const p of ALL_PRESETS) {
      const s = server[p.type_id];
      if (!s || s.mass == null) continue;
      if (presetDefaultMass(p) !== s.mass) {
        diffs.push(`${p.type_id}: масса по умолчанию ${presetDefaultMass(p)} → ${s.mass}`);
      }
    }
    expect(diffs).toEqual([]);
  });

  it("пресет со ссылкой на норматив есть в номенклатуре сервера — иначе стандарт назван зря", () => {
    // Пресет, описывающий себя «по ISO 668 / ГОСТ Р 52202-2004», обязан быть в
    // номенклатуре сервера, составленной по тем же стандартам: «cont-45ft-iso»
    // 13716×2438×2693 в каталоге отсутствовал, а высота не соответствовала ни
    // одной опубликованной разновидности — панель выдавала несверенное число за
    // нормативное. Сверять не с чем только у пресетов без ссылки на стандарт.
    const unsourced = ALL_PRESETS.filter((p) => !/ISO 668|ГОСТ Р 52202/.test(p.desc));
    const missing = ALL_PRESETS.filter((p) => /ISO 668|ГОСТ Р 52202/.test(p.desc) && !server[p.type_id])
      .map((p) => p.type_id);
    expect(missing).toEqual([]);
    expect(unsourced.length).toBeGreaterThan(0); // условие проверки не вакуумно
  });

  it("груз «на весь вагон» добавляется одной позицией", () => {
    // лом навалом занимает кузов целиком: десять таких позиций дали бы шестьсот тонн
    const scrap = ALL_PRESETS.find((p) => p.type_id === "scrap-bulk")!;
    expect(itemFromPreset(scrap).quantity).toBe(1);
    // обычный ящик по-прежнему добавляется десятком
    expect(itemFromPreset(ALL_PRESETS.find((p) => p.type_id === "box-600x400x400")!).quantity).toBe(10);
  });
});