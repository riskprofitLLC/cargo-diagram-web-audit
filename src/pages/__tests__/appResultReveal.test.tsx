// Z1 приёмки: после успешного расчёта на телефонной ширине вердикт доводится до
// пользователя — область результата прокручивается к нему и он получает фокус.
// На широкой ширине поведение прежнее: ни прокрутки, ни фокуса не добавляем.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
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
    calcState: "idle" as string,
    calcOnDone: null as ((p?: Plan) => void) | null,
    calcRun: vi.fn(),
  };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system", "light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () => "online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone?: (p?: Plan) => void) => {
    mocks.calcOnDone = onDone ?? null;
    return {
      state: mocks.calcState,
      plan: null,
      error: null,
      elapsedS: 0,
      progress: null,
      run: mocks.calcRun,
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
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data:
      queryKey[0] === "wagon"
        ? mocks.covered
        : queryKey[0] === "catalog"
          ? { wagons: [] }
          : undefined,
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
  RequestForm: (props: { onSubmit: () => void }) => (
    <button type="button" onClick={props.onSubmit}>
      Рассчитать
    </button>
  ),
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

const VERDICT = "Вердикт по плану";
let scrolled: Element[] = [];

beforeEach(() => {
  scrolled = [];
  // jsdom не умеет прокручивать — вызовы доведения считаем шпионом
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this);
  }) as unknown as typeof Element.prototype.scrollIntoView;
  mocks.calcState = "idle";
});

afterEach(() => {
  document.body.innerHTML = "";
  window.innerWidth = 1024;
});

/** Старт расчёта: состояние idle → running (кнопка «Рассчитать» нажата). */
function startCalc() {
  const view = render(<App />);
  act(() => {
    mocks.calcState = "running";
  });
  view.rerender(<App />);
  return view;
}

/** Успешное завершение: running → done и план на экране. */
function finishCalc(view: { rerender: (ui: React.ReactElement) => void }) {
  act(() => {
    mocks.calcState = "done";
    mocks.calcOnDone?.(mocks.plan);
  });
  view.rerender(<App />);
}

describe("App — результат доводится до пользователя (Z1)", () => {
  it("на телефоне после расчёта область прокручивается к вердикту и он получает фокус", () => {
    window.innerWidth = 390;
    const view = startCalc();
    finishCalc(view);
    expect(screen.getByRole("region", { name: VERDICT })).toBeInTheDocument();
    // прокрутка ушла именно к вердикту, а не к началу области
    expect(scrolled).toEqual([document.querySelector(".verdict")]);
    // фокус на вердикте — скринридер зачитает статус плана
    expect(document.activeElement).toBe(document.querySelector(".verdict"));
  });

  it("на широкой ширине после расчёта ничего не прокручивается и фокус не уходит", () => {
    window.innerWidth = 1440;
    const view = startCalc();
    finishCalc(view);
    expect(screen.getByRole("region", { name: VERDICT })).toBeInTheDocument();
    expect(scrolled).toEqual([]);
    expect(document.activeElement).not.toBe(document.querySelector(".verdict"));
  });

  it("отказ расчёта никуда не прокручивает: вердикта на экране нет", () => {
    window.innerWidth = 390;
    const view = startCalc();
    act(() => {
      mocks.calcState = "error";
    });
    view.rerender(<App />);
    expect(screen.queryByRole("region", { name: VERDICT })).toBeNull();
    expect(scrolled).toEqual([]);
  });
});
