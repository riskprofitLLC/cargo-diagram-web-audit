// План сверху (2D): правила живут в theme.css, поэтому проверяем сам файл.
// Живой прогон оболочки показал дефект: SVG с viewBox и без явной высоты во
// флекс-колонке получает нулевую базовую величину и схлопывается в 0 px —
// чертёж есть в DOM (60+ групп), но на экране его не видно совсем.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");

/** Тело правила CSS по селектору (первое вхождение). */
function rule(selector: string): string {
  const at = css.indexOf(selector);
  expect(at, `правило ${selector} должно быть в theme.css`).toBeGreaterThan(-1);
  const from = css.indexOf("{", at);
  let depth = 0;
  for (let i = from; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(from + 1, i);
    }
  }
  throw new Error(`не найдено тело правила ${selector}`);
}

describe("План сверху: чертёж виден на экране", () => {
  it("контейнер плана — не флекс-колонка: иначе SVG без высоты сворачивается в 0 px", () => {
    // во флекс-колонке у SVG с viewBox нет базовой высоты — браузер отдаёт 0,
    // и план есть в DOM, но не рисуется. Блочный контейнер отдаёт высоту
    // по пропорции viewBox.
    const body = rule(".plan2d {");
    expect(body).toMatch(/display:\s*block/);
    expect(body).not.toMatch(/flex-direction:\s*column/);
  });

  it("панель плана не обрезает чертёж: высота панели и прокрутка заданы", () => {
    const body = rule(".plan2d {");
    expect(body).toMatch(/height:\s*100%/);
    // высокий вагон (цистерна) рисуется выше панели — без прокрутки его
    // ниж уходил бы под соседние панели и терялся
    expect(body).toMatch(/overflow:\s*auto/);
  });
});