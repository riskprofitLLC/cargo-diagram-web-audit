// Производительность панели на большом плане: много мест и много строк ведомости.
// Бюджет щедрый (jsdom медленнее боевого DOM), но регрессия на порядок видна.
import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SequenceTable } from "../components/SequenceTable";
import { FasteningPanel } from "../components/FasteningPanel";
import { Plan2D } from "../components/Plan2D";
import { StatusBar } from "../components/StatusBar";
import type { ManifestResponse, Plan, WagonInfo } from "../api/types";

const WAGON: WagonInfo = {
  wagon_id: "11-217",
  type: "covered",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68,
};

const PLACES = 300;
const MANIFEST_ROWS = 120;
/** Малый план для проверки роста стоимости: вдесятеро меньше мест и строк. */
const SMALL_PLACES = 30;
const SMALL_ROWS = 12;
/**
 * Абсолютный потолок полной отрисовки большого плана. Свободная машина — ~350 мс;
 * шесть параллельных агентов замедляли jsdom примерно до ~8700 мс (×25).
 */
const RENDER_BUDGET_MS = 20000;
/**
 * Допуск на рост стоимости отрисовки при увеличении плана вдесятеро.
 * Линейная работа даёт отношение около единицы; квадратичная — около десяти,
 * поэтому допуск с запасом ловит именно смену порядка сложности.
 */
const SCALE_FACTOR = 4;

/** План на places мест: места раскладываются по ярусам, как в реальном расчёте. */
function bigPlan(places: number = PLACES): Plan {
  const placed = Array.from({ length: places }, (_, i) => ({
    type_id: i % 2 ? "box-600x400x400" : "box-1200x800x600",
    index: i + 1,
    x: (i % 23) * 600,
    y: (Math.floor(i / 23) % 6) * 400,
    z: Math.floor(i / 138) * 600,
    orientation: i % 2 ? "yxz" : "xyz",
    length: i % 2 ? 600 : 1200,
    width: i % 2 ? 400 : 800,
    height: i % 2 ? 400 : 600,
    mass: i % 2 ? 20 : 80,
  }));
  return {
    plan_id: "big",
    wagon_id: WAGON.wagon_id,
    placed,
    unplaced: [{ type_id: "box-1200x800x600", quantity: 3, reason: "does_not_fit" }],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
    result_status: "PARTIALLY_PLACED",
    solver_status: "FEASIBLE",
    plan_source: "L1+L2",
    gate1_status: "PASSED",
    gate2_status: "PASSED",
    failure_reason: [{ code: "НЕ_ВМЕЩАЕТСЯ", objects: ["box-1200x800x600"] }],
    warnings: [{ code: "СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ", objects: [WAGON.wagon_id], value: 3 }],
    versions: {},
  };
}

/** Ведомость в форме сервера на rows строк: сгруппированы по местам. */
function bigManifest(rows: number = MANIFEST_ROWS): ManifestResponse {
  const means = Array.from({ length: rows }, (_, i) => ({
    средство: i % 3 ? "распорная рама" : "обвязка проволокой",
    сечение_мм: i % 3 ? "50x50" : "6x6",
    длина_мм: i % 3 ? null : 1200,
    количество: (i % 9) + 1,
    усилие_тс: i % 3 ? 1.78 : null,
    гвозди: i % 3 ? "" : "4.0x100",
    проволока_мм: i % 3 ? null : 5,
    // по несколько мест в строке — как в реальной ведомости
    места: Array.from({ length: 8 }, (_, k) => String(i * 8 + k + 1)).join(","),
    нормпункт: "ЦМ-943 гл.11 п.5.2",
  }));
  return {
    plan_id: "big",
    wagon_id: WAGON.wagon_id,
    result_status: "PARTIALLY_PLACED",
    gate1: "PASSED",
    gate2: "PASSED",
    norms: "PASSED",
    hardware_mass_kg: 184.5,
    means,
    sequence: [1],
  };
}

/** Один прогон рендера панелей большого плана; возвращает длительность в мс. */
/** Смена подсветки — самая частая интеракция панели: наведение на место в плане
 *  сверху и в последовательности. Список мест от подсветки зависеть не должен —
 *  иначе наведение на план из сотен мест пересобирает все места. */
