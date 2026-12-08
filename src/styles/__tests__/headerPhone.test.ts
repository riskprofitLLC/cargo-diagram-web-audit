// Телефонная шапка: правила живут в theme.css, поэтому проверяем сам файл.
// Требование этапа 5 — на 390 px шапка не выше ~96 px и страница не уезжает
// по горизонтали. Оба условия держится раскладкой, а не удалением разделов.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Содержимое ВСЕХ медиа-блоков с данным условием: правило одного размера может
 *  жить в нескольких блоках с одним условием. */
function media(queryPart: string): string {
  const marker = `@media (${queryPart})`;
  let out = "";
  let from = css.indexOf(marker);
  expect(from, `блок ${marker} должен быть в theme.css`).toBeGreaterThan(-1);
  while (from !== -1) {
    let depth =  0;
    for (let i = css.indexOf("{", from); i < css.length; i +=  1) {
      if (css[i] === "{") depth +=  1;
      else if (css[i] === "}") {
        depth -=  1;
        if (depth ===  0) {
          out += css.slice(from, i +  1);
          break;
        }
      }
    }
    from = css.indexOf(marker, from + marker.length);
  }
  return out;
}

describe("theme.css — шапка на телефоне (до 480px)", () => {
  it("шапка — сетка из двух рядов: название со связью и полоса разделов", () => {
    // флекс-ряд по порядку DOM стаскивал служебную пару третьей строкой:
    // замер дал 232 px высоты при допустимых ~96 px. Сетка держит оба ряда на
    // любой ширине, поэтому телефон только уточняет её столбцы
    expect(css).toMatch(/\.app-header\s*\{[^}]*display:\s*grid/);
    expect(css).toMatch(/grid-template-areas:[\s\S]*?"logo head side"[\s\S]*?"tabs tabs tabs"/);
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/grid-template-columns:\s*auto minmax\(96px, 1fr\) auto/);
    // название режется многоточием, а не переносится: вторая строка съедает высоту
    expect(phone).toMatch(/\.app-header \.title\s*\{[^}]*text-overflow:\s*ellipsis/);
  });

  it("полоса разделов прокручивается внутри себя и не растягивает страницу", () => {
    // семь кнопок во всю ширину 390 px не укладываются: без переноса полоса
    // расширяла документ на 15 px, с переносом давала три ряда и рост шапки
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/\.tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(phone).toMatch(/\.tabs\s*\{[^}]*overflow-x:\s*auto/);
    // кнопки полосы не сжимаются: подписи остаются читаемыми при прокрутке
    expect(phone).toMatch(/\.tabs \.btn\s*\{[^}]*flex:\s*none/);
  });

  it("подпись роли спрятана ради ширины, но роль осталась у группы", () => {
    // aria-label группы живёт в разметке Header.tsx — здесь проверяем только то,
    // что видимая подпись не занимает ширину полосы
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/\.app-header \.group-label\s*\{\s*display:\s*none/);
  });

  it("режим темы на телефоне — значком: подпись словами осталась в aria-label", () => {
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/\.app-header \.theme-mode\s*\{\s*display:\s*none/);
  });

  it("на планшете подпись роли короткая, а не спрятана совсем", () => {
    // полная подпись роли с семью разделами в одну строку уже не влезает:
    // остаётся короткая, роль целиком названа в aria-label группы
    const wide = media("max-width: 1200px");
    expect(wide).toMatch(/\.app-header \.group-label\s*\{\s*display:\s*none/);
    expect(wide).toMatch(/\.app-header \.group-label-short\s*\{\s*display:\s*inline/);
  });

  it("режим темы на планшете — значком: подпись словами осталась в aria-label", () => {
    const tablet = media("max-width: 860px");
    expect(tablet).toMatch(/\.app-header \.theme-mode\s*\{\s*display:\s*none/);
  });
});