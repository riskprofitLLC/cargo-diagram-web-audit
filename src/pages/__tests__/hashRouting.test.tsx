// Адресная навигация: раздел живёт в хеше (#/calc … #/status), работают
// глубокая ссылка, «Назад»/«Вперёд» и приведение неизвестного хеша к «Расчёту».
import { describe, it, expect, vi, afterEach } from "vitest";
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
  return { covered, plan };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system", "light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () => "online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: () => ({
    state: "idle", plan: null, error: null, elapsedS: 0, progress: null,
    run: vi.fn(), cancelError() {}, clearError() {}, clear() {},
  }),
}));vi.mock("../../hooks/useCalcMulti", () => ({
  useCalcMulti: () => ({
    state: "idle", result: null, error: null, elapsedS: 0,
    run: vi.fn(), cancel: vi.fn(), clearError() {}, clear() {},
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
  RequestForm: () => <div data-testid="request-form" />,
}));
vi.mock("../History", () => ({ History: () => <div data-testid="history-page" /> }));
vi.mock("../Catalog", () => ({ Catalog: () => <div data-testid="catalog-page" /> }));
vi.mock("../NormsVerification", () => ({ NormsVerification: () => <div data-testid="norms-page" /> }));
vi.mock("../ExportPage", () => ({ ExportPage: () => <div data-testid="export-page" /> }));
vi.mock("../ProjectStatus", () => ({ ProjectStatus: () => <div data-testid="status-page" /> }));

afterEach(() => {
  window.location.hash = "";
});

describe("App — адресная навигация", () => {
  it("глубокая ссылка открывает свой раздел и отмечает его текущим", () => {
    window.location.hash = "#/norms";
    render(<App />);
    expect(screen.getByTestId("norms-page")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Нормы" })).toHaveAttribute("aria-current", "page");
  });

  it("неизвестный хеш ведёт на «Расчёт»", () => {
    window.location.hash = "#/такой-страницы-нет";
    render(<App />);
    expect(screen.getByTestId("request-form")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Расчёт" })).toHaveAttribute("aria-current", "page");
    // битый хеш не остаётся в адресе, иначе «Назад» возвращает к нему же
    expect(window.location.hash).toBe("#/calc");
  });

  it("переход по разделу пишет адрес, а смена адреса меняет раздел", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Каталог" }));
    expect(window.location.hash).toBe("#/catalog");
    expect(screen.getByTestId("catalog-page")).toBeInTheDocument();

    // «Назад» браузера меняет хеш — панель следует за адресом
    window.location.hash = "#/history";
    fireEvent(window, new Event("hashchange"));
    expect(screen.getByTestId("history-page")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "История" })).toHaveAttribute("aria-current", "page");
  });

  it("разделы сгруппированы по ролям оператора, эксперта и владельца", () => {
    render(<App />);
    const nav = screen.getByRole("navigation", { name: "Разделы" });
    const groups = [...nav.querySelectorAll(".nav-group")].map((g) =>
      [...g.querySelectorAll("button")].map((b) => b.textContent?.trim()).join(", "),
    );
    expect(groups).toEqual([
      "Расчёт, Каталог, История",
      "Нормы, Экспорт",
      "Паспортные данные, Статус",
    ]);
  });
});
