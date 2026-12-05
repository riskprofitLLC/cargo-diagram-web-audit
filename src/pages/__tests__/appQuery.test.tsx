// App: настоящие queryFn useQuery (список вагонов и модель) со заглушённым fetch.
// App: ветви, не закрытые базовым набором (место без height, wagons без данных,
// мульти «частично» с неразмещённым грузом, NEEDS_DATA без compliance_status).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { CalcRequest, MultiWagonResult, Plan, WagonInfo } from "../../api/types";
import App from "../App";
import { MULTI_MODE_NOTE } from "../../components/labels";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217", name: "Крытый вагон 11-217", type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
  };
  const plan: Plan = {
    plan_id: "p1", wagon_id: "11-217",
    placed: [{ type_id:
"box", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz" }],
    unplaced:
[],
    fastening:
{ means:
[], sequence_ok:
true, tie_points_ok:
true },
    norms:
{ norms_status:
"PASSED", compliance_status:
"NON_TYPICAL", checks:
[] },
    result_status:
"SUCCESS", solver_status:
"OPTIMAL", plan_source:
"L1",
    gate1_status:
"PASSED", gate2_status:
"PASSED", failure_reason:
[], versions:
{},
  };
  return {
    covered,
    plan,
    calcState: "done" as string,
    calcError: null as string | null,
    multiState: "idle" as string,
    multiResult: null as MultiWagonResult | null,
    calcRun: vi.fn(),
    calcCancel: vi.fn(),
    calcOnDone: null as ((p:
Plan) =>
void) | null,
    multiRun: vi.fn(),
    multiCancel: vi.fn(),
    multiOnDone: null as ((r:
MultiWagonResult) =>
void) | null,
    savePlanOffline: vi.fn(),
  };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system",
"light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () =>
"online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone: (p:
Plan) =>
void) => {
    mocks.calcOnDone = onDone;
    return {
      state: mocks.calcState, plan:
null, error: mocks.calcError,
      elapsedS:
0, progress:
null,
      run: mocks.calcRun, cancel: mocks.calcCancel, clear: vi.fn(), clearError: vi.fn(),
    };
  },
}));
vi.mock("../../hooks/useCalcMulti", () => ({
  useCalcMulti: (onDone: (r:
MultiWagonResult) =>
void) => {
    mocks.multiOnDone = onDone;
    return {
      state: mocks.multiState, result: mocks.multiResult,
      error:
null, elapsedS:
0,
      run: mocks.multiRun, cancel: mocks.multiCancel, clear: vi.fn(), clearError: vi.fn(),
    };
  },
}));
vi.mock("../../api/offline", () => ({
  savePlanOffline:
mocks.savePlanOffline,
  loadOfflinePlans: () => [],
}));
vi.mock("../../components/RequestForm", () => ({
  RequestForm: (props: {
    req:
CalcRequest;
    onSubmit:



() => void;
    onSubmitMulti:



() => void;
    serverWagons: string[] | null;
  }) => (
<div>
<button type="button" onClick={props.onSubmit}>Рассчитать</button>
<button type="button" onClick={props.onSubmitMulti}>Мульти</button>
<span data-testid="server-list">{String(props.serverWagons)}</span>
<span data-testid="wagon">{props.req.wagon_id}</span>
</div>
),
}));
vi.mock("../../components/StatusBar", () => ({
  StatusBar: ({ plan }: { plan:
Plan }) => (
<div data-testid="status-bar">{plan.result_status}:{plan.norms.compliance_status}</div>),
}));
vi.mock("../../components/Plan2D", () => ({ Plan2D:



() => <div /> }));
vi.mock("../../components/SequenceTable", () => ({ SequenceTable:



() => <div /> }));
vi.mock("../../components/FasteningPanel", () => ({ FasteningPanel:



() => <div /> }));
vi.mock("../../components/ComparePanel", () => ({ ComparePanel:



() => <div /> }));
vi.mock("../../components/SchemeHint", () => ({ SchemeHint:



() => <div /> }));
vi.mock("../../components/PlanWarnings", () => ({ PlanWarnings:



() => <div /> }));
vi.mock("../../scene/WagonScene", () => ({ WagonScene:



() => <div /> }));
vi.mock("../History", () => ({ History: () => <div /> }));
vi.mock("../Catalog",



() => ({ Catalog:



() => <div /> }));

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (String(url).endsWith("/v1/wagons")) return json(200,
["11-217"]);
    return json(200,
mocks.covered);
  }));
  mocks.calcState = "done";
  mocks.calcError = null;
  mocks.multiState = "idle";
  mocks.multiResult = null;
  mocks.calcRun.mockReset();
  mocks.calcRun.mockImplementation(() => mocks.calcOnDone?.(mocks.plan));
});

describe("App — дополнительные ветви результата", () => {
  it("место без height не ломает расчёт верха груза (cargoTop)", () => {
    render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByTestId("status-bar").textContent).toContain("SUCCESS");
    expect(screen.getByTestId("wagon").textContent).toBe("11-217");
  });

  it("список моделей с /v1/wagons доходит до формы", async () => {
    render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("server-list").textContent).toBe("11-217"));
  });
});

describe("App — мультивагонный итог и NEEDS_DATA", () => {
  beforeEach(() => {
    mocks.calcState = "done";
    mocks.calcRun.mockReset();
    mocks.calcRun.mockImplementation(() => mocks.calcOnDone?.(mocks.plan));
  });

  it("мульти «частично» с неразмещённым грузом", () => {
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id:
"11-217",
      total_wagons:
2,
      estimated_min:
5,
      plans:
[mocks.plan],
      unplaced:
[{ type_id:
"box-1200x800x600", quantity:
3, reason:
"does_not_fit" }],
      all_placed:
false,
    };
    render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
    fireEvent.click(screen.getByText("Рассчитать"));
    // подпись режима общая для строки статуса и сводки — одна формулировка
    expect(screen.getAllByText(MULTI_MODE_NOTE).length).toBeGreaterThan(0);
    const chips = screen.getAllByText(/груз размещён/);
    expect(chips.some((c) => c.textContent?.includes("частично"))).toBe(true);
    expect(screen.getByText(/не поместилось:/).textContent)
      .toContain("Ящик 1200×800×600×3");
  });

  it("NEEDS_DATA без compliance_status — понятная причина", () => {
    const needsData: Plan = {
      ...mocks.plan,
      result_status:
"NEEDS_DATA",
      norms:
{ ...mocks.plan.norms, compliance_status:
"NOT_CHECKED" },
    };
    // сервер может не отдать compliance_status — проверяем фолбэк подписи
    delete (needsData.norms as { compliance_status?:
unknown }).compliance_status;
    mocks.plan = needsData;
    render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByText(/Нужны дополнительные данные:/).textContent)
      .toContain("серверу не хватает информации");
  });
});
