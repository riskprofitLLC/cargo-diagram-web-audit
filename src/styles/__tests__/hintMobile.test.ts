// Подсказки на телефоне (390×844): пояснение раскрывается в потоке формы —
// не уезжает за правый край экрана и не закрывает поля, к которым написано.
// Замер в живом браузере ловил поповер «Масса, кг» до 509 px при вьюпорте 390.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Блок телефонной раскладки: там форма во всю ширину, поповер не влезал. */
function phoneBlock(): string {
  const start = css.indexOf("@media (max-width: 860px)");
  expect(start, "телефонная раскладка должна быть в theme.css").toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("\n}", start));
}

/** Правило .hint-pop внутри телефонного блока. */
function phoneHintPopRule(): string {
  const m = phoneBlock().match(/\.hint-pop \{[^}]*\}/);
  expect(m, "в телефонном блоке должно быть правило .hint-pop").not.toBeNull();
  return m![0];
}

describe("theme.css — подсказки на телефоне", () => {
  it("поповер в потоке: фиксированные смещения могли увести его за экран", () => {
    const rule = phoneHintPopRule();
    expect(rule).toMatch(/position:\s*static/);
    // ширину берёт из контейнера — иначе на узком экране текст обрезается
    expect(rule).toMatch(/width:\s*auto/);
    expect(rule).not.toMatch(/\bleft\s*:/);
    expect(rule).not.toMatch(/\btop\s*:/);
    expect(rule).not.toMatch(/max-width:\s*72vw/);
  });

  it("закрытое пояснение не занимает места в потоке", () => {
    // display:none в закрытом виде: раскрытие не должно рвать вёрстку заранее
    expect(phoneHintPopRule()).toMatch(/display:\s*none/);
  });

  it("раскрытое пояснение забирает строку сетки полей целиком", () => {
    // в колонке minmax(64px,1fr) текст сжался бы в нечитаемую полоску (замер 77 px
    // при вьюпорте 390): поле с раскрытым пояснением занимает всю ширину строки
    const block = phoneBlock();
    // селектор может быть не последним в списке через запятую — до скобки правила любые символы
    expect(block).toMatch(/\.item-card \.num-grid \.subfield:has\(\.hint-wrap\.open\)[^{]*\{[^}]*grid-column:\s*1 \/ -1/);
    expect(block).toMatch(/\.item-card \.num-grid \.subfield:has\(\.hint-btn:focus\)[^{]*\{[^}]*grid-column:\s*1 \/ -1/);
    // пояснение в блоке meta — своей строкой во всю ширину
    expect(block).toMatch(/\.item-card \.meta \.hint-wrap \{[^}]*flex-basis:\s*100%/);
  });

  it("открытие по клику и фокусу показывает пояснение", () => {
    const block = phoneBlock();
    for (const sel of [".hint-wrap.open .hint-pop", ".hint-wrap:hover .hint-pop", ".hint-wrap:focus-within .hint-pop"]) {
      // экранируем все точки и двоеточия селектора; в правиле он может быть
      // не последним в списке через запятую — до открывающей скобки любые символы
      const escaped = sel.replace(/[.:]/g, (c) => `\\${c}`);
      const re = new RegExp(escaped + "[^{]*\\{[^}]*display:\\s*block");
      expect(re.test(block), `${sel} должен показывать пояснение`).toBe(true);
    }
  });

  it("на широком экране поповер остаётся всплывающим", () => {
    // десктопное поведение не регрессирует: базовое правило — абсолютный поповер
    const start = css.indexOf(".hint-pop {");
    const base = css.slice(start, css.indexOf("}", start));
    expect(base).toMatch(/position:\s*absolute/);
    expect(base).toMatch(/max-width:\s*72vw/);
  });
});