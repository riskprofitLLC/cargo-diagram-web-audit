// Шаблоны типовых комплектов: набор мест и вагон одним выбором.
// Проверяем валидность каждого комплекта для своей модели и терминологию
// описаний — на экране не должно быть кодов и жаргона.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { SET_TEMPLATES, itemsFromTemplate } from "../cargoSets";
import { ALL_PRESETS } from "../cargo";
import { WAGONS } from "../client";
import { validateRequest } from "../../validation";
import type { CalcRequest } from "../types";

/** Коды родов груза и пресетов: «tarno-shtuchny», «box-600x400x400». */
const CODE_RE = /\b[a-z][a-z0-9]*(?:[-_][a-z0-9]+)+\b/g;
/** Сокращения, которые панель расшифровывает при показе. */
const ABBREVS = ["ЦТ", "УГР", "ПС", "API", "L1", "L2"];
/** Идентификаторы пресетов груза (вид-габариты). */
const ID_RE = /\b(?:box|cont|timber|metal|coil|scrap|truck|bulldozer|boiler|sleeper)-[a-z0-9]+(?:-[a-z0-9]+)*\b/;
/** Сырые коды глав и проверок сервера заглавными. */
const UPPER_CODE_RE = /\b[A-ZА-ЯЁ]{3,}(?:_[A-ZА-ЯЁ\d]+)+\b/;

function firstCode(text: string): string | null {
  for (const m of text.matchAll(CODE_RE)) return m[0];
  return null;
}

function jargon(text: string): string | null {
  const abbr = ABBREVS.find((a) =>
    new RegExp(`(?:^|[^\u0400-\u04FFA-Za-z])${a}(?![\u0400-\u04FFA-Za-z])`).test(text),
  );
  return ID_RE.exec(text)?.[0] ?? firstCode(text) ?? abbr ?? UPPER_CODE_RE.exec(text)?.[0] ?? null;
}

