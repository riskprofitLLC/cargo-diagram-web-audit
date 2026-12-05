// App: устаревшие итоги на экране (v70). После мультивагона оставалась его
// сводка при одиночном расчёте, после отказа — план прошлого расчёта под
// шапкой другого вагона и причина отказа другого режима.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { CalcRequest, MultiWagonResult, Plan, WagonInfo } from "../../api/types";
import App from "../App";
import { MULTI_MODE_NOTE } from "../../components/labels";

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217",
    name: "Крытый вагон 11-217",
    type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
  };
  const plan = {
    plan_id: "p1",
    wagon_id: "11-217",
    placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
    result_status: "SUCCESS",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "PASSED",
    failure_reason: [],
    versions: {},
  } as unknown as Plan;
  return {
    covered,
    plan,
    calcState: "done" as string,
    calcError: null as string | null,
    multiState: "idle" as string,
    multiResult: null as MultiWagonResult | null,
    multiError: null as string | null,
    calcRun: vi.fn(),
    calcCancel: vi.fn(),
    calcClear: vi.fn(),
    calcClearError: vi.fn(),
    calcOnDone: null as ((p?: Plan) => void) | null,
    multiRun: vi.fn(),
    multiCancel: vi.fn(),
    multiClear: vi.fn(),
    multiClearError: vi.fn(),
    catalog: {
      wagons: [
        { wagon_id: "11-217", type: "covered", open_kind: null, payload_t: 68,
          inner_mm: { length: 13844, width: 2764, height: 2737 }, cargo_categories: [] },
        { wagon_id: "15-1001", type: "tank", open_kind: null, payload_t: 66,
          inner_mm: { length: 11200, width: 3200, height: 3200 }, cargo_categories: [] },
      ],
    },
  };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system", "light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () => "online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone: (p?: Plan) => void) => {
    mocks.calcOnDone = onDone;
    return {
      state: mocks.calcState,
      plan: null,
      error: mocks.calcError,
      elapsedS: 0,
      progress: null,
      run: mocks.calcRun,
      cancel: mocks.calcCancel,
      clear: mocks.calcClear,
      clearError: mocks.calcClearError,
    };
  },
}));
vi.mock("../../hooks/useCalcMulti", () => ({
  useCalcMulti: () => ({
    state: mocks.multiState,
    result: mocks.multiResult,
    error: mocks.multiError,
    elapsedS: 0,
    run: mocks.multiRun,
    cancel: mocks.multiCancel,
    clear: mocks.multiClear,
    clearError: mocks.multiClearError,
  }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data:
      queryKey[0] === "wagon" ? mocks.covered :
      queryKey[0] === "catalog" ? mocks.catalog :
      undefined,
  }),
}));
vi.mock("../../api/client", () => ({
  api: { wagons: vi.fn(), wagon: vi.fn() },
  WAGON_LIST: [mocks.covered],
}));
vi.mock("../../api/offline", () => ({
  savePlanOffline: vi.fn(),
  loadOfflinePlans: () => [],
}));
vi.mock("../../components/RequestForm", () => ({
  RequestForm: (props: {
    req: CalcRequest;
    onChange: (req: CalcRequest) => void;
    onSubmit: () => void;
    onSubmitMulti: () => void;
    serverWagons: string[] | null;
    serverTypes?: Record<string, { type?: string; open_kind?: string }> | null;
  }) => (
    <div>
      <button type="button" onClick={() => props.onChange({ ...props.req, wagon_id: "13-401" })}>
        Выбрать платформу
      </button>
      <button type="button" onClick={props.onSubmit}>
        Рассчитать
      </button>
      <button type="button" onClick={props.onSubmitMulti}>
        Мульти
      </button>
      <span data-testid="server-types">{JSON.stringify(props.serverTypes ?? null)}</span>
    </div>
  ),
}));
vi.mock("../../components/StatusBar", () => ({
  StatusBar: ({ plan }: { plan: Plan }) => <div data-testid="status-bar">{plan.result_status}</div>,
}));
vi.mock("../../components/Plan2D", () => ({ Plan2D: () => <div /> }));
vi.mock("../../components/SequenceTable", () => ({ SequenceTable: () => <div /> }));
vi.mock("../../components/FasteningPanel", () => ({ FasteningPanel: () => <div /> }));
vi.mock("../../components/ComparePanel", () => ({ ComparePanel: () => <div /> }));
vi.mock("../../components/SchemeHint", () => ({ SchemeHint: () => <div /> }));
vi.mock("../../components/PlanWarnings", () => ({ PlanWarnings: () => <div /> }));
vi.mock("../../scene/WagonScene", () => ({ WagonScene: () => <div /> }));
vi.mock("../History", () => ({ History: () => <div /> }));
vi.mock("../Catalog", () => ({ Catalog: () => <div /> }));

