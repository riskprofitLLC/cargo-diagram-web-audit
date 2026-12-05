// Ведомость крепления: загрузка через api.manifest, ошибки API, статусы крепления.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FasteningPanel } from "../FasteningPanel";
import type { Plan, ManifestResponse, NormsStatus, ComplianceStatus, ResultStatus, SolverStatus, PlanSource, GateStatus } from "../../api/types";

vi.mock("../../api/client", () => {
  class ApiError extends Error {
    constructor(public status: number, detail: string) { super(detail); }
  }
  return { api: { manifest: vi.fn() }, ApiError };
});

import { api, ApiError } from "../../api/client";

const BASE_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED" as NormsStatus, compliance_status: "NON_TYPICAL" as ComplianceStatus, checks: [] },
  result_status: "SUCCESS" as ResultStatus,
  solver_status: "OPTIMAL" as SolverStatus,
  plan_source: "L1" as PlanSource,
  gate1_status: "PASSED" as GateStatus,
  gate2_status: "PASSED" as GateStatus,
  failure_reason: [],
  warnings: [],
  versions: {},
};

const MANIFEST_WITH_MEANS = (overrides: Partial<ManifestResponse> = {}): ManifestResponse => ({
  plan_id: "p1",
  wagon_id: "11-217",
  result_status: "SUCCESS",
  gate1: "PASSED",
  gate2: "PASSED",
  norms: "PASSED",
  hardware_mass_kg: 0,
  means: [
    // строка без «места» попадает в группу «—», null-поля показываются прочерком
    { "средство": "распорная рама", "сечение_мм": "", "длина_мм": null, "количество": null, "усилие_тс": null, "гвозди": "", "проволока_мм": null, "места": "", "нормпункт": "" },
    { "средство": "упорный брусок", "сечение_мм": "100×100", "длина_мм": 2000, "количество": 4, "усилие_тс": 0.1, "гвозди": "40×4", "проволока_мм": null, "места": "1-5", "нормпункт": "гл. 11 п. 3.4" },
  ],
  sequence: [],
  ...overrides,
});

beforeEach(() => {
  vi.mocked(api.manifest).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("FasteningPanel: загрузка ведомости", () => {
  it("грузит manifest через api и показывает таблицу", async () => {
    vi.mocked(api.manifest).mockResolvedValue(MANIFEST_WITH_MEANS({ hardware_mass_kg: 1500 }));
    render(<FasteningPanel plan={BASE_PLAN} />);
    expect(screen.getByText("Загрузка ведомости…")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText((c) => c.includes("вес крепёжных материалов: 1500 кг"))).toBeInTheDocument());
    expect(screen.getByText("распорная рама")).toBeInTheDocument();
    // null-поля показываются прочерком, пустые строки — тоже
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("неизвестный вес крепежа назван причиной, а не молчанием", async () => {
    vi.mocked(api.manifest).mockResolvedValue(MANIFEST_WITH_MEANS({ hardware_mass_kg: null as unknown as number }));
    render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => expect(screen.getByText("вес крепёжных материалов: сервер не передал")).toBeInTheDocument());
  });
});

describe("FasteningPanel: ошибки API", () => {
  const cases: Array<[string, unknown, RegExp]> = [
    ["429", new ApiError(429, "rate limit"), /Слишком много запросов/],
    ["401", new ApiError(401, "no key"), /Требуется авторизация/],
    ["403", new ApiError(403, "denied"), /Доступ запрещён/],
    ["500", new ApiError(500, "boom"), /Ошибка сервера \(500\)/],
    ["502", new ApiError(502, "bad gateway"), /Ошибка сервера \(502\)/],
  ];

  for (const [name, err, re] of cases) {
    it(`показывает понятное сообщение для ${name}`, async () => {
      vi.mocked(api.manifest).mockRejectedValue(err);
      render(<FasteningPanel plan={BASE_PLAN} />);
      await waitFor(() => expect(screen.getByText(re)).toBeInTheDocument());
      expect(screen.getByText(/Не загружена:/)).toBeInTheDocument();
    });
  }

  it("ApiError без detail показывает статус", async () => {
    vi.mocked(api.manifest).mockRejectedValue(new ApiError(418, ""));
    render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => expect(screen.getByText(/Не загружена: Ошибка 418/)).toBeInTheDocument());
  });

  it("обычная Error показывает своё сообщение", async () => {
    vi.mocked(api.manifest).mockRejectedValue(new Error("сеть недоступна"));
    render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => expect(screen.getByText(/Не загружена: сеть недоступна/)).toBeInTheDocument());
  });

  it("не-Error показывается строкой", async () => {
    vi.mocked(api.manifest).mockRejectedValue("строка отказа");
    render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => expect(screen.getByText(/Не загружена: строка отказа/)).toBeInTheDocument());
  });
});

