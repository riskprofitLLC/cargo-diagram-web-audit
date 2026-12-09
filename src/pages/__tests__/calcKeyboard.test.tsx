// Клавиатурная навигация по странице расчёта: реальные панели в DOM-порядке App.
// Проверяем порядок фокуса (шапка → форма → план → ведомость → последовательность),
// доступные имена управляющих элементов и отсутствие ловушек фокуса.
// WebGL в jsdom недоступен — 3D-сцена заглушена.
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import type { Plan, WagonInfo } from "../../api/types";
import App from "../App";

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217", name: "Крытый вагон 11-217", type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
  };
  return { covered };
});

const plan = {
  plan_id: "p1", wagon_id: "11-217",
  placed: [
    { type_id: "box-a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", length: 1200, width: 800 },
    { type_id: "box-b", index: 2, x: 2000, y: 0, z: 600, orientation: "yxz", length: 900, width: 700 },
  ],
  unplaced: [{ type_id: "box-c", quantity: 2, reason: "does_not_fit" }],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  result_status: "PARTIALLY_PLACED", solver_status: "FEASIBLE", plan_source: "L1",
  gate1_status: "PASSED", gate2_status: "PASSED",
  failure_reason: [], warnings: [], versions: {},
} as unknown as Plan;

const hooks = vi.hoisted(() => ({ plan: null as unknown as Plan, calcRun: vi.fn(), calcOnDone: null as ((p: Plan) => void) | null }));
hooks.plan = plan;

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system", "light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () => "online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone: (p: Plan) => void) => {
    hooks.calcOnDone = onDone;
    return { state: "done", plan: null, error: null, elapsedS: 0, progress: null, run: () => { hooks.calcRun(); hooks.calcOnDone?.(hooks.plan); }, cancel: vi.fn(), clear: vi.fn(), clearError: vi.fn() };
  },
}));
vi.mock("../../hooks/useCalcMulti", () => ({
  useCalcMulti: () => ({ state: "idle", result: null, error: null, elapsedS: 0, run: vi.fn(), cancel: vi.fn(), clear: vi.fn(), clearError: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "wagons") return { data: ["11-217"] };
    if (queryKey[0] === "wagon") return { data: mocks.covered };
    return { data: undefined };
  },
}));
vi.mock("../../api/client", () => ({
  api: {
    wagons: vi.fn(async () => ["11-217"]),
    wagon: vi.fn(async () => mocks.covered),
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    manifest: (id: string) => Promise.resolve({ plan_id: id, wagon_id: "11-217", means: [], hardware_mass_kg: 12 }),
    compare: () => Promise.resolve({ cargo_summary: { positions: 1, total_mass_t: 0.1 }, rows: [], best: null }),
    fasteningSchemes: () => Promise.resolve({ schemes: [] }),
  },
  WAGON_LIST: [mocks.covered],
  WAGON_TYPE_ORDER: ["covered"],
  WAGON_TYPE_NAMES: { covered: "Крытые вагоны" },
}));
vi.mock("../../api/offline", () => ({ savePlanOffline: vi.fn(), loadOfflinePlans: () => [] }));
vi.mock("../../scene/WagonScene", () => ({ WagonScene: () => <div data-testid="wagon-scene" /> }));

/** Страница с готовым планом: расчёт уже выполнен. */
async function renderCalcPage() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Рассчитать" }));
  // панели тяжелые (план из мест + ведомость), а машина общая с другими
  // агентами — ждём готовности с запасом, а не дефолтной секундой
  await waitFor(() => expect(screen.getByTestId("wagon-scene")).toBeInTheDocument(), {
    timeout:  10000,
  });
  return user;
}

