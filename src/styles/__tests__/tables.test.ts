// Согласованность таблиц оболочки: план, ведомость, справочники каталога и
// сравнение вагонов описываются одной базой. Раньше базой была только
// table.data, а catalog/manifest/recommend-table оставались таблицами браузера
// по умолчанию — без границ, отступов, моно-цифр и переносов длинных слов.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// комментарии вырезаем: они содержат слова селекторов и сбивают поиск правил
const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8").replace(/\/[\s\S]*?\*\//g, "");

/** Таблицы оболочки: показываются на страницах расчёта, каталога и истории. */
const TABLES = ["data", "catalog-table", "manifest-table", "recommend-table"];

/** Правило по первому селектору его списка: селекторы и тело правила. */
function rule(firstSelector: string): { sel: string; body: string } {
  const re = new RegExp("((?:table\\." + firstSelector + "[^{}]*?))\\{([^}]*)\\}");
  const m = re.exec(css);
  expect(m, `правило для table.${firstSelector} должно быть в theme.css`).not.toBeNull();
  return { sel: m![1], body: m![2] };
}

describe("theme.css — единая база таблиц оболочки", () => {
  it("все таблицы оболочки описаны одним базовым правилом", () => {
    const base = rule("data");
    for (const t of TABLES) expect(base.sel, `table.${t} в базовом правиле`).toContain(`table.${t}`);
    // база общая для всех: один шрифт с табличными цифрами и схлопыванием границ
    expect(base.body).toMatch(/width:\s*100%/);
    expect(base.body).toMatch(/border-collapse:\s*collapse/);
    expect(base.body).toMatch(/font-family:\s*var\(--mono\)/);
    expect(base.body).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });

  it("у каждой таблицы свои заголовки колонок: приглушённый текст, отступы, липкая шапка", () => {
    const th = rule("data th");
    // заголовки описаны отдельным правилом на все таблицы сразу
    for (const t of TABLES) expect(th.sel, `заголовки table.${t}`).toContain(`table.${t} th`);
    expect(th.body).toMatch(/color:\s*var\(--text-dim\)/);
    expect(th.body).toMatch(/padding:\s*6px 12px/);
    expect(th.body).toMatch(/border-bottom:\s*1px solid var\(--border\)/);
    // липкая шапка колонок — во всех таблицах оболочки, не только в плане
    expect(th.body).toMatch(/position:\s*sticky/);
  });

  it("ячейки всех таблиц: отступы, разделительная линия и перенос длинных слов", () => {
    const td = rule("data td");
    for (const t of TABLES) expect(td.sel, `ячейки table.${t}`).toContain(`table.${t} td`);
    expect(td.body).toMatch(/padding:\s*4px 12px/);
    expect(td.body).toMatch(/border-bottom:\s*1px solid var\(--border\)/);
    // длинные названия моделей и причин не расширяют страницу
    expect(td.body).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("полосатая подсветка и наведение одинаковы во всех таблицах", () => {
    for (const t of TABLES) {
      // зебра и наведение ищутся по своему селектору каждой таблицы
      const zebraRule = new RegExp("((?:table\\." + t + " tbody tr:nth-child\\(even\\) td[^{}]*?))\\{([^}]*)\\}").exec(css);
      expect(zebraRule, `зебра table.${t}`).not.toBeNull();
      expect(zebraRule![2]).toMatch(/background:\s*var\(--surface-2\)/);
      const hoverRule = new RegExp("((?:table\\." + t + " tr:hover td[^{}]*?))\\{([^}]*)\\}").exec(css);
      expect(hoverRule, `наведение table.${t}`).not.toBeNull();
      expect(hoverRule![2]).toMatch(/background:\s*var\(--surface-3\)/);
    }
  });

  it("на узком экране плотность задана всем таблицам оболочки", () => {
    // блоки до 860px и до 480px перечисляют один и тот же набор таблиц
    for (const query of ["@media (max-width: 860px)", "@media (max-width: 480px)"]) {
      const start = css.indexOf(query);
      expect(start, `блок ${query} должен быть в theme.css`).toBeGreaterThan(-1);
      let depth = 0;
      let end = css.length;
      for (let i = css.indexOf("{", start); i < css.length; i += 1) {
        if (css[i] === "{") depth += 1;
        else if (css[i] === "}" && --depth === 0) {
          end = i;
          break;
        }
      }
      const block = css.slice(start, end);
      for (const t of TABLES) {
        expect(block, `${query}: table.${t}`).toContain(`table.${t}`);
      }
    }
  });
});