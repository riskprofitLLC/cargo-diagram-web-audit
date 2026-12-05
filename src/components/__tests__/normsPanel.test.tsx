// Нормативный гейт: применимые главы ТУ, статус гейта, схема крепления, срок службы.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NormsPanel } from "../NormsPanel";
import type { Plan, NormsStatus, ComplianceStatus, ResultStatus, SolverStatus, PlanSource, GateStatus } from "../../api/types";

vi.mock("../../api/client", () => {
  const normsForWagon = vi.fn();
  return {
    api: {
      normsForWagon,
      calc: vi.fn(),
      calcMulti: vi.fn(),
      recommend: vi.fn(),
      compare: vi.fn(),
      manifest: vi.fn(),
      wagons: vi.fn(),
      wagon: vi.fn(),
      schemes: vi.fn(),
      catalog: vi.fn(),
      recommendItem: vi.fn(),
      modelCard: vi.fn(),
      fasteningSchemes: vi.fn(),
      cargoCatalog: vi.fn(),
      wagonsFor: vi.fn(),
      health: vi.fn(),
      downloadFile: vi.fn(),
      planPdfUrl: vi.fn(),
      planDxfUrl: vi.fn(),
      manifestUrl: vi.fn(),
    },
    ApiError: class ApiError extends Error {
      constructor(public status: number, detail: string) { super(detail); }
    },
    WAGONS: {},
    WAGON_LIST: [],
    WAGON_TYPE_NAMES: {},
    WAGON_TYPE_ORDER: [],
  };
});

import { api } from "../../api/client";

