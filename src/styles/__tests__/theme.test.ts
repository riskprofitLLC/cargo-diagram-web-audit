// Тесты дизайн-системы: контраст токенов текста и размеры целей нажатия.
// Проверяем саму тему, а не разметку: панель обязана оставаться читаемой
// в тёмной и светлой темах и удобной для пальца.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// тест запускается из корня web (vitest), путь к теме относительный
const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Токены темы: значения custom properties из блока :root или html[data-theme]. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start).toBeGreaterThan(-1);
  const block = css.slice(start, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}

function luminance(hex: string): number {
  const c = hex.match(/\w\w/g)!.map((h) => {
    const v = parseInt(h, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES = [
  { name: "тёмная", sel: ":root {" },
  { name: "светлая", sel: 'html[data-theme="light"] {' },
];

describe("theme.css — контраст текста", () => {
  for (const theme of THEMES) {
    it(`${theme.name}: текст и приглушённый текст читаемы на всех поверхностях`, () => {
      const t = tokens(theme.sel);
      const surfaces = ["--surface-0", "--surface-1", "--surface-2", "--surface-3"].map((k) => t[k]);
      for (const textKey of ["--text", "--text-dim", "--text-faint"]) {
        for (const surface of surfaces) {
          expect(contrast(t[textKey], surface)).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it(`${theme.name}: акцент различим на поверхности панели`, () => {
      const t = tokens(theme.sel);
      expect(contrast(t["--accent"], t["--surface-1"])).toBeGreaterThanOrEqual(3);
    });
  }
});

describe("theme.css — цели нажатия", () => {
  it("основная кнопка не ниже 34 px", () => {
    expect(css).toMatch(/\.btn \{[^}]*min-height:\s*34px/);
  });

  it("малая кнопка не ниже 28 px", () => {
    expect(css).toMatch(/\.btn\.sm \{[^}]*min-height:\s*28px/);
  });

  it("кнопка пояснения «?» — цель 24×24 с расширенной областью нажатия", () => {
    expect(css).toMatch(/\.hint-btn \{[^}]*width:\s*24px;\s*height:\s*24px/);
    expect(css).toMatch(/\.hint-btn::after \{[^}]*inset:\s*-4px/);
  });
});

describe("theme.css — типографика и отказы", () => {
  it("мелкий текст не меньше 12 px", () => {
    expect(css).toMatch(/\.small \{[^}]*font-size:\s*12px/);
    expect(css).not.toMatch(/\.small \{[^}]*font-size:\s*11px/);
  });

  it("отказ оформлен блоком с рамкой, а не одним цветом текста", () => {
    expect(css).toMatch(/\.error \{[^}]*border:\s*1px solid var\(--bad\)/);
    expect(css).toMatch(/\.error \{[^}]*background:\s*var\(--bad-bg\)/);
    expect(css).toMatch(/\.statusbar\.fail \{[^}]*border-left:\s*3px solid var\(--bad\)/);
    expect(css).toMatch(/\.statusbar\.warn \{[^}]*border-left:\s*3px solid var\(--warn\)/);
  });
});