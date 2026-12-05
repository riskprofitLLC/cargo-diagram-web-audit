// Вид для печати и цели касания: правила живут в styles (theme.css + print.css),
// поэтому проверяем и разметку заголовка листа, и сами правила стилей.
// Поведение в браузере (эмуляция media print) проверяет browser-smoke.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { readFileSync } from "fs";
import { join } from "path";
import { PrintHead } from "../PrintHead";

const STYLES = join(__dirname, "..", "..", "styles");
const theme = readFileSync(join(STYLES, "theme.css"), "utf-8");
const print = readFileSync(join(STYLES, "print.css"), "utf-8");

/** Значение числового свойства правила CSS (px). */
function cssPx(source: string, selector: string, prop: string): number | null {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}");
  const m = re.exec(source);
  if (!m) return null;
  const p = new RegExp(prop + "\\s*:\\s*(\\d+)px").exec(m[1]);
  return p ? Number(p[1]) : null;
}

describe("PrintHead — заголовок листа для печати", () => {
  it("называет модель, номер плана и число мест", () => {
    render(<PrintHead wagonName="Крытый вагон 11-217" wagonId="11-217" planId="plan-1" placedCount={42} />);
    const head = document.querySelector(".print-head");
    expect(head).toHaveTextContent("Крытый вагон 11-217");
    expect(head).toHaveTextContent("план plan-1");
    expect(head).toHaveTextContent("размещено мест: 42");
  });

  it("без названия модели называет её номер", () => {
    render(<PrintHead wagonName={null} wagonId="12-132" planId="plan-2" placedCount={0} />);
    expect(screen.getByText(/Вагон модели 12-132/)).toBeInTheDocument();
  });
});

describe("Стили: вид для печати", () => {
  it("на экране заголовок листа скрыт", () => {
    expect(cssPx(theme, ".print-head", "display")).toBeNull();
    expect(/\.print-head\s*\{\s*display:\s*none/.test(theme)).toBe(true);
  });

  it("страница печати не обрезается по высоте экрана", () => {
    expect(/\.app\s*\{\s*height:\s*auto/.test(print)).toBe(true);
    expect(/\.views[\s\S]*?overflow:\s*visible/.test(print)).toBe(true);
    expect(/\.panel \.body[\s\S]*?overflow:\s*visible/.test(print)).toBe(true);
  });

  it("служебные элементы на бумагу не попадают", () => {
    for (const sel of [".app-header", "aside.sidebar", ".plan2d-toolbar", ".view-card.scene", ".statusbar .btn", ".panel.compare"]) {
      const re = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\\s\\S]{0,200}?display:\\s*none");
      expect(re.test(print), `${sel} должен быть скрыт в печати`).toBe(true);
    }
  });

  it("бумага светлая: фон и текст заданы явно", () => {
    expect(/body\s*\{\s*background:\s*#fff/.test(print)).toBe(true);
    expect(/body\s*\{[^}]*color:\s*#17222e/.test(print)).toBe(true);
  });

  it("таблицы плана и ведомости читаемы: строки не рвём, шапка повторяется", () => {
    // все таблицы оболочки: план, ведомость, справочники каталога и сравнение
    for (const t of ["data", "catalog-table", "manifest-table", "recommend-table"]) {
      // селектор живёт в общем списке правила — ищем правило по своему селектору
      const rows = new RegExp(`((?:table\\.${t} tr[^{}]*?))\\{([^}]*)\\}`).exec(print);
      expect(rows, `строки table.${t}`).not.toBeNull();
      expect(rows![2]).toMatch(/break-inside:\s*avoid/);
      const head = new RegExp(`((?:table\\.${t} thead[^{}]*?))\\{([^}]*)\\}`).exec(print);
      expect(head, `шапка table.${t}`).not.toBeNull();
      expect(head![2]).toMatch(/display:\s*table-header-group/);
      // липкая шапка колонок в печати снимается — иначе она налезает на строки
      const th = new RegExp(`((?:table\\.${t} th[^{}]*?))\\{([^}]*)\\}`).exec(print);
      expect(th, `липкая шапка table.${t}`).not.toBeNull();
      expect(th![2]).toMatch(/position:\s*static/);
    }
  });
});

describe("Стили: цели касания не меньше комфортных", () => {
  it("кнопка-пояснение — квадрат не меньше 24 px", () => {
    expect(cssPx(theme, ".hint-btn", "width")).toBeGreaterThanOrEqual(24);
    expect(cssPx(theme, ".hint-btn", "height")).toBeGreaterThanOrEqual(24);
  });

  it("удаление и копирование места — высота не меньше 26 px", () => {
    expect(cssPx(theme, ".item-card .del", "min-height")).toBeGreaterThanOrEqual(26);
    expect(cssPx(theme, ".item-card .copy", "min-height")).toBeGreaterThanOrEqual(26);
  });

  it("подпись чекбокса — цель касания не меньше 26 px", () => {
    expect(cssPx(theme, ".item-card .meta label", "min-height")).toBeGreaterThanOrEqual(26);
    expect(cssPx(theme, 'label.field:has(> input[type="checkbox"])', "min-height")).toBeGreaterThanOrEqual(26);
  });

  it("заголовок группы каталога — высота не меньше 32 px", () => {
    expect(cssPx(theme, ".catalog-group-head", "min-height")).toBeGreaterThanOrEqual(32);
});
});