describe("страница расчёта — клавиатурная навигация", () => {
  /** Доступное имя элемента: aria-label, title, текст или связанная подпись. */
  function accName(el: Element): string {
    const direct = el.getAttribute("aria-label") ?? el.getAttribute("title") ?? "";
    if (direct.trim()) return direct.trim();
    const text = (el.textContent ?? "").trim();
    if (text) return text;
    const id = el.getAttribute("id");
    if (id) {
      const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (label) return (label.textContent ?? "").trim();
    }
    const wrapping = el.closest("label");
    return wrapping ? (wrapping.textContent ?? "").trim() : "";
  }

  it("порядок табуляции идёт по DOM: разделы → тема → форма", async () => {
    const user = await renderCalcPage();
    // фокус после клика стоит на кнопке расчёта — снимаем его, как уход со страницы
    (document.activeElement as HTMLElement | null)?.blur();
    // сначала три раздела шапки, потом переключатель темы, потом поля формы
    await user.tab();
    expect(document.activeElement).toHaveTextContent("Расчёт");
    await user.tab();
    expect(document.activeElement).toHaveTextContent("Каталог");
    await user.tab();
    expect(document.activeElement).toHaveTextContent("История");
    await user.tab();
    expect(document.activeElement).toHaveTextContent("Нормы");
    await user.tab();
    expect(document.activeElement).toHaveTextContent("Экспорт");
    await user.tab();
    expect(document.activeElement).toHaveTextContent("Паспортные данные");
    await user.tab();
    expect(document.activeElement).toHaveTextContent("Статус");
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName(/тема/i);
    await user.tab();
    // шапка шага 1 — кнопка-переключатель шага
    expect(document.activeElement).toHaveTextContent("Вагон");
    await user.tab();
    // затем пояснение «?» у первого поля шага 1 и само поле — поиск модели
    expect(document.activeElement).toHaveAccessibleName("пояснение");
    await user.tab();
    expect(document.activeElement?.tagName).toBe("INPUT");
    // за поиском — фильтр по типу ПС и сам выбор модели
    await user.tab();
    expect(document.activeElement?.tagName).toBe("SELECT");
  });

  it("все управляющие элементы имеют доступное имя", async () => {
    await renderCalcPage();
    const controls = Array.from(document.querySelectorAll("button, select, input, [tabindex='0']"));
    expect(controls.length).toBeGreaterThan(10);
    for (const el of controls) {
      expect(accName(el).length, `у элемента ${el.tagName} нет доступного имени`).toBeGreaterThan(0);
    }
  });

  it("нет положительных tabindex — порядок не ломается", async () => {
    await renderCalcPage();
    const positive = Array.from(document.querySelectorAll("[tabindex]"))
      .filter((el) => Number(el.getAttribute("tabindex")) > 0);
    expect(positive.length).toBe(0);
  });

  // тест делает до 200 настоящих нажатий Tab по тяжёлой странице (план + ведомость
  // + типовые комплекты), а машина общая с другими агентами: на загруженной
  // машине дефолтных 5 с не хватало и глав оказался красным из-за таймаута.
  // Ассерты не менялись — только время ожидания.
  it("Tab проходит план раньше последовательности и не зацикливается", async () => {
    const user = await renderCalcPage();
    // фокус после клика стоит на кнопке расчёта — снимаем его, как уход со страницы
    (document.activeElement as HTMLElement | null)?.blur();
    const regions: string[] = [];
    let steps = 0;
    for (let i = 0; i < 200; i++) {
      await user.tab();
      steps++;
      const el = document.activeElement;
      if (!el || el === document.body) break;
      if (el.closest(".sidebar")) regions.push("форма");
      if (el.closest(".plan2d")) regions.push("план");
      if (el.closest(".seq")) regions.push("последовательность");
    }
    // табуляция доходит до всех секций страницы и завершается — ловушек нет
    expect(regions).toContain("форма");
    expect(regions).toContain("план");
    expect(regions).toContain("последовательность");
    // план в DOM выше последовательности — фокус идёт туда раньше
    expect(regions.indexOf("план")).toBeLessThan(regions.indexOf("последовательность"));
    // форма идёт первой (до плана), как и разметка страницы
    expect(regions.indexOf("форма")).toBeLessThan(regions.indexOf("план"));
    expect(steps).toBeLessThan(200);
  }, 30000);
});
