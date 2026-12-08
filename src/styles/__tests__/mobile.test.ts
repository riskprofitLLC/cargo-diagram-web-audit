// Мобильная ширина: правила живут в theme.css, поэтому проверяем сам файл.
// Цель — ни одна страница (расчёт, каталог, история) не уезжает по горизонтали
// на телефоне, а цели касания остаются комфортными.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Содержимое медиа-блока по условию. */
function media(query: string): string {
  const start = css.indexOf(query);
  expect(start, `медиа-блок ${query} должен быть в theme.css`).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error(`медиа-блок ${query} не закрыт`);
}

describe("theme.css — телефон (до 480px)", () => {
  it("есть отдельный блок правил для телефона", () => {
    expect(css).toContain("@media (max-width: 480px)");
  });

  it("страницы истории и каталога не тратят ширину на поля", () => {
    expect(media("@media (max-width: 480px)")).toMatch(/\.history,\s*\.catalog\s*\{\s*padding:\s*8px/);
  });

  it("таблицы узких страниц сжимаются: плотнее и с переносом длинных слов", () => {
    const phone = media("@media (max-width: 480px)");
    // без overflow-wrap длинные значения («доски ограждения», «ЦМ-943 гл. 11 п. …»
    // и перечисление мест без пробелов) расширяют таблицу сильнее любого столбца
    expect(phone).toMatch(/table\.data th,[\s\S]*?overflow-wrap:\s*anywhere/);
    expect(phone).toMatch(/table\.catalog-table th,[\s\S]*?overflow-wrap:\s*anywhere/);
    expect(phone).toMatch(/table\.manifest-table th,[\s\S]*?overflow-wrap:\s*anywhere/);
    // перечень мест груза в ведомости — сплошная строка без пробелов
    expect(phone).toMatch(/\.panel\.fast h4\s*\{\s*overflow-wrap:\s*anywhere/);
    // чип статуса истории переносится, а не растягивает колонку
    expect(phone).toMatch(/\.history \.chip\s*\{[^}]*white-space:\s*normal/);
  });

  it("телефонные правила не ломают размеры шрифта ниже читаемых", () => {
    const phone = media("@media (max-width: 480px)");
    const sizes = [...phone.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    for (const s of sizes) expect(s).toBeGreaterThanOrEqual(11);
  });
});

describe("theme.css — второстепенные колонки и цели касания", () => {
  it("второстепенные колонки скрыты во всех таблицах каталога, не только в главной", () => {
    // правило раньше не доставало до catalog-table: панель «Чем можно возить»
    // на узком экране выезжала за лист
    expect(css).toMatch(
      /\.catalog table\.data \.col-secondary,\s*table\.catalog-table \.col-secondary\s*\{\s*display:\s*none/,
    );
  });

  it("телефонные правила не уменьшают цели касания кнопок", () => {
    const phone = media("@media (max-width: 480px)");
    // min-height кнопок остаётся тем же: палец должен попадать
    expect(phone).not.toMatch(/min-height/);
    expect(css).toMatch(/\.btn \{[^}]*min-height:\s*34px/);
    expect(css).toMatch(/\.btn\.sm \{[^}]*min-height:\s*28px/);
  });
});

describe("theme.css — первый экран", () => {
  it("легенда ограничена по ширине и центрирована", () => {
    expect(block2(".first-screen")).toMatch(/max-width:\s*720px/);
    expect(block2(".first-screen")).toMatch(/margin:\s*0 auto/);
  });

  it("шаги пути — нумерованный список с отступами", () => {
    const steps = block2(".first-screen-steps");
    expect(steps).toMatch(/padding-left:\s*\d+px/);
    expect(steps).toMatch(/display:\s*flex/);
  });
});

/** Блок правила по селектору (первое вхождение). */
function block2(selector: string): string {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}");
  const m = re.exec(css);
  expect(m, `правило ${selector} должно быть в theme.css`).not.toBeNull();
  return m![1];
}