function highlightSwitchMs(plan: Plan): number {
  const seq = render(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
  const plan2d = render(<Plan2D wagon={WAGON} plan={plan} highlightIndex={null} onHover={() => {}} />);
  const t0 = performance.now();
  for (let i = 0; i < 30; i++) {
    const idx = (i % PLACES) + 1;
    seq.rerender(<SequenceTable plan={plan} highlight={idx} onHover={() => {}} />);
    plan2d.rerender(<Plan2D wagon={WAGON} plan={plan} highlightIndex={idx} onHover={() => {}} />);
  }
  return (performance.now() - t0) / 30;
}

/** Одна полная отрисовка панелей большого плана с нуля (эталон стоимости). */
function renderPanels(plan: Plan, manifest: ManifestResponse): number {
  const t0 = performance.now();
  const seq = render(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
  const fast = render(<FasteningPanel plan={plan} manifest={manifest} />);
  const plan2d = render(<Plan2D wagon={WAGON} plan={plan} highlightIndex={null} onHover={() => {}} />);
  render(<StatusBar plan={plan} />);
  // подсветка места — самая частая интеракция
  fireEvent.mouseEnter(screen.getAllByRole("row")[150]);
  fireEvent.mouseLeave(screen.getAllByRole("row")[150]);
  // всё действительно отрисовалось
  expect(seq.container.querySelectorAll("tbody tr")).toHaveLength(PLACES);
  expect(fast.container.querySelectorAll(".manifest-table tbody tr")).toHaveLength(MANIFEST_ROWS);
  expect(fast.container.querySelectorAll(".fastening-group h4").length).toBeGreaterThan(1);
  expect(plan2d.container.querySelectorAll("svg rect").length).toBeGreaterThan(PLACES);
  return performance.now() - t0;
}

function renderBig(plan: Plan, manifest: ManifestResponse): number {
  return renderPanels(plan, manifest);
}

/** Замер полной отрисовки панелей плана любого размера с нуля.
 *  Между замерами размонтируем предыдущее дерево: иначе в document.body копятся
 *  контейнеры прошлых прогонов и время меряется не на той разметке. */
function measureRender(plan: Plan, manifest: ManifestResponse): number {
  cleanup();
  const t0 = performance.now();
  const seq = render(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
  const fast = render(<FasteningPanel plan={plan} manifest={manifest} />);
  const plan2d = render(<Plan2D wagon={WAGON} plan={plan} highlightIndex={null} onHover={() => {}} />);
  render(<StatusBar plan={plan} />);
  // работа действительно выполнена: столько строк и мест, сколько в плане
  expect(seq.container.querySelectorAll("tbody tr")).toHaveLength(plan.placed.length);
  expect(fast.container.querySelectorAll(".manifest-table tbody tr")).toHaveLength(manifest.means.length);
  expect(plan2d.container.querySelectorAll("svg rect").length).toBeGreaterThan(plan.placed.length);
  return performance.now() - t0;
}

/** Медиана отсортированных значений — устойчива к выбросам загруженной машины. */
function medianOf(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

describe("производительность на большом плане", () => {
  it(`рендер ${PLACES} мест и ${MANIFEST_ROWS} строк ведомости укладывается в бюджет`, () => {
    const plan = bigPlan();
    const manifest = bigManifest();
    // семь прогонов: первый «холодный», берём медиану — машина под нагрузкой
    // параллельных агентов, одиночные выбросы не должны ронять тест
    const runs = Array.from({ length: 7 }, () => renderBig(plan, manifest));
    const median = medianOf(runs);
    console.log(`BIG_PLAN_RENDER_MS ${runs.map((r) => r.toFixed(0)).join(",")} -> median ${median.toFixed(0)}`);
    // Абсолютный бюджет с запасом. Замеры этого же теста на свободной машине:
    // медиана ~350 мс; под шестью параллельными агентами jsdom замедляется примерно
    // вдесятеро-вдвое десятков раз (конкуренция за процессор) — медиана доходила до
    // ~8700 мс. Потолок переживает такой замер и всё же остаётся на порядок ниже
    // стоимости полной отрисовки при регрессии (квадратичная работа по местам даёт
    // десятки секунд), а грубую регрессию ловит ещё и проверка роста стоимости ниже —
    // она от загрузки машины не зависит вовсе.
    expect(median).toBeLessThan(RENDER_BUDGET_MS);
  });

  it("стоимость полной отрисовки растёт линейно с числом мест, а не квадратично", () => {
    // Оба замера идут в одном процессе и вплотную: загрузка машины замедляет их
    // одинаково, поэтому их отношение от неё не зависит — в отличие от миллисекунд.
    const smallRuns = Array.from({ length: 3 }, () => measureRender(bigPlan(SMALL_PLACES), bigManifest(SMALL_ROWS)));
    const smallMs = medianOf(smallRuns);
    const bigRuns = Array.from({ length: 7 }, () => measureRender(bigPlan(), bigManifest()));
    const bigMs = medianOf(bigRuns);
    // во сколько раз подорожала отрисовка одного места — при линейной работе около единицы
    const perPlace = bigMs / (smallMs * (PLACES / SMALL_PLACES));
    console.log(
      `RENDER_SCALE_MS small ${smallMs.toFixed(0)} big ${bigMs.toFixed(0)} -> на место ×${perPlace.toFixed(2)}`,
    );
    expect(perPlace).toBeLessThan(SCALE_FACTOR);
  });
});
describe("производительность смены подсветки на большом плане", () => {
  it(`смена подсветки места среди ${PLACES} мест укладывается в бюджет`, () => {
    const plan = bigPlan();
    // семь прогонов: первый «холодный», берём медиану — машина под нагрузкой
    // параллельных агентов, одиночные выбросы не должны ронять тест
    const runs = Array.from({ length: 7 }, () => highlightSwitchMs(plan));
    const median = medianOf(runs);
    console.log(`HIGHLIGHT_SWITCH_MS ${runs.map((r) => r.toFixed(1)).join(",")} -> median ${median.toFixed(1)}`);
    // Абсолютный бюджет с запасом: на свободной машине медиана ~20 мс, под
    // шестью агентами jsdom замедляется в разы (конкуренция за процессор), но
    // не на два порядка. Бюджет всё же на порядок ниже полной отрисовки панелей
    // (~250–500 мс): грубая регрессия (например пересчёт всего плана на каждое
    // наведение) уводит время к полному рендеру и тест это ловит.
    expect(median).toBeLessThan(400);
  });

  it("смена подсветки перерисовывает одну строку и ни одного места заново", async () => {
    const reasonsMod = await import("../components/reasons");
    const geomMod = await import("../scene/geometry");
    let rowBodies = 0;
    let placeBodies = 0;
    // «маяки» тел строки и места: orientationText зовётся в теле каждой строки
    // последовательности, isContainer — в теле каждого места плана сверху
    const origOrientation = reasonsMod.orientationText;
    vi.spyOn(reasonsMod, "orientationText").mockImplementation((code) => {
      rowBodies += 1;
      return origOrientation(code);
    });
    const origContainer = geomMod.isContainer;
    vi.spyOn(geomMod, "isContainer").mockImplementation((item) => {
      placeBodies += 1;
      return origContainer(item);
    });

    const plan = bigPlan();
    // обработчик стабилен между renders — как setHighlight в App
    const noHover = () => {};
    try {
      const seq = render(<SequenceTable plan={plan} highlight={null} onHover={noHover} />);
      const plan2d = render(<Plan2D wagon={WAGON} plan={plan} highlightIndex={null} onHover={noHover} />);
      // монтаж: тело каждой строки и каждого места действительно выполнялось
      expect(rowBodies).toBe(PLACES);
      expect(placeBodies).toBe(PLACES);

      rowBodies = 0;
      placeBodies = 0;
      // одна смена подсветки — самое частое действие панели
      seq.rerender(<SequenceTable plan={plan} highlight={42} onHover={noHover} />);
      plan2d.rerender(<Plan2D wagon={WAGON} plan={plan} highlightIndex={42} onHover={noHover} />);

      // перерисовалась только подсвеченная строка, а места плана не пересобираются:
      // иначе наведение на план из сотен мест перебирало бы все места заново.
      // Счётчик детерминирован (в отличие от миллисекунд) и не зависит от загрузки
      // машины: без memo у строк регрессия даёт здесь 300 вместо 1.
      expect(rowBodies).toBe(1);
      expect(placeBodies).toBe(0);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

/** Мемоизация панелей: перерисовка страницы, не связанная с планом или
 *  подсветкой (счётчик кэша, здоровье API, тема), не должна перебирать места
 *  и строки заново.
 *
 *  Считать коммиты поддерева через React.Profiler нельзя: его onRender
 *  срабатывает и тогда, когда memo-панель отрисовку пропускает (проверено на
 *  React 18.3). Поэтому считаем сами выполнения тел панелей — через функции,
 *  которые каждая панель вызывает на каждом render: useThemeColors у Plan2D и
 *  resultStatusText у SequenceTable. Заодно проверяем, что тяжёлые сводки по
 *  местам (центр тяжести, верх груза, сортировка) считаются один раз на план,
 *  а не на каждую отрисовку. */
describe("мемоизация панелей большого плана", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Plan2D и SequenceTable не перерисовываются при постороннем изменении состояния", async () => {
    const themeMod = await import("../hooks/useThemeColors");
    const statusMod = await import("../components/status");
    const planMathMod = await import("../components/planMath");

    let planRenders = 0;
    let seqRenders = 0;
    let centerCalls = 0;
    let topCalls = 0;
    let sortCalls = 0;

    // каждая панель зовёт свой «маяк» один раз за отрисовку — счётчик точен
    const origTheme = themeMod.useThemeColors;
    vi.spyOn(themeMod, "useThemeColors").mockImplementation(() => {
      planRenders += 1;
      return origTheme();
    });
    const origStatusText = statusMod.resultStatusText;
    vi.spyOn(statusMod, "resultStatusText").mockImplementation((s) => {
      seqRenders += 1;
      return origStatusText(s);
    });
    const origCenter = planMathMod.cargoCenter;
    vi.spyOn(planMathMod, "cargoCenter").mockImplementation((placed, l, w) => {
      centerCalls += 1;
      return origCenter(placed, l, w);
    });
    const origTop = planMathMod.cargoTop;
    vi.spyOn(planMathMod, "cargoTop").mockImplementation((placed) => {
      topCalls += 1;
      return origTop(placed);
    });
    const origSort = planMathMod.sortedByIndex;
    vi.spyOn(planMathMod, "sortedByIndex").mockImplementation((placed) => {
      sortCalls += 1;
      return origSort(placed);
    });

    // свойства панелей стабильны между renders — как в App (setHighlight, план)
    const noHover = () => {};
    function Harness({ plan }: { plan: Plan }) {
      const [, setTick] = useState(0);
      return (
        <div>
          <button onClick={() => setTick((t) => t + 1)}>постороннее обновление</button>
          <Plan2D wagon={WAGON} plan={plan} highlightIndex={null} onHover={noHover} />
          <SequenceTable plan={plan} highlight={null} onHover={noHover} />
        </div>
      );
    }
    const user = userEvent.setup();
    const { rerender } = render(<Harness plan={bigPlan()} />);
    // монтаж: панели отрисованы по разу, сводки посчитаны по разу на план
    expect(planRenders).toBe(1);
    expect(seqRenders).toBe(1);
    expect(centerCalls).toBe(1);
    expect(topCalls).toBe(1);
    expect(sortCalls).toBe(1);

    await user.click(screen.getByRole("button", { name: "постороннее обновление" }));
    await user.click(screen.getByRole("button", { name: "постороннее обновление" }));
    // свойства панелей не изменились — ни тела панелей, ни сводки не пересчитываются
    expect(planRenders).toBe(1);
    expect(seqRenders).toBe(1);
    expect(centerCalls).toBe(1);
    expect(topCalls).toBe(1);
    expect(sortCalls).toBe(1);

    // контроль чувствительности: новый план действительно перерисовывает панели
    // и пересчитывает сводки — иначе тест прошёл бы и без мемоизации
    rerender(<Harness plan={bigPlan()} />);
    expect(planRenders).toBe(2);
    expect(seqRenders).toBe(2);
    expect(centerCalls).toBe(2);
    expect(topCalls).toBe(2);
    expect(sortCalls).toBe(2);
  });
});
