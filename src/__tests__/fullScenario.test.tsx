// Сквозной тест основного сценария: выбор вагона → форма груза → расчёт → план → крепление → последовательность.
// Проверяем состояния: загрузка, успех, отказ, NEEDS_DATA.
// Используем renderToStaticMarkup для статического рендеринга (как в App.test.tsx, openWagon.test.tsx).
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RequestForm } from "../components/RequestForm";
import { StatusBar } from "../components/StatusBar";
import { SequenceTable } from "../components/SequenceTable";
import { FasteningPanel } from "../components/FasteningPanel";
import { Plan2D } from "../components/Plan2D";
import type { Plan, CalcRequest, WagonInfo, NormsStatus, ComplianceStatus } from "../api/types";
import { WAGONS } from "../api/client";
import type { ManifestResponse } from "../api/types";

// Моки для статических данных и хуков
vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ["system", "light", vi.fn()],
}));

vi.mock("@/hooks/useApiHealth", () => ({
  useApiHealth: () => "online",
}));

vi.mock("@/hooks/useCalc", () => ({
  useCalc: () => ({
    state: "idle",
    plan: null,
    error: null,
    elapsedS: 0,
    progress: null,
    run: vi.fn(),
    cancel: vi.fn(),
    clear: vi.fn(),
    clearError: vi.fn(),
  }),
}));

vi.mock("@/hooks/useCalcMulti", () => ({
  useCalcMulti: () => ({
    state: "idle",
    result: null,
    error: null,
    elapsedS: 0,
    run: vi.fn(),
    cancel: vi.fn(),
    clear: vi.fn(),
    clearError: vi.fn(),
  }),
}));

beforeAll(() => {
  // useThemeColors читает CSS-токены через getComputedStyle — в node-окружении его нет
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
});
afterAll(() => { vi.unstubAllGlobals(); });

const WAGON_11_217: WagonInfo = WAGONS["11-217"];
const WAGON_13_401: WagonInfo = WAGONS["13-401"];

const BASE_REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 5,
  seed: 1,
  items: [
    { type_id: "box-1200x800x600", length: 1200, width: 800, height: 600, mass: 350, quantity: 10, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] },
  ],
};

const SUCCESS_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [
    { type_id: "box-1200x800x600", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz", length: 1200, width: 800, height: 600, mass: 350 },
    { type_id: "box-600x400x400", index: 2, x: 3000, y: 500, z: 0, orientation: "xyz", length: 600, width: 400, height: 400, mass: 50 },
  ],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [{ name: "ГЛАВА_11_ГАБАРИТЫ", status: "PASSED" }] },
  result_status: "SUCCESS",
  solver_status: "OPTIMAL",
  plan_source: "L1",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [],
  warnings: [],
  versions: {},
};

const NEEDS_DATA_PLAN: Plan = {
  ...SUCCESS_PLAN,
  result_status: "NEEDS_DATA",
  norms: { norms_status: "NEEDS_DATA" as NormsStatus, compliance_status: "NOT_CHECKED" as ComplianceStatus, checks: [] },
};

const FAILED_PLAN: Plan = {
  ...SUCCESS_PLAN,
  result_status: "FAILED",
  failure_reason: [{ code: "ПЕРЕГРУЗ_МАССА", objects: ["box-1200x800x600"], value: 80000 }],
};

const EMPTY_MANIFEST: ManifestResponse = {
  plan_id: "p1",
  wagon_id: "11-217",
  result_status: "SUCCESS",
  gate1: "PASSED",
  gate2: "PASSED",
  norms: "PASSED",
  hardware_mass_kg: 0,
  means: [],
  sequence: [],
};

function renderForm(req: CalcRequest, wagon: WagonInfo, running: boolean) {
  return renderToStaticMarkup(<RequestForm req={req} wagon={wagon} serverWagons={null} running={running} elapsedS={0} onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()} multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()} />);
}

