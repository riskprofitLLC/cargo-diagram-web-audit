// Сторожд: подсказки справочника груза не обещают вагон, который матрица
// «груз→вагон» не принимает. Панель подсказывала «лом везут в полувагонах и
// думпкарах», а сервер на заявку лома в думпкар отвечает отказом матрицы —
// пользователь шёл по подсказке прямо в отказ (приёмка зоны «думпкар»).
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { CARGO_CATEGORIES, ALL_PRESETS } from "../cargo";

const MATRIX = join(__dirname, "..", "..", "..", "..", "server", "data", "wagon_matrix.json");

/** Слово о роде вагона в подсказке → ключ матрицы. Полувагон и платформа в
 *  матрице — общий открытый ПС («open»); думпкар, хоппер, цистерна и крытый —
 *  своими ключами. */
const WAGON_WORDS: [RegExp, string][] = [
  [/думпкар/i, "dumpcar"],
  [/хоппер/i, "hopper"],
  [/цистерн/i, "tank"],
  [/полувагон/i, "open"],
  [/платформ/i, "open"],
  // «прикрытие» словом о вагоне не является — требуем «вагон» после «крыт»
  [/крыт[а-я]*\s+вагон/i, "covered"],
];

function allowed(category: string): Set<string> {
  const doc = JSON.parse(readFileSync(MATRIX, "utf-8")) as {
    categories: Record<string, { allowed_wagons?: string[] }>;
  };
  return new Set(doc.categories[category]?.allowed_wagons ?? []);
}

/** Роды вагонов, названные в тексте подсказки. */
function mentioned(text: string): string[] {
  const out: string[] = [];
  for (const [re, key] of WAGON_WORDS) if (re.test(text)) out.push(key);
  return [...new Set(out)];
}

describe("подсказки груза ↔ матрица «груз→вагон»", () => {
  it("категория груза не обещает вагон вне матрицы", () => {
    for (const cat of CARGO_CATEGORIES) {
      const ok = allowed(cat.id);
      for (const kind of mentioned(cat.hint ?? "")) {
        expect(ok.has(kind), `категория ${cat.id} обещает «${kind}», матрица её не принимает`).toBe(true);
      }
    }
  });

  it("пресет груза не обещает вагон вне матрицы", () => {
    for (const p of ALL_PRESETS) {
      const ok = allowed(p.category);
      for (const kind of mentioned(p.desc)) {
        expect(ok.has(kind), `пресет ${p.type_id} обещает «${kind}», матрица его не принимает`).toBe(true);
      }
    }
  });
});
