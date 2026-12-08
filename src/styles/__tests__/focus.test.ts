// Видимый фокус: правила живут в theme.css, проверяем сам файл.
// Клавиатурный пользователь обязан видеть, где он находится.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

describe("theme.css — видимый фокус", () => {
  it("глобальное правило :focus-visible рисует контур акцентом", () => {
    // рамка берётся из токена --focus-ring, а не из литерала в каждом правиле
    expect(css).toMatch(/:focus-visible \{[^}]*outline:\s*var\(--focus-ring\)/);
    // контур не приклеен к элементу: виден и на любом фоне
    expect(css).toMatch(/:focus-visible \{[^}]*outline-offset:\s*2px/);
  });

  it("токен --focus-ring задан в обеих темах и остаётся кольцом акцента", () => {
    // подмена правила на токен не ослабляет утверждение: сам токен обязан быть
    // видимым кольцом 2 px цветом акцента в тёмной и светлой темах
    for (const theme of ["dark", "light"]) {
      const block = theme === "dark"
        ? css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")))
        : css.slice(css.indexOf('html[data-theme="light"] {'), css.indexOf("}", css.indexOf('html[data-theme="light"] {')));
      expect(block).toMatch(/--focus-ring:\s*2px solid var\(--accent\)/);
    }
  });

  it("поля ввода показывают фокус тем же токеном кольца", () => {
    expect(css).toMatch(/input:focus-visible,\s*\n\s*select:focus-visible\s*\{[^}]*outline:\s*var\(--focus-ring\)/);
  });

  it("поля ввода показывают фокус рамкой и подсветкой, а не только цветом", () => {
    expect(css).toMatch(/input:focus,\s*select:focus\s*\{[^}]*border-color:\s*var\(--accent\)/);
    expect(css).toMatch(/input:focus,\s*select:focus\s*\{[^}]*box-shadow:\s*0 0 0 2px var\(--focus-glow\)/);
  });

  it("подсветка фокуса своя в каждой теме", () => {
    // свечение поля не может оставаться цветом тёмного акцента в светлой теме
    const dark = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
    const light = css.slice(css.indexOf('html[data-theme="light"] {'), css.indexOf("}", css.indexOf('html[data-theme="light"] {')));
    expect(dark).toMatch(/--focus-glow:\s*rgba\(/);
    expect(light).toMatch(/--focus-glow:\s*rgba\(/);
    expect(dark).not.toBe(light);
  });

  it("отключённые элементы не выглядят сломанными, а теряют активность", () => {
    expect(css).toMatch(/\.btn:disabled \{[^}]*opacity:/);
  });
});