beforeEach(() => {
  vi.mocked(api.normsForWagon).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const BASE_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [
    { type_id: "box", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz", length: 1200, width: 800, height: 600, mass: 350 },
  ],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: {
    norms_status: "PASSED" as NormsStatus,
    compliance_status: "NON_TYPICAL" as ComplianceStatus,
    checks: [
      { name: "ГЛАВА_11_ПРОВЕРКА_ГАБАРИТОВ", status: "PASSED" },
      { name: "ГЛАВА_11_ПРОВЕРКА_ОПОРЫ", status: "PASSED" },
      { name: "ГЛАВА_11_ПРОВЕРКА_ЦТ", status: "PASSED" },
    ],
  },
  result_status: "SUCCESS" as ResultStatus,
  solver_status: "OPTIMAL" as SolverStatus,
  plan_source: "L1" as PlanSource,
  gate1_status: "PASSED" as GateStatus,
  gate2_status: "PASSED" as GateStatus,
  failure_reason: [],
  warnings: [],
  versions: {},
};

const PLATFORM_PLAN: Plan = {
  ...BASE_PLAN,
  wagon_id: "13-401",
  norms: {
    norms_status: "PASSED",
    compliance_status: "NON_TYPICAL",
    checks: [
      { name: "ГЛАВА_5_ПРОВЕРКА_ГАБАРИТОВ", status: "PASSED" },
      { name: "ГЛАВА_10_ПРОВЕРКА_СЦЕП", status: "PASSED" },
      { name: "ГЛАВА_12_ПРОВЕРКА_КОНТЕЙНЕРЫ", status: "PASSED" },
    ],
  },
};

const GONDOLA_PLAN: Plan = {
  ...BASE_PLAN,
  wagon_id: "12-132",
  norms: {
    norms_status: "PASSED",
    compliance_status: "NON_TYPICAL",
    checks: [
      { name: "ГЛАВА_5_ПРОВЕРКА_ГАБАРИТОВ", status: "PASSED" },
      { name: "ГЛАВА_10_ПРОВЕРКА_СЦЕП", status: "PASSED" },
      { name: "ГЛАВА_12_ПРОВЕРКА_КОНТЕЙНЕРЫ", status: "PASSED" },
    ],
  },
};

const CONTAINER_PLAN: Plan = {
  ...BASE_PLAN,
  wagon_id: "13-401",
  norms: {
    norms_status: "PASSED",
    compliance_status: "NON_TYPICAL",
    checks: [
      { name: "ГЛАВА_9_ПРОВЕРКА_КОНТЕЙНЕРЫ", status: "PASSED" },
      { name: "ГЛАВА_12_ПРОВЕРКА_УКЛАДКА_В_КОНТЕЙНЕР", status: "PASSED" },
    ],
  },
};

describe("NormsPanel", () => {
  it("показывает применимые главы ТУ из плана (norms.checks)", () => {
    render(<NormsPanel plan={BASE_PLAN} wagonId="11-217" kind="box" />);
    expect(screen.getByText("Применимые главы правил перевозки (ТУ ЦМ-943)")).toBeInTheDocument();
    expect(screen.getByText("глава 11 — проверка габаритов груза")).toBeInTheDocument();
    expect(screen.getByText("глава 11 — проверка опоры груза снизу")).toBeInTheDocument();
    expect(screen.getByText("глава 11 — проверка центра тяжести груза")).toBeInTheDocument();
  });

  it("машинный код проверки не показываем: общее название, точный код — в подсказке", () => {
    // живой прогон показывал в списке «ct_height_above_rail» и «УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8»
    const plan = {
      ...BASE_PLAN,
      norms: { ...BASE_PLAN.norms, checks: [{ name: "НОВАЯ_ПРОВЕРКА", status: "PASSED" }] },
    };
    render(<NormsPanel plan={plan} wagonId="11-217" kind="box" />);
    const item = screen.getByText("проверка правил перевозки");
    expect(item).toHaveAttribute("title", "НОВАЯ_ПРОВЕРКА");
  });

  it("человеческое название проверки сервера не перекрываем", () => {
    const plan = {
      ...BASE_PLAN,
      norms: { ...BASE_PLAN.norms, checks: [{ name: "Опора", status: "PASSED" }] },
    };
    render(<NormsPanel plan={plan} wagonId="11-217" kind="box" />);
    expect(screen.getByText("Опора")).toBeInTheDocument();
  });

  it("показывает статус нормативного гейта из плана читаемой подписью", () => {
    render(<NormsPanel plan={BASE_PLAN} wagonId="11-217" kind="box" />);
    // сырые коды PASSED/NON_TYPICAL пользователю не показываем
    expect(screen.getByText((c) => c.includes("пройдена"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("нетиповая схема"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("NON_TYPICAL"))).not.toBeInTheDocument();
  });

  it("показывает загрузку, когда план не передан", async () => {
    vi.mocked(api.normsForWagon).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<NormsPanel wagonId="11-217" kind="box" />);
    expect(screen.getByText("Загрузка…")).toBeInTheDocument();
  });

  it("показывает схему крепления, если есть в ответе API", async () => {
    const mockNorms = {
      wagon_id: "11-217",
      kind: "box",
      applicable_chapters: ["ГЛАВА_11"],
      fastening_scheme: {
        scheme_id: "FS-1",
        name: "Распорная рама",
        source: "ТУ ЦМ-943 гл. 11 п. 3.2",
        applicability: { cargo: "box" },
      },
      service_life_years: 40,
      production_status: "in_production",
      withdrawal_estimate: { service_life_years: 40, production_status: "in_production", note: "срок до 2040" },
      norms_modules: [],
    };
    vi.mocked(api.normsForWagon).mockResolvedValue(mockNorms);
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Схема крепления"))).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText((c) => c.includes("Распорная рама"))).toBeInTheDocument());
    // источник схемы словами: сокращения ссылки расшифровываем, сырое значение
    // остаётся в подсказке строки (v84)
    await waitFor(() => expect(screen.getByText((c) => c.includes("ТУ ЦМ-943 глава 11 пункт 3.2"))).toBeInTheDocument());
    expect(screen.queryByText((c) => c.includes("гл. 11"))).not.toBeInTheDocument();
    // точное значение сервера остаётся в подсказке строки схемы
    await waitFor(() =>
      expect(screen.getByText((c) => c.includes("Распорная рама")).closest("p")).toHaveAttribute(
        "title",
        "Распорная рама (ТУ ЦМ-943 гл. 11 п. 3.2)",
      ),
    );
    await waitFor(() => expect(screen.getByText((c) => c.includes("Срок службы вагона: 40 лет"))).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText((c) => c.includes("Статус выпуска: в производстве"))).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText((c) => c.includes("Оценка вывода: срок до 2040"))).toBeInTheDocument());
  });

  it("ссылка схемы крепления без слов названа прочерком, точное значение — в подсказке", async () => {
    // сервер может прислать ссылку сплошь из служебных пометок: слов в ней не
    // остаётся — на экране прочерк, сырое значение в подсказке строки
    const mockNorms = {
      wagon_id: "11-217",
      kind: "box",
      applicable_chapters: ["ГЛАВА_11"],
      fastening_scheme: { scheme_id: "FS-2", name: "Упорный брусок", source: "ТРЕБУЕТСЯ", applicability: {} },
      norms_modules: [],
    };
    vi.mocked(api.normsForWagon).mockResolvedValue(mockNorms);
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Схема крепления"))).toBeInTheDocument());
    const line = screen.getByText((c) => c.includes("Упорный брусок")).closest("p");
    expect(line?.textContent).toContain("—");
    expect(line?.textContent).not.toContain("ТРЕБУЕТСЯ");
    // название и источник остаются в подсказке строки для сверки с сервером
    expect(line).toHaveAttribute("title", "Упорный брусок (ТРЕБУЕТСЯ)");
  });

  it("показывает ошибку API, если запрос упал", async () => {
    vi.mocked(api.normsForWagon).mockRejectedValue(new Error("network error"));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не загружен"))).toBeInTheDocument());
  });

  it("показывает главы для платформы (open kind platform) из плана", () => {
    render(<NormsPanel plan={PLATFORM_PLAN} wagonId="13-401" kind="box" />);
    expect(screen.getByText("Применимые главы правил перевозки (ТУ ЦМ-943)")).toBeInTheDocument();
    expect(screen.getByText("глава 5 — проверка габаритов груза")).toBeInTheDocument();
    expect(screen.getByText("глава 10 — проверка сцепа вагонов")).toBeInTheDocument();
    expect(screen.getByText("глава 12 — проверка размещения контейнеров")).toBeInTheDocument();
  });

  it("показывает главы для полувагона (open kind gondola) из плана", () => {
    render(<NormsPanel plan={GONDOLA_PLAN} wagonId="12-132" kind="box" />);
    expect(screen.getByText("Применимые главы правил перевозки (ТУ ЦМ-943)")).toBeInTheDocument();
    expect(screen.getByText("глава 5 — проверка габаритов груза")).toBeInTheDocument();
    expect(screen.getByText("глава 10 — проверка сцепа вагонов")).toBeInTheDocument();
    expect(screen.getByText("глава 12 — проверка размещения контейнеров")).toBeInTheDocument();
  });

  it("показывает главы для контейнера (kind container) из плана", () => {
    render(<NormsPanel plan={CONTAINER_PLAN} wagonId="13-401" kind="container" />);
    expect(screen.getByText("Применимые главы правил перевозки (ТУ ЦМ-943)")).toBeInTheDocument();
    expect(screen.getByText("глава 9 — проверка размещения контейнеров")).toBeInTheDocument();
    expect(screen.getByText("глава 12 — проверка укладки груза в контейнер")).toBeInTheDocument();
  });

  it("недостаточно данных для проверки — читаемая подпись вместо кодов", () => {
    const needsDataPlan = { ...BASE_PLAN, norms: { ...BASE_PLAN.norms, norms_status: "INSUFFICIENT_DATA" as NormsStatus, compliance_status: "NOT_CHECKED" as ComplianceStatus } };
    render(<NormsPanel plan={needsDataPlan} wagonId="11-217" kind="box" />);
    expect(screen.getByText((c) => c.includes("не проведена — не хватает данных"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("не проверялось"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("INSUFFICIENT_DATA"))).not.toBeInTheDocument();
  });

  it("нарушение норм — читаемая подпись вместо кода VIOLATION", () => {
    const failedPlan = { ...BASE_PLAN, norms: { ...BASE_PLAN.norms, norms_status: "VIOLATION" as NormsStatus, compliance_status: "NON_TYPICAL" as ComplianceStatus } };
    render(<NormsPanel plan={failedPlan} wagonId="11-217" kind="box" />);
    expect(screen.getByText((c) => c.includes("не пройдена — есть нарушения правил"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("нетиповая схема"))).toBeInTheDocument();
  });

  it("неизвестный код статуса гейта — фразой на виду, код в подсказке", () => {
    // сервер может добавить статус раньше панели — вместо кода честная фраза
    const weird = {
      ...BASE_PLAN,
      norms: { ...BASE_PLAN.norms, norms_status: "WEIRD_NORMS" as NormsStatus, compliance_status: "WEIRD_COMPLIANCE" as ComplianceStatus },
    };
    render(<NormsPanel plan={weird} wagonId="11-217" kind="box" />);
    expect(screen.queryByText((c) => c.includes("WEIRD_NORMS"))).not.toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("WEIRD_COMPLIANCE"))).not.toBeInTheDocument();
    expect(screen.getByTitle("WEIRD_NORMS · WEIRD_COMPLIANCE")).toBeInTheDocument();
  });

  it("показывает ошибку 429 внятным текстом", async () => {
    vi.mocked(api.normsForWagon).mockRejectedValue(new (await import("../../api/client")).ApiError(429, "rate limit"));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument());
  });

  it("показывает ошибку 500 внятным текстом", async () => {
    vi.mocked(api.normsForWagon).mockRejectedValue(new (await import("../../api/client")).ApiError(500, "internal error"));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Ошибка сервера"))).toBeInTheDocument());
  });

  it("доступность: заголовок h2, списки с ролью list", () => {
    render(<NormsPanel plan={BASE_PLAN} wagonId="11-217" kind="box" />);
    expect(screen.getByRole("heading", { level: 2, name: /проверка по правилам перевозки/i })).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
  });
});

