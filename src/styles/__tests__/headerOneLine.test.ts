// Требование владельца: кнопки разделов в шапке — строго одна строка на любой
// ширине. Правила живут в theme.css, разметка подписей ролей — в Header.tsx,
// поэтому проверяем и файл стилей, и исходник компонента.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");
const header = readFileSync(resolve(process.cwd(), "src/components/Header.tsx"), "utf8");

describe("theme.css — разделы шапки одной строкой", () => {
  it("шапка — сетка из двух рядов: название сверху, полоса разделов отдельной строкой", () => {
    // один флекс-ряд не вмещает семь кнопок с подписями ролей ни на 1440, ни на
    // 820 px: полоса разделов получает всю ширину своей строкой
    expect(css).toMatch(/\.app-header\s*\{[^}]*display:\s*grid/);
    expect(css).toMatch(/grid-template-areas:[\s\S]*?"logo head side"[\s\S]*?"tabs tabs tabs"/);
    expect(css).toMatch(/\.app-header \.tabs\s*\{\s*grid-area:\s*tabs/);
  });

  it("полоса разделов не переносится и прокручивается внутри себя", () => {
    // перенос давал несколько рядов кнопок; всё, что не влезло (телефон),
    // уходит в горизонтальную прокрутку самой полосы
    expect(css).toMatch(/\.tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(css).toMatch(/\.tabs\s*\{[^}]*overflow-x:\s*auto/);
    expect(css).toMatch(/\.tabs\s*\{[^}]*min-width:\s*0/);
    // кнопки и группы полосы не сжимаются: подписи остаются читаемыми
    expect(css).toMatch(/\.tabs \.btn\s*\{\s*flex:\s*none/);
    expect(css).toMatch(/\.app-header \.nav-group\s*\{[^}]*flex:\s*none/);
  });

  it("служебная пара шапки не сжимается и не ломает одну строку", () => {
    expect(css).toMatch(/\.head-side\s*\{[^}]*flex:\s*none/);
  });

  it("подпись роли видна всегда: полная широко, короткая на узких ширинах", () => {
    // группировка разделов не пропадает с экрана ни на одной ширине
    expect(css).toMatch(/\.group-label-short\s*\{\s*display:\s*none/);
    const wide = /@media \(max-width: 1200px\) \{([^@]*)\}/.exec(css);
    expect(wide).not.toBeNull();
    expect(wide![1]).toMatch(/\.app-header \.group-label-short\s*\{\s*display:\s*inline/);
  });
});

describe("Header.tsx — подписи ролей", () => {
  it("у группы есть и полная подпись, и короткая для узких ширин", () => {
    expect(header).toContain('className="group-label">{groupLabel}');
    expect(header).toContain('className="group-label group-label-short"');
  });

  it("роль каждой группы названа словом в aria-label", () => {
    // подпись на экране может быть короткой, но роль группы названа целиком
    expect(header).toContain('role="group" aria-label={groupLabel}');
    for (const role of ["Работа оператора", "Инструменты эксперта", "Инструменты владельца"]) {
      expect(header).toContain(`"${role}"`);
    }
  });
});