describe("FasteningPanel: статус достаточности крепления", () => {
  it("нет точек привязки — предупреждение СМГС", () => {
    const plan = { ...BASE_PLAN, fastening: { means: [], sequence_ok: true, tie_points_ok: false } };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} wagonType="covered" />);
    expect(screen.getByText(/нет точек привязки/)).toBeInTheDocument();
    expect(screen.getByText(/Плотная укладка/)).toBeInTheDocument();
  });

  it("причина отсутствия строк названа по устройству вагона плана (v90)", () => {
    // «стенками» груз держится только там, где стенки есть: у цистерны и хоппера
    // стенок нет, а прежняя подпись называла их на любом вагоне
    const cases: Array<[string, string | undefined, RegExp]> = [
      ["15-1755", "tank", /котлом цистерны/],
      ["19-752", "hopper", /бункерами кузова/],
      ["31-673", "open", /конструкцией кузова думпкара/],
      ["13-401", "open", /не назначил/],
      ["99-9999", undefined, /не назначил/],
    ];
    for (const [wagonId, wagonType, expected] of cases) {
      const plan = { ...BASE_PLAN, wagon_id: wagonId };
      const openKind = wagonId === "31-673" ? ("dumpcar" as const) : undefined;
      const view = render(
        <FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} wagonType={wagonType} openKind={openKind} />,
      );
      expect(screen.getByText(expected)).toBeInTheDocument();
      // о стенах вагона без стенок ничего не утверждаем
      expect(screen.queryByText(/удержание стенками/)).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it("проверка крепления не пройдена — предупреждение", () => {
    const plan = { ...BASE_PLAN, gate2_status: "FAILED" as GateStatus };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    expect(screen.getByText(/проверка крепления по правилам перевозки не пройдена/)).toBeInTheDocument();
  });

  it("достаточное крепление — без предупреждений", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    expect(screen.queryByText(/Крепление недостаточно/)).not.toBeInTheDocument();
  });

  it("предупреждение выводится и при непустой ведомости", () => {
    const plan = { ...BASE_PLAN, fastening: { means: [], sequence_ok: true, tie_points_ok: false } };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS()} />);
    expect(screen.getByText(/нет точек привязки/)).toBeInTheDocument();
  });
});

describe("FasteningPanel: предупреждение с причиной и действием (v77)", () => {
  it("нет точек привязки — причина по СМГС и что делать", () => {
    const plan = { ...BASE_PLAN, fastening: { means: [], sequence_ok: true, tie_points_ok: false } };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    const warn = screen.getByText(/нет точек привязки/);
    expect(warn.textContent).toContain("приложение 3 к СМГС, пункт 9.6");
    // сокращений «Прил.» и «п.» в ссылке не осталось
    expect(warn.textContent).not.toMatch(/Прил\.|п\.\s*9/);
    expect(warn.textContent).toContain("Что делать");
  });

  it("проверка крепления не пройдена — причина и куда смотреть", () => {
    const plan = { ...BASE_PLAN, gate2_status: "FAILED" as GateStatus };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    const warn = screen.getByText(/проверка крепления по правилам перевозки не пройдена/);
    expect(warn.textContent).toContain("Что делать");
    expect(warn.textContent).toContain("строке статуса");
  });

  it("средства есть, ведомость пуста — сказано, что повторять расчёт", () => {
    const plan = { ...BASE_PLAN, fastening: { means: [{ type: "распорная рама" }], sequence_ok: true, tie_points_ok: true } };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    const warn = screen.getByText(/ведомость получилась пустой/);
    expect(warn.textContent).toContain("повторите расчёт");
  });

  it("в списке «не вошло» тип груза из справочника — названием", () => {
    const plan = {
      ...BASE_PLAN,
      unplaced: [{ type_id: "cont-20ft-iso", quantity: 3, reason: "does_not_fit" }],
    };
    render(<FasteningPanel plan={plan} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Контейнер 20 футов");
    expect(text).not.toContain("cont-20ft-iso");
  });
});

describe("FasteningPanel: единицы измерения пояснены (v80)", () => {
  it("в шапке ведомости расшифрованы мм, т, тс и кг", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MANIFEST_WITH_MEANS({ means: [] })} />);
    const hint = document.body.textContent ?? "";
    expect(hint).toContain("мм — миллиметры");
    expect(hint).toContain("т — тонны");
    expect(hint).toContain("тс — тонна-сила");
    expect(hint).toContain("кг — килограммы");
  });
});
