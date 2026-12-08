// Узкий экран (телефон): правила живут в theme.css, поэтому проверяем сам файл —
// широкие таблицы не сжимаются до нечитаемых полос, а текст не уезжает.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Содержимое ВСЕХ блоков @media с данным условием: правило одного размера
 *  может жить в нескольких блоках с одним условием. */
function media(queryPart: string): string {
  const marker = `@media (${queryPart})`;
  let out = "";
  let from = css.indexOf(marker);
  expect(from, `блок ${marker} должен быть в theme.css`).toBeGreaterThan(-1);
  while (from !== -1) {
    let depth = 0;
    for (let i = css.indexOf("{", from); i < css.length; i += 1) {
      if (css[i] === "{") depth += 1;
      else if (css[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          out += css.slice(from, i + 1);
          break;
        }
      }
    }
    from = css.indexOf(marker, from + marker.length);
  }
  return out;
}

describe("theme.css — телефон: страница не уезжает по горизонтали", () => {
  it("форма и панели перестраиваются в колонку уже на планшете", () => {
    const tablet = media("max-width: 860px");
    expect(tablet).toMatch(/\.app-main\s*\{[^}]*flex-direction:\s*column/);
    expect(tablet).toMatch(/\.sidebar\s*\{[^}]*width:\s*100%/);
    // второстепенные колонки каталога убраны — ключевые остаются
    expect(tablet).toMatch(/table\.catalog-table \.col-secondary[\s\S]*?display:\s*none/);
  });

  it("вкладки шапке одной строкой на любом экране и не растягивают страницу", () => {
    // семь разделов не переносятся ни на одной ширине: перенос давал несколько
    // рядов в шапке. Всё лишнее уходит в прокрутку самой полосы разделов,
    // поэтому страница по горизонтали не едет
    expect(css).toMatch(/\.tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/\.tabs\s*\{[^}]*overflow-x:\s*auto/);
  });

  it("на телефоне таблицы плотнее, а длинные слова переносятся внутри ячеек", () => {
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/table\.manifest-table td,[\s\S]*?overflow-wrap:\s*anywhere/);
    // чип истории переносится на вторую строку, а не растягивает колонку
    expect(phone).toMatch(/\.history \.chip\s*\{[^}]*white-space:\s*normal/);
  });

  it("заголовки колонок на телефоне не рвутся по буквам", () => {
    // живой прогон на 390x844: в узкой колонке «номер плана» рассыпался на
    // столбик из букв и перестал читаться. Заголовки переносим по пробелам,
    // перенос внутри слова остаётся только у ячеек с длинными значениями
    const phone = media("max-width: 480px");
    for (const sel of ["table.data", "table.catalog-table", "table.manifest-table", "table.recommend-table"]) {
      const th = new RegExp(`${sel.replace(/\./g, "\\.")} th[^}]*\}`);
      const m = th.exec(phone);
      expect(m, `правило для ${sel} th должно быть в блоке телефона`).not.toBeNull();
      expect(m![0]).not.toMatch(/overflow-wrap:\s*anywhere/);
    }
  });

  it("чип переносит слово целиком, а не по буквам", () => {
    // «размещено полностью» в узкой колонке истории превращался в столбик из
    // букв: anywhere рвёт и короткие слова. break-word рвёт только то слово,
    // которое само не влезает в строку
    const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");
    const chip = /\.chip\s*\{([^}]*)\}/.exec(css);
    expect(chip).not.toBeNull();
    expect(chip![1]).toMatch(/overflow-wrap:\s*break-word/);
  });

  it("колонки истории получают ширину по самому длинному слову заголовка", () => {
    const phone = media("max-width: 480px");
    for (const [col, min] of [[1, 64], [2, 104], [3, 88], [4, 68]]) {
      expect(phone).toMatch(
        new RegExp(`\.history table\.data th:nth-child\\(${col}\\)[^}]*min-width:\\s*${min}px`),
      );
    }
  });
});

describe("theme.css — телефон: широкие таблицы не разорваны по буквам", () => {
  it("ведомость и последовательность получают минимальную ширину колонок", () => {
    // без минимальной ширины заголовки типа «Средство крепления» на телефоне
    // рвались по буквам («Сре дс тво кре пле ния») и становились нечитаемыми
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/table\.manifest-table\s*\{[^}]*min-width:\s*880px/);
    expect(phone).toMatch(/\.panel\.seq table\.data\s*\{[^}]*min-width:\s*470px/);
  });

  it("колонки ведомости не уже самого длинного слова заголовка", () => {
    // браузер отдаёт ширину содержимому: «Количество,» получало 53 px при слове
    // 73 px и рвалось по буквам — минимальная ширина задана по заголовку
    const narrow = media("max-width: 860px");
    for (const [col, min] of [[1, 74], [2, 64], [3, 54], [4, 88], [5, 92], [6, 78], [7, 82], [8, 56]]) {
      expect(narrow).toMatch(
        new RegExp(`table\\.manifest-table th:nth-child\\(${col}\\)[^}]*min-width:\\s*${min}px`),
      );
    }
    // колонки последовательности: «Поперёк вагона, мм» и «Вдоль вагона, мм»
    expect(narrow).toMatch(/\.panel\.seq table\.data th:nth-child\(4\)[^}]*min-width:\s*64px/);
    expect(narrow).toMatch(/\.panel\.seq table\.data th:nth-child\(3\)[^}]*min-width:\s*58px/);
  });

  it("широкая таблица прокручивается внутри панели, а не расширяет документ", () => {
    // общее правило панели на узком экране не переживает перестройку лэйаута:
    // без явной прокрутки таблица расширяла весь документ и страница уезжала вбок
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/\.panel\.seq \.body,\s*\.panel\.fast \.body\s*\{[^}]*overflow-x:\s*auto/);
  });

  it("на планшете широкие таблицы тоже не сжимаются до полос", () => {
    // при 820 px заголовок «Усилие, тс» уже рвался по буквам без минимальной ширины
    const tablet = media("max-width: 860px");
    expect(tablet).toMatch(/table\.manifest-table\s*\{[^}]*min-width:\s*700px/);
    expect(tablet).toMatch(/\.panel\.seq table\.data\s*\{[^}]*min-width:\s*470px/);
    expect(tablet).toMatch(/\.panel\.seq \.body,\s*\.panel\.fast \.body\s*\{[^}]*overflow-x:\s*auto/);
  });
});


describe("theme.css — телефон: подписи плана не мельчают ниже читаемых", () => {
  it("план получает минимальную ширину: подписи SVG иначе вышли бы кеглем ~6 px", () => {
    // замер 390x844: viewBox кузова 14724 ед., контейнер плана ~356 px — масштаб
    // 0.024, и подпись fontSize=200 рендерилась высотой 6 px. Порог читаемости
    // смока — 10 px, значит масштаб должен быть не меньше 0.05 (200 ед. → 10 px),
    // то есть ширина SVG — не меньше 736 px. Берём 760 с запасом.
    const phone = media("max-width: 480px");
    expect(phone).toMatch(/\.plan2d svg\s*\{\s*min-width:\s*760px/);
    const vbW =  14724;
    const minW = 760;
    const scale = minW / vbW;
    for (const fontSize of [200,  220,  260]) {
      expect(fontSize * scale).toBeGreaterThanOrEqual(10);
    }
  });
});