describe("шаблоны комплектов", () => {
  it("шаблонов от трёх до пяти, у каждого название, описание и вагон", () => {
    expect(SET_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    expect(SET_TEMPLATES.length).toBeLessThanOrEqual(5);
    for (const t of SET_TEMPLATES) {
      expect(t.id, "идентификатор шаблона").toMatch(/^[a-z][a-z0-9-]*$/);
      expect(t.title.length, `название «${t.id}»`).toBeGreaterThan(5);
      expect(t.desc.length, `описание «${t.id}»`).toBeGreaterThan(40);
      expect(WAGONS[t.wagon_id], `вагон «${t.wagon_id}» шаблона «${t.id}»`).toBeDefined();
      expect(t.items.length).toBeGreaterThan(0);
    }
  });

  it("идентификаторы шаблонов уникальны", () => {
    const ids = SET_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("шаблон не расходится с номенклатурой сервера по общему type_id", () => {
    // тот же класс дефекта, что чинила волна web(v109) у пресетов: общий
    // type_id с разными числами — два разных груза под одним именем. Шаблон
    // «scrap-bulk» собирал четыре позиции по 4 т, тогда как номенклатура сервера
    // описывает scrap-bulk как лом навалом на весь кузов: 12000×2800×1500 мм,
    // 60 т, одна позиция — в каталоге и в форме оказывались разные грузы
    const nom = JSON.parse(
      readFileSync(join(__dirname, "..", "..", "..", "..", "server", "data", "catalog",
        "cargo_nomenclature.json"), "utf-8"),
    ) as { categories: { items: Record<string, unknown>[] }[] };
    const byId: Record<string, Record<string, unknown>> = {};
    for (const cat of nom.categories) for (const it of cat.items) byId[it.type_id as string] = it;
    const diffs: string[] = [];
    for (const t of SET_TEMPLATES) {
      for (const spec of t.items) {
        const srv = byId[spec.preset];
        if (!srv) continue; // пресет только панели — сверять не с чем
        if (typeof srv.mass === "number" && srv.mass > 0 && spec.mass !== srv.mass) {
          diffs.push(`${t.id}/${spec.preset}: масса ${spec.mass} → ${srv.mass}`);
        }
        if (typeof srv.quantity === "number" && spec.quantity !== srv.quantity) {
          diffs.push(`${t.id}/${spec.preset}: количество ${spec.quantity} → ${srv.quantity}`);
        }
      }
    }
    expect(diffs).toEqual([]);
  });

  it("шаблон не сочетает вагон и груз, которые матрица «груз → вагон» отвергает", () => {
    // шаблон — готовый комплект одним кликом: если его пара «вагон + груз»
    // запрещена матрицей сервера, пользователь получает отказ сразу после выбора
    const matrix = JSON.parse(
      readFileSync(join(__dirname, "..", "..", "..", "..", "server", "data", "wagon_matrix.json"), "utf-8"),
    ) as { categories: Record<string, { allowed_wagons: string[] }> };
    const bad: string[] = [];
    for (const t of SET_TEMPLATES) {
      const wagon = WAGONS[t.wagon_id];
      const keys = new Set<string>([wagon?.type ?? "covered"]);
      if (wagon?.open_kind) {
        keys.add(wagon.open_kind);
        // думпкар матрица сужает до своего вида: род открытого ПС в него не идёт
        if (wagon.open_kind === "dumpcar") keys.delete("open");
      }
      for (const spec of t.items) {
        const preset = ALL_PRESETS.find((p) => p.type_id === spec.preset)!;
        const allowed = matrix.categories[preset.category]?.allowed_wagons ?? [];
        if (![...keys].some((k) => allowed.includes(k))) {
          bad.push(`${t.id}: ${spec.preset} (${preset.category}) не допускается в ${t.wagon_id}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("каждый шаблон ссылается на существующий пресет", () => {
    for (const t of SET_TEMPLATES) {
      for (const spec of t.items) {
        const preset = ALL_PRESETS.find((p) => p.type_id === spec.preset);
        expect(preset, `пресет ${spec.preset} шаблона «${t.id}»`).toBeDefined();
        expect(spec.mass).toBeGreaterThan(0);
        expect(spec.quantity).toBeGreaterThan(0);
      }
    }
  });
});

describe("комплект шаблона валиден для своей модели", () => {
  for (const t of SET_TEMPLATES) {
    it(`«${t.title}» проходит проверку формы без ошибок`, () => {
      const req: CalcRequest = {
        wagon_id: t.wagon_id,
        goal: "max_fit",
        time_limit_s: 30,
        seed: 1,
        items: itemsFromTemplate(t),
      };
      const errs = validateRequest(req, WAGONS[t.wagon_id]);
      expect(errs.map((e) => e.message)).toEqual([]);
    });
  }

  it("позиции шаблона — свежие объекты: правка формы не меняет шаблон", () => {
    const t = SET_TEMPLATES[0];
    const first = itemsFromTemplate(t);
    first[0].mass = 999999;
    first[0].quantity = 1;
    const second = itemsFromTemplate(t);
    expect(second[0].mass).toBe(t.items[0].mass);
    expect(second[0].quantity).toBe(t.items[0].quantity);
  });

  it("неизвестный пресет в шаблоне — ошибка с именем шаблона", () => {
    const broken = { ...SET_TEMPLATES[0], id: "broken", items: [{ preset: "нет-такого", mass: 10, quantity: 1 }] };
    expect(() => itemsFromTemplate(broken)).toThrow(/broken/);
  });
});

/** Одно ли это слово с учётом русских окончаний: «брёвен» и «брёвна» — одно. */
function sameWord(a: string, b: string): boolean {
  if (a.includes(b) || b.includes(a)) return true;
  const n = Math.min(4, a.length, b.length);
  return n >= 4 && a.slice(0, n) === b.slice(0, n);
}

function wordsOf(text: string): string[] {
  return text.toLowerCase().split(/[^а-яёa-z0-9]+/).filter((w) => /[а-яё]/.test(w) && w.length >= 4);
}

describe("название комплекта называет свой груз", () => {
  for (const t of SET_TEMPLATES) {
    it(`«${t.title}» — груз назван по своим позициям`, () => {
      // приёмка блока ввода: комплект «Пиломатериалы» набирал штабели брёвен —
      // название обещало один груз, а форма заполнялась другим. Содержательное
      // слово позиции обязано быть в названии комплекта
      const itemWords: string[] = [];
      for (const spec of t.items) {
        const preset = ALL_PRESETS.find((p) => p.type_id === spec.preset);
        expect(preset, `пресет ${spec.preset}`).toBeDefined();
        itemWords.push(...wordsOf(preset!.title));
      }
      const titleWords = wordsOf(t.title);
      const named = itemWords.some((w) => titleWords.some((tw) => sameWord(w, tw)));
      expect(named, `слова позиций: ${itemWords.join(", ")}; название: ${t.title}`).toBe(true);
    });
  }
});

describe("описание готовит к результату расчёта", () => {
  it("рулоны стоя: описание называет нормативное крепление от опрокидывания", () => {
    // рулоны стоя всегда требуют крепления от опрокидывания и распорной рамы —
    // отказ сервера объяснён в описании, а не становится сюрпризом
    const coils = SET_TEMPLATES.find((t) => t.id === "coils-gondola");
    expect(coils?.desc).toMatch(/опрокидыван/);
  });

  it("брёвна: описание называет возможный частичный план", () => {
    // штабели широкие: на полу платформы влезают не все — об этом сказано заранее
    const timber = SET_TEMPLATES.find((t) => t.id === "timber-platform");
    expect(timber?.desc).toMatch(/частичный план/);
  });
});

describe("терминология шаблонов и пресетов", () => {
  it("название и описание шаблона без кодов и жаргона", () => {
    for (const t of SET_TEMPLATES) {
      const text = `${t.title} ${t.desc}`;
      expect(jargon(text), `шаблон «${t.id}»`).toBeNull();
    }
  });

  it("описание шаблона объясняет, что произойдёт при выборе", () => {
    for (const t of SET_TEMPLATES) {
      expect(t.desc, `шаблон «${t.id}»`).toMatch(/При выборе/);
    }
  });

  it("у каждого пресета человеческие название и описание без кодов", () => {
    for (const p of ALL_PRESETS) {
      const text = `${p.title} ${p.desc}`;
      expect(p.title.length, `пресет ${p.type_id}`).toBeGreaterThan(3);
      expect(p.desc.length, `пресет ${p.type_id}`).toBeGreaterThan(20);
      expect(jargon(text), `пресет ${p.type_id}`).toBeNull();
    }
  });
});
