// Высота блока видов (план сверху + объёмный вид в продольном разрезе): на
// невысоком окне блок сжимался в ноль вместе с канвой сцены, и разрез просто
// исчезал с экрана. Правила живут в theme.css, печать — в print.css.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const theme = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");
const print = readFileSync(resolve(process.cwd(), "src/styles/print.css"), "utf8");

/** Блок правила по селектору из общего списка через запятую. */
function block(css: string, selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("(?:^|[\\s{,;])" + esc + "\\s*(?:,[^{}]*)?\\{([^}]*)\\}");
  const m = re.exec(css);
  expect(m, `правило ${selector} должно быть в файле`).not.toBeNull();
  return m![1];
}

/** Значение токена темы из блока :root. */
function token(name: string): string {
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(theme);
  expect(m, `токен --${name} должен быть в theme.css`).not.toBeNull();
  return m![1].trim();
}

describe("theme.css — высота блока видов", () => {
  it("блок видов не сжимается ниже размера, при котором виден разрез", () => {
    const views = block(theme, ".views");
    const min = /min-height:\s*var\(--views-min-h\)/.exec(views);
    expect(min, "у .views должен быть нижний предел высоты").not.toBeNull();
    // предельная высота — размером, а не нулём: канвас сцены иначе сворачивается
    expect(parseFloat(token("views-min-h"))).toBeGreaterThanOrEqual(240);
  });

  it("рабочая область прокручивается, когда виды не помещаются в окно", () => {
    expect(block(theme, ".workspace")).toMatch(/overflow-y:\s*auto/);
  });

  it("канвас сцены получает высоту контейнера, а не размер по умолчанию", () => {
    // высота задаётся цепочкой .app (100vh) → .app-main → .workspace → .views → .view-card → .body
    for (const sel of [".app", ".app-main", ".workspace", ".views", ".view-card"]) {
      const body = block(theme, sel);
      expect(body, `${sel} должен быть flex-контейнером цепочки высоты`).toMatch(/display:\s*flex/);
    }
    // у тела вида минимум высоты нет — он тянется по flex, но и не обрезается содержимое
    expect(block(theme, ".view-card .body")).toMatch(/min-height:\s*0/);
  });
});

describe("theme.css — тело вида со сценой не рассыпает пояснение на соседей", () => {
  // пояснение управления сценой живёт в разметке сцены вслед за канвасом: без
  // колонки канвас забирал всю высоту тела, абзац вылезал за её пределы и ложился
  // поверх легенды и подписей под ней — текст переставал читаться
  it("тело вида со сценой — колонка с прокруткой, а не поток", () => {
    const body = block(theme, ".view-card.scene .body");
    expect(body).toMatch(/display:\s*flex/);
    expect(body).toMatch(/flex-direction:\s*column/);
    expect(body).toMatch(/overflow-y:\s*auto/);
  });

  it("канвас ужимается, но не ниже предела видимости разреза", () => {
    const first = block(theme, ".view-card.scene .body > :first-child");
    expect(first).toMatch(/flex:\s*1 1 auto/);
    expect(first).toMatch(/min-height:\s*var\(--scene-canvas-min-h\)/);
    // предел согласован со смоком: ниже этой высоты продольный разрез не виден
    expect(parseFloat(token("scene-canvas-min-h"))).toBeGreaterThanOrEqual(100);
  });

  it("пояснения вида идут плотной стопкой одним промежутком", () => {
    for (const sel of [".view-card.scene .legend", ".view-card.scene > p.muted", ".view-card.scene #wagon-scene-help"]) {
      expect(block(theme, sel), `${sel} должен задавать промежуток токеном`).toMatch(/margin-top:\s*var\(--scene-note-gap\)/);
    }
    expect(parseFloat(token("scene-note-gap"))).toBeGreaterThan(0);
  });
});

describe("print.css — высота видов на бумаге", () => {
  it("нижний предел высоты снят: на листе блоки раскрываются на всю страницу", () => {
    const views = block(print, ".views");
    expect(views).toMatch(/min-height:\s*0/);
    expect(views).toMatch(/height:\s*auto/);
  });
});