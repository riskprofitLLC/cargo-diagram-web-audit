// Контраст и типографика темы: текст чипов и призыва обязан быть читаем
// в светлой и тёмной теме, длинные строки — переноситься, а не ломать вёрстку.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Значения custom properties блока (только hex). */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, `блок ${selector} должен быть в theme.css`).toBeGreaterThan(-1);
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
  // поверхности темы: чипы и подписи стоят именно на них
  { name: "тёмная", sel: ":root {", surfaces: ["#0b0f14", "#121924", "#0f1620", "#1a2432"] },
  { name: "светлая", sel: 'html[data-theme="light"] {', surfaces: ["#ffffff", "#f4f6f9", "#eef2f7", "#e6ecf3"] },
];
const CHIP_TEXT = ["--ok-text", "--warn-text", "--bad-text", "--info-text"];

describe("theme.css — контраст чипов статусов", () => {
  for (const theme of THEMES) {
    it(`${theme.name}: подписи чипов читаемы на всех поверхностях`, () => {
      const t = tokens(theme.sel);
      for (const key of CHIP_TEXT) {
        expect(t[key], `${key} должен быть задан в ${theme.name} теме`).toBeDefined();
        for (const surface of theme.surfaces) {
          expect(contrast(t[key], surface), `${key} на ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  it("светлая тема использует затемнённые подписи чипов, тёмная — яркие", () => {
    const dark = tokens(":root {");
    const light = tokens('html[data-theme="light"] {');
    for (const key of CHIP_TEXT) {
      expect(light[key]).not.toBe(dark[key]);
    }
  });

  it("призыв первого экрана использует токен акцента текста, читаемый на светлой поверхности", () => {
    expect(css).toMatch(/\.first-screen-cta\s*\{[^}]*color:\s*var\(--accent-text\)/);
    const light = tokens('html[data-theme="light"] {');
    expect(contrast(light["--accent-text"], "#f4f6f9")).toBeGreaterThanOrEqual(4.5);
    // в тёмной теме токен определён тоже — иначе цвет потерялся бы
    expect(css).toMatch(/--accent-text:\s*var\(--accent\)/);
  });
});

/** Значения custom properties блока любым значением (включая var()-ссылки). */
function rawTokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, `блок ${selector} должен быть в theme.css`).toBeGreaterThan(-1);
  const block = css.slice(start, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Значение токена с разрешением var()-ссылок внутри темы. */
function tokenValue(t: Record<string, string>, key: string): string {
  const v = t[key];
  expect(v, `токен ${key} должен быть задан`).toBeDefined();
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  return ref ? tokenValue(t, ref[1]) : v;
}

describe("theme.css — цветной текст управляющих элементов", () => {
  for (const theme of THEMES) {
    it(`${theme.name}: предупреждение, отмена и активные состояния не ниже 4.5:1`, () => {
      const t = rawTokens(theme.sel);
      // обычные статусные цвета (--warn, --bad, --accent) на тёмной и светлой
      // поверхности не добирают контраст текста — элементы берут *-text токены
      expect(css).toMatch(/\.warn \{[^}]*color:\s*var\(--warn-text\)/);
      expect(css).toMatch(/\.btn\.danger \{[^}]*color:\s*var\(--bad-text\)/);
      expect(css).toMatch(/\.btn\.active \{[^}]*color:\s*var\(--accent-text\)/);
      expect(css).toMatch(/\.catalog-group-head\[aria-expanded="true"\] \{[^}]*color:\s*var\(--accent-text\)/);
      // предупреждение плана и формы — на фоне панели
      expect(contrast(tokenValue(t, "--warn-text"), theme.surfaces[1])).toBeGreaterThanOrEqual(4.5);
      // кнопка «Отменить» и активная вкладка — на фоне кнопки
      expect(contrast(tokenValue(t, "--bad-text"), theme.surfaces[3])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokenValue(t, "--accent-text"), theme.surfaces[3])).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("theme.css — длинные строки не ломают вёрстку", () => {
  it("чип статуса переносит длинную причину, а не расширяет страницу", () => {
    // раньше стоял white-space: nowrap: длинная причина отказа выезжала за экран
    expect(css).not.toMatch(/\.chip \{[^}]*white-space:\s*nowrap/);
    // перенос внутри слова — только когда слово само не влезает: anywhere рвал
    // и короткие подписи («размещено полностью» рассыпался на столбик из букв
    // в узкой колонке), break-word переносит по словам и рвёт лишь неуместимое
    expect(css).toMatch(/\.chip \{[^}]*overflow-wrap:\s*break-word/);
  });

  it("ячейки таблиц любой ширины переносят длинные названия внутри слова", () => {
    // у всех таблиц оболочки: план, ведомость, справочники и сравнение
    expect(css).toMatch(
      /table\.data td,\s*table\.catalog-table td,\s*table\.manifest-table td,\s*table\.recommend-table td\s*\{[^}]*overflow-wrap:\s*anywhere/,
    );
  });

  it("название груза в легенде тоже переносится", () => {
    expect(css).toMatch(/\.legend span \{[^}]*overflow-wrap:\s*anywhere/);
  });
});

describe("theme.css — размеры текста", () => {
  it("подписи числовых полей не меньше 12 px", () => {
    const m = /\.sub-label \{[^}]*font-size:\s*(\d+(?:\.\d+)?)px/.exec(css);
    expect(m, "правило .sub-label должно быть в theme.css").not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(12);
  });

  it("основной текст панели не мельче 13 px", () => {
    const m = /body \{[^}]*font-size:\s*(\d+(?:\.\d+)?)px/.exec(css);
    expect(Number(m![1])).toBeGreaterThanOrEqual(13);
  });
});
