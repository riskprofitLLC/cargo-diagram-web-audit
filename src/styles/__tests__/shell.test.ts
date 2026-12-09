// Оболочка панели — согласованность после всех волн: единые токены текста,
// перенос подписей кнопок, видимый фокус полей, единые отступы шапок.
// Правила живут в theme.css, поэтому проверяем сам файл и токены обеих тем.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Блок правила по селектору из общего списка через запятую. */
function block(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("(?:^|[\\s{,;])" + esc + "\\s*(?:,[^{}]*)?\\{([^}]*)\\}");
  const m = re.exec(css);
  expect(m, `правило ${selector} должно быть в theme.css`).not.toBeNull();
  return m![1];
}

/** Значения токенов темы: dark — блок :root, light — блок data-theme="light". */
function tokens(theme: "dark" | "light"): Record<string, string> {
  const start = theme === "dark" ? css.indexOf(":root {") : css.indexOf('html[data-theme="light"]');
  expect(start, `блок темы ${theme} должен быть в theme.css`).toBeGreaterThan(-1);
  const end =
    theme === "dark"
      ? css.indexOf('html[data-theme="light"]')
      : css.indexOf("* { box-sizing");
  const body = css.slice(start, end);
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Цвет в rgb 0..1 с альфой. */
function toRgba(value: string): { r: number; g: number; b: number; a: number } {
  if (value.startsWith("#")) {
    let h = value.slice(1);
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return {
      r: parseInt(h.slice(0, 2), 16) / 255,
      g: parseInt(h.slice(2, 4), 16) / 255,
      b: parseInt(h.slice(4, 6), 16) / 255,
      a: 1,
    };
  }
  const m = value.match(/rgba?\(([^)]+)\)/);
  expect(m, `цвет ${value} должен разбираться`).not.toBeNull();
  const p = m![1].split(",").map((x) => parseFloat(x));
  return { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a: p.length > 3 ? p[3] : 1 };
}

/** Сила света канала по sRGB. */
function chan(v: number): number {
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
/** Яркость цвета. */
function lum(c: { r: number; g: number; b: number }): number {
  return 0.2126 * chan(c.r) + 0.7152 * chan(c.g) + 0.0722 * chan(c.b);
}

/** Контраст двух цветов (WCAG). */
function ratio(fg: { r: number; g: number; b: number }, bg: { r: number; g: number; b: number }): number {
  const l1 = lum(fg);
  const l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Полупрозрачный цвет на непрозрачной подложке. */
function over(fg: { r: number; g: number; b: number; a: number }, bg: { r: number; g: number; b: number }) {
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

describe("theme.css — текст оболочки читаем в обеих темах", () => {
  // статусные токены (--bad/--warn) для ТЕКСТА не годятся: на подложках темы
  // они дают 4.2–4.4:1 при требовании 4.5:1 — для текста есть *-text токены
  const TEXT_RULES = [".error", ".field-error", ".icon-btn.danger", ".chip.bad", ".chip.ok", ".chip.warn", ".btn.danger"];

  it("текст причин и предупреждений взят из *-text токенов, а не статусных", () => {
    for (const sel of TEXT_RULES) {
      expect(block(sel), `${sel} должен красить текст *-text токеном`).toMatch(/color:\s*var\(--(?:bad|warn|ok)-text\)/);
    }
  });

  it("пары «текст на фоне» обеих тем держат 4.5:1", () => {
    for (const theme of ["dark", "light"] as const) {
      const t = tokens(theme);
      const base = toRgba(t["surface-1"]);
      const pairs: Array<[string, string]> = [
        ["text", "surface-1"],
        ["text-dim", "surface-1"],
        ["ok-text", "ok-bg"],
        ["warn-text", "warn-bg"],
        ["bad-text", "bad-bg"],
        ["info-text", "surface-2"],
      ];
      for (const [fg, bg] of pairs) {
        const f = toRgba(t[fg]);
        const b = toRgba(t[bg]);
        const effBg = b.a < 1 ? over(b, base) : b;
        const effFg = f.a < 1 ? over(f, effBg) : f;
        expect(ratio(effFg, effBg), `${theme}: ${fg} на ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("theme.css — единый стиль кнопок и чипов", () => {
  it("подпись кнопки не рвётся по буквам: в таблице оболочки ячейка наследует\n     перенос внутри слова, и подпись разделялась на две строки", () => {
    expect(block(".btn")).toMatch(/overflow-wrap:\s*normal/);
  });

  it("подпись кнопки не рвётся по словам: в узкой ячейке действий «PDF-эскиз» уходил на две строки, и кнопка одного класса становилась выше остальных", () => {
    expect(block(".btn")).toMatch(/white-space:\s*nowrap/);
    // кнопки действий строки не сжимаются переполненной ячейкой
    expect(block(".row-actions .btn")).toMatch(/flex-shrink:\s*0/);
  });

  it("все варианты кнопки — цель касания не меньше 24 px", () => {
    for (const sel of [".btn", ".btn.sm"]) {
      const min = Number(/min-height:\s*(\d+)px/.exec(block(sel))?.[1]);
      expect(min, `${sel} должен задавать min-height`).toBeGreaterThanOrEqual(24);
    }
  });

  it("чипы одной типографики: мелкий моно-кегль у всех состояний", () => {
    const chip = block(".chip");
    expect(chip).toMatch(/font-family:\s*var\(--mono\)/);
    for (const sel of [".chip.ok", ".chip.warn", ".chip.bad", ".chip.info"]) {
      expect(block(sel)).toMatch(/color:\s*var\(--(?:ok|warn|bad|info)-text\)/);
    }
  });
});

describe("theme.css — единые отступы и размеры оболочки", () => {
  it("шапки панели и карточки вида имеют одни отступы", () => {
    expect(block(".panel > .head")).toMatch(/padding:\s*8px 12px/);
    expect(block(".view-card > .head")).toMatch(/padding:\s*8px 12px/);
  });

  it("карточки оболочки одного радиуса: панель, вид, место груза", () => {
    for (const sel of [".panel", ".view-card", ".item-card"]) {
      expect(block(sel)).toMatch(/border-radius:\s*var\(--r-lg\)/);
    }
  });

  it("горизонтальные отступы рабочих зон одинаковы", () => {
    // статус-бар, виды и нижняя панель выровнены по одному краю листа
    expect(block(".statusbar")).toMatch(/padding:\s*10px 16px/);
    expect(block(".views")).toMatch(/padding:\s*12px 16px/);
    expect(block(".bottom")).toMatch(/padding:\s*0 16px 14px/);
  });
});

describe("theme.css — фокус с клавиатуры виден", () => {
  it("общая рамка фокуса задана глобально и берётся из токена --focus-ring", () => {
    // рамка оболочки — из токена, а не из литерала в каждом правиле: одна
    // намеренная толщина и цвет акцента в обеих темах
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*var\(--focus-ring\)/);
  });

  it("поля формы не гасят рамку фокуса: свечение не заменяет контур", () => {
    const focus = block("input:focus-visible");
    expect(focus).toMatch(/outline:\s*var\(--focus-ring\)/);
    // правило без -visible не должно снимать контур совсем
    const plain = block("input:focus");
    expect(plain).not.toMatch(/outline:\s*none/);
  });
});
