// K1 приёмки: в легенде сокращений каталога «думкар» и «думпкар» шли отдельными
// пунктами с одинаковым описанием. Сторож держит единое напление и уникальность
// пунктов легенды: один род вагона — одно слово и одно описание.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { WAGON_TYPE_HINT, WAGON_TYPE_NAME } from "../labels";

const LABELS = readFileSync(join(__dirname, "..", "labels.ts"), "utf8");
const CARGO = readFileSync(join(__dirname, "..", "..", "api", "cargo.ts"), "utf8");

describe("терминология думпкара (K1)", () => {
  it("в словарях панели нет старого написания «думкар»", () => {
    for (const src of [LABELS, CARGO]) {
      expect(src).not.toMatch(/думкар(?!п)/i);
    }
  });

  it("легенда каталога называет каждый род вагона одним словом", () => {
    const names = Object.values(WAGON_TYPE_NAME).map((n) => n.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    // описание одного рода не повторяется двумя пунктами легенды
    const hints = Object.values(WAGON_TYPE_HINT);
    expect(new Set(hints).size).toBe(hints.length);
  });

  it("думпкар назван одинаково во всех словарях панели", () => {
    expect(WAGON_TYPE_NAME.dumpcar).toBe("думпкар");
    expect(WAGON_TYPE_HINT.dumpcar).toMatch(/^Думпкар/);
  });
});