const EMPTY_HINT = /Задайте комплект груза слева/;

beforeEach(() => {
  // сброс в моках ведёт себя как настоящий: итог и причина отказа обнуляются
  mocks.calcClear.mockReset();
  mocks.calcClear.mockImplementation(() => {
    mocks.calcError = null;
  });
  // снятие причины без итога — как useCalc.clearError
  mocks.calcClearError.mockReset();
  mocks.calcClearError.mockImplementation(() => {
    mocks.calcError = null;
  });
  mocks.multiClear.mockReset();
  mocks.multiClear.mockImplementation(() => {
    mocks.multiState = "idle";
    mocks.multiResult = null;
  });
  mocks.multiClearError.mockReset();
  mocks.multiClearError.mockImplementation(() => {
    mocks.multiError = null;
  });
  mocks.calcState = "done";
  mocks.calcError = null;
  mocks.multiState = "idle";
  mocks.multiResult = null;
  mocks.multiError = null;
  mocks.calcRun.mockReset();
  mocks.calcRun.mockImplementation(() => mocks.calcOnDone?.(mocks.plan));
});

describe("App — устаревшие итоги снимаются", () => {
  it("одиночный расчёт снимает мультивагонную сводку прошлого запуска", () => {
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id: "11-217",
      total_wagons: 2,
      estimated_min: 3,
      plans: [mocks.plan],
      unplaced: [],
      all_placed: true,
    };
    const view = render(<App />);
    // план на экране без запуска расчёта: сводка мультивагона ещё с прошлого раза
    act(() => {
      mocks.calcOnDone?.(mocks.plan);
    });
    expect(screen.getAllByText(MULTI_MODE_NOTE).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(mocks.multiClear).toHaveBeenCalled();
    view.rerender(<App />);
    expect(screen.queryAllByText(MULTI_MODE_NOTE)).toHaveLength(0);
  });

  it("мультивагонный расчёт снимает причину отказа одиночного", () => {
    mocks.calcError = "категория 'tarno-shtuchny' не допускается в вагон ['tank']";
    const view = render(<App />);
    expect(screen.getByRole("alert").textContent).toContain("не допускается");
    fireEvent.click(screen.getByText("Мульти"));
    expect(mocks.calcClear).toHaveBeenCalled();
    view.rerender(<App />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("правка формы снимает причину отказа прошлого расчёта", () => {
    // причина отказа описывает конкретный запрос: после смены модели без
    // пересчёта она оставалась висеть про прежний груз — и на бумаге уходила
    // рядом с чужим содержимым
    mocks.calcState = "error";
    mocks.calcError = "место rail-20m крупнее кузова вагона 13-401";
    const view = render(<App />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Выбрать платформу"));
    expect(mocks.calcClearError).toHaveBeenCalled();
    view.rerender(<App />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("отказ расчёта снимает прежний план с экрана", () => {
    const view = render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByTestId("status-bar")).toBeInTheDocument();
    mocks.calcState = "error";
    mocks.calcError = "Слишком много запросов. Подождите немного и попробуйте снова.";
    view.rerender(<App />);
    expect(screen.queryByTestId("status-bar")).toBeNull();
    expect(screen.getByText(EMPTY_HINT)).toBeInTheDocument();
  });
});

describe("App — заголовок листа для печати", () => {
  it("называет модель показанного плана, а не выбранную сейчас в форме", () => {
    // кнопка расчёта на цистерне заблокирована матрицей «груз → вагон», и план
    // прошлого запуска остаётся на экране: заголовок листа обязан называть ту
    // модель, для которой план построен, иначе на бумагу уходит документ одной
    // модели с содержимым другой
    const coveredWagon = mocks.covered;
    mocks.covered = {
      ...coveredWagon,
      wagon_id: "15-1001",
      name: "Цистерна модели 15-1001",
      type: "tank",
      door: undefined,
    };
    const view = render(<App />);
    act(() => {
      mocks.calcOnDone?.(mocks.plan);
    });
    expect(screen.getByTestId("status-bar")).toBeInTheDocument();
    const head = () => document.querySelector(".print-head")?.textContent ?? "";
    expect(head()).toContain("11-217");
    expect(head()).not.toContain("15-1001");
    view.rerender(<App />);
    expect(head()).toContain("план p1");
    expect(head()).not.toContain("15-1001");
    mocks.covered = coveredWagon;
  });
});

describe("App — типы ПС моделей из каталога сервера", () => {
  it("каталог отдаёт форме типы моделей для группировки выбора", () => {
    render(<App />);
    const types = JSON.parse(screen.getByTestId("server-types").textContent ?? "null");
    expect(types["15-1001"]).toEqual({ type: "tank", open_kind: undefined });
    expect(types["11-217"]).toEqual({ type: "covered", open_kind: undefined });
  });
});
