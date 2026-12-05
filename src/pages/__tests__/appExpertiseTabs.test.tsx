// Навигация по новым вкладкам экспертизы §11: «Нормы», «Экспорт», «Статус»
// рендерят свои экраны и получают текущий план.
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { Plan, WagonInfo } from "../../api/types";
import App from "../App";

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217",
    name: "Крытый вагон 11-217",
    type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
  };
  const plan: Plan = {
    plan_id: "p-1",
    wagon_id: "11-217",
    placed: [],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
    result_status: "SUCCESS",
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "PASSED",
    failure_reason: [],
    versions: {},
  };
  return { covered, plan, calcOnDone: null as ((plan: Plan) => void) | null };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system", "light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () => "online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone: (plan: Plan) => void) => {
    mocks.calcOnDone = onDone;
    return {
      state: "idle",
      plan: null,
      error: null,
      elapsedS: 0,
      progress: null,
      run: vi.fn(() => mocks.calcOnDone?.(mocks.plan)),
      cancel: vi.fn(),
      clear: vi.fn(),
      clearError: vi.fn(),
    };
  },
}));
vi.mock("../../hooks/useCalcMulti", () => ({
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

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "wagons") return { data: ["11-217"] };
    if (queryKey[0] === "wagon") return { data: mocks.covered };
    return { data: undefined };
  },
}));

vi.mock("../../api/client", () => ({
  api: { wagons: vi.fn(), wagon: vi.fn(), catalog: vi.fn() },
  WAGON_LIST: [mocks.covered],
}));

vi.mock("../../api/offline", () => ({ savePlanOffline: vi.fn(), loadOfflinePlans: () => [] }));

vi.mock("../../components/RequestForm", () => ({
  RequestForm: (props: { onSubmit: () => void }) => (
    <div data-testid="request-form">
      <button type="button" onClick={props.onSubmit}>Рассчитать</button>
    </div>
  ),
}));
vi.mock("../../components/StatusBar", () => ({ StatusBar: () => <div data-testid="status-bar" /> }));
vi.mock("../../components/Plan2D", () => ({ Plan2D: () => <div data-testid="plan-2d" /> }));
vi.mock("../../components/SequenceTable", () => ({ SequenceTable: () => <div data-testid="sequence-table" /> }));
vi.mock("../../components/FasteningPanel", () => ({ FasteningPanel: () => <div data-testid="fastening-panel" /> }));
vi.mock("../../components/ComparePanel", () => ({ ComparePanel: () => <div data-testid="compare-panel" /> }));
vi.mock("../../components/SchemeHint", () => ({ SchemeHint: () => <div data-testid="scheme-hint" /> }));
vi.mock("../../components/PlanWarnings", () => ({ PlanWarnings: () => <div data-testid="plan-warnings" /> }));
vi.mock("../../scene/WagonScene", () => ({ WagonScene: () => <div data-testid="wagon-scene" /> }));
vi.mock("../History", () => ({ History: () => <div data-testid="history-page" /> }));
vi.mock("../Catalog", () => ({ Catalog: () => <div data-testid="catalog-page" /> }));

// новые экраны — заглушки, чтобы проверить только навигацию и передачу плана
vi.mock("../NormsVerification", () => ({
  NormsVerification: ({ plan, onOpenCalc }: { plan: Plan | null; onOpenCalc: () => void }) => (
    <div data-testid="norms-page">
      <span data-testid="norms-plan">{plan ? plan.plan_id : "нет плана"}</span>
      <button type="button" onClick={onOpenCalc}>К расчёту из норм</button>
    </div>
  ),
}));
vi.mock("../ExportPage", () => ({
  ExportPage: ({ plan }: { plan: Plan | null }) => (
    <div data-testid="export-page">{plan ? plan.plan_id : "нет плана"}</div>
  ),
}));
vi.mock("../ProjectStatus", () => ({ ProjectStatus: () => <div data-testid="status-page" /> }));

describe("App — вкладки экспертизы §11", () => {
  it("«Нормы» и «Экспорт» показывают текущий план, «Статус» — страницу состояния", () => {
    render(<App />);
    // рассчитываем план, чтобы он появился в состоянии страницы
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
    expect(screen.getByTestId("status-bar")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Нормы" }));
    expect(screen.getByTestId("norms-page")).toBeInTheDocument();
    expect(screen.getByTestId("norms-plan")).toHaveTextContent("p-1");

    fireEvent.click(screen.getByRole("button", { name: "Экспорт" }));
    expect(screen.getByTestId("export-page")).toHaveTextContent("p-1");

    fireEvent.click(screen.getByRole("button", { name: "Статус" }));
    expect(screen.getByTestId("status-page")).toBeInTheDocument();
  });

  it("без плана вкладки «Нормы»/«Экспорт» получают null, а кнопка ведёт на расчёт", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Нормы" }));
    expect(screen.getByTestId("norms-plan")).toHaveTextContent("нет плана");
    fireEvent.click(screen.getByRole("button", { name: "К расчёту из норм" }));
    // вернулись на расчёт: видна форма
    expect(screen.getByTestId("request-form")).toBeInTheDocument();
  });
});