describe("Full scenario: компоненты основного потока", () => {
  describe("RequestForm — выбор вагона и ввод груза", () => {
    it("рендерит select вагона с группировкой по типам", () => {
      const html = renderForm(BASE_REQ, WAGON_11_217, false);
      expect(html).toContain("Крытые вагоны");
      expect(html).toContain("Открытый подвижной состав");
      expect(html).toContain("Цистерны");
      expect(html).toContain("Вагоны-хопперы");
    });

    it("показывает характеристики крытого вагона (габариты, дверь, тара)", () => {
      const html = renderForm(BASE_REQ, WAGON_11_217, false);
      expect(html).toContain("13844");
      expect(html).toContain("2764");
      expect(html).toContain("2737");
      expect(html).toContain("3794");
      expect(html).toContain("24");
    });

    it("показывает характеристики платформы (пол, борт, без двери)", () => {
      const html = renderForm({ ...BASE_REQ, wagon_id: "13-401" }, WAGON_13_401, false);
      expect(html).toContain("13300");
      expect(html).toContain("2770");
      expect(html).toContain("500");
      expect(html).not.toContain("дверь");
    });

    it("состояние загрузки: кнопка 'Считаем…' и 'Отменить'", () => {
      const html = renderForm(BASE_REQ, WAGON_11_217, true);
      expect(html).toContain("Считаем…");
      expect(html).toContain("Отменить");
    });

    it("доступность: label для select (обёртка), кнопки с именами", () => {
      const html = renderForm(BASE_REQ, WAGON_11_217, false);
      expect(html).toContain('<label class="field">');
      expect(html).toContain("Рассчитать");
    });
  });

  describe("StatusBar — статусы гейтов и результат", () => {
    it("SUCCESS: показывает гейты словами и русский статус", () => {
      const html = renderToStaticMarkup(<StatusBar plan={SUCCESS_PLAN} />);
      expect(html).toContain("проверка размещения: пройдена");
      expect(html).toContain("проверка крепления: пройдена");
      expect(html).toContain("размещено полностью");
      // сырые коды гейтов не показываем в тексте — только в подсказках title
      const visible = html.replace(/title="[^"]*"/g, "");
      expect(visible).not.toContain("PASSED");
    });

    it("NEEDS_DATA: показывает предупреждение на русском", () => {
      const html = renderToStaticMarkup(<StatusBar plan={NEEDS_DATA_PLAN} />);
      expect(html).toContain("нужны данные");
    });

    it("FAILED: показывает причину отказа без технического мусора", () => {
      const html = renderToStaticMarkup(<StatusBar plan={FAILED_PLAN} />);
      expect(html).toContain("отказ");
      expect(html).toContain("Превышена грузоподъёмность");
      expect(html).not.toContain("{");
      expect(html).not.toContain("traceback");
      expect(html).not.toContain("stack");
    });
  });

  describe("SequenceTable — последовательность погрузки", () => {
    it("показывает номера мест в порядке погрузки", () => {
      const html = renderToStaticMarkup(<SequenceTable plan={SUCCESS_PLAN} highlight={null} onHover={vi.fn()} />);
      expect(html).toContain("1");
      expect(html).toContain("2");
    });

    it("доступность: таблица с заголовками scope=col", () => {
      const html = renderToStaticMarkup(<SequenceTable plan={SUCCESS_PLAN} highlight={null} onHover={vi.fn()} />);
      expect(html).toContain("<table");
      expect(html).toContain("scope=\"col\"");
      expect(html).toContain("Порядок");
      expect(html).toContain("Тип груза");
      expect(html).toContain("Вдоль вагона, мм");
    });
  });

  describe("FasteningPanel — ведомость крепления", () => {
    it("показывает ведомость при наличии плана и манифеста", () => {
      const html = renderToStaticMarkup(<FasteningPanel plan={SUCCESS_PLAN} manifest={EMPTY_MANIFEST} />);
      expect(html).toContain("Ведомость крепления");
    });

    it("нет манифеста: показывает загрузку", () => {
      const html = renderToStaticMarkup(<FasteningPanel plan={SUCCESS_PLAN} manifest={null} />);
      expect(html).toContain("Загрузка ведомости…");
    });
  });

  describe("Plan2D — 2D-план сверху", () => {
    it("рендерит SVG для крытого вагона с дверью", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("<svg");
      expect(html).toContain("viewBox");
    });

    it("платформа: нет двери, есть борт", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_13_401} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).not.toContain("дверь");
      expect(html).toContain("борт");
    });

    it("ярусы: кнопки для каждого z-уровня", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("все ярусы");
      expect(html).toContain("ярус 0");
    });

    it("тележки: две тележки", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect((html.match(/тележка/g) || []).length).toBe(2);
    });

    it("центр тяжести груза при totalMass > 0 — без аббревиатуры ЦТ", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("центр тяжести груза:");
      expect(html).not.toContain(">ЦТ");
    });

    it("доступность: SVG с role=img и aria-label", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("role=\"img\"");
      expect(html).toContain("aria-label");
    });

    it("контейнер: цвет и пунктирная обводка", () => {
      const planWithContainer: Plan = {
        ...SUCCESS_PLAN,
        placed: [{ type_id: "cont-20ft", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz", length: 6058, width: 2438, height: 2591, mass: 20000, kind: "container" }],
      };
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_13_401} plan={planWithContainer} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("b0762a");
      expect(html).toContain("stroke-dasharray");
    });

    it("hoverIndex подсвечивает место (stroke-width)", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={SUCCESS_PLAN} highlightIndex={1} onHover={vi.fn()} />);
      expect(html).toContain("stroke-width=\"26\"");
    });

    it("сцеп: границы вагонов при coupling_wagons > 1", () => {
      const planWithCoupling: Plan = { ...SUCCESS_PLAN, coupling_wagons: 2 };
      const html = renderToStaticMarkup(<Plan2D wagon={WAGON_11_217} plan={planWithCoupling} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("2 вагона сцепом");
      expect(html).toContain("stroke-dasharray");
    });

    it("полувагон: подписывается как кузов со стенками", () => {
      const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["12-132"]} plan={SUCCESS_PLAN} highlightIndex={null} onHover={vi.fn()} />);
      expect(html).toContain("полувагон");
      expect(html).toContain("стенки");
    });
  });
});