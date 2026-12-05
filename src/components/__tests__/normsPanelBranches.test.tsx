// Нормативный гейт: ветки ошибок формата, пустые главы, схема крепления, вывод из парка.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NormsPanel } from "../NormsPanel";
import type { Plan } from "../../api/types";

vi.mock("../../api/client", () => {
  const normsForWagon = vi.fn();
  return {
    api: { normsForWagon },
    ApiError: class ApiError extends Error {
      constructor(public status: number, detail: string) { super(detail); }
    },
  };
});

import { api, ApiError } from "../../api/client";

beforeEach(() => {
  vi.mocked(api.normsForWagon).mockReset();
});
afterEach(() => {
  vi.resetAllMocks();
});

const PLAN: Plan = {
  plan_id: "p1",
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
  warnings: [],
  versions: {},
};

const NORMS = (overrides: Record<string, unknown> = {}) => ({
  wagon_id: "11-217",
  kind: "box",
  applicable_chapters: ["ГЛАВА_11"],
  fastening_scheme: null,
  norms_modules: [],
  ...overrides,
});

describe("NormsPanel: формат ошибок API", () => {
  const cases: Array<[string, unknown, RegExp]> = [
    ["429", new ApiError(429, "rate limit"), /Слишком много запросов/],
    ["401", new ApiError(401, "no key"), /Требуется авторизация/],
    ["403", new ApiError(403, "denied"), /Доступ запрещён/],
    ["500", new ApiError(500, "boom"), /Ошибка сервера \(500\)/],
    ["404 без detail", new ApiError(404, ""), /Ошибка 404/],
  ];

  for (const [name, err, re] of cases) {
    it(`понятный текст для ${name}`, async () => {
      vi.mocked(api.normsForWagon).mockRejectedValue(err);
      render(<NormsPanel wagonId="11-217" kind="box" />);
      await waitFor(() => expect(screen.getByText(re)).toBeInTheDocument());
      expect(screen.getByRole("alert")).toHaveTextContent("Не загружен:");
    });
  }

  it("не-Error отображается строкой", async () => {
    vi.mocked(api.normsForWagon).mockRejectedValue("сервер недоступен");
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/Не загружен: сервер недоступен/)).toBeInTheDocument());
  });
});

describe("NormsPanel: главы и данные ответа", () => {
  it("ответ null — данные недоступны", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(null as never);
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText("Данные недоступны")).toBeInTheDocument());
  });

  it("пустой список глав — сообщение «главы не определены»", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({ applicable_chapters: [] }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/главы не определены/)).toBeInTheDocument());
  });

  it("пустые строки в списке глав отфильтровываются", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({ applicable_chapters: ["", "ГЛАВА_11", ""] }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByRole("list")).toBeInTheDocument());
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("глава 11")).toBeInTheDocument();
  });

  it("план без проверок норм — главы не определены, API не вызывается", () => {
    render(<NormsPanel plan={PLAN} wagonId="11-217" kind="box" />);
    expect(screen.getByText(/главы не определены/)).toBeInTheDocument();
    expect(api.normsForWagon).not.toHaveBeenCalled();
  });
});

describe("NormsPanel: схема крепления и парк", () => {
  it("схема без применимости — блок «Применимость» не показывается", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({
      fastening_scheme: { scheme_id: "FS-1", name: "Распорная рама", source: "гл. 11 п. 3.2", applicability: {} },
    }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/Распорная рама/)).toBeInTheDocument());
    expect(screen.queryByText(/Применимость:/)).not.toBeInTheDocument();
  });

  it("название схемы и источник словами, сырые строки только в подсказке (v84)", async () => {
    // сервер отдаёт имя схемы с пометкой ссылки и источник с сокращениями —
    // раньше оба попадали на экран как есть
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({
      fastening_scheme: {
        scheme_id: "FS-3",
        name: "схема шпал (гл. 2 §3.1.1)",
        source: "ЦМ-943 гл. 11 пп. 2.1 (плотная укладка от торцов)",
        applicability: {},
      },
    }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/схема шпал/)).toBeInTheDocument());
    const line = screen.getByText((c) => c.includes("схема шпал") && c.includes("плотная укладка"));
    expect(line.textContent).toContain("схема шпал (глава 2 пункт 3.1.1)");
    expect(line.textContent).toContain("ЦМ-943 глава 11 пункты 2.1");
    expect(line.textContent).not.toMatch(/§/);
    expect(line.textContent).not.toMatch(/гл\./);
    // точное значение сервера остаётся в подсказке строки
    expect(line.getAttribute("title")).toContain("гл. 2 §3.1.1");
  });

  it("схема с применимостью — условия словами, без служебных ключей", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({
      fastening_scheme: {
        scheme_id: "FS-1",
        name: "Упорный брусок",
        source: "гл. 11 п. 3.4",
        applicability: { wagon_type: "covered", one_layer: true, door_center: false, cargo: "box" },
      },
    }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/Применимость:/)).toBeInTheDocument());
    const text = screen.getByText(/Применимость:/).textContent ?? "";
    expect(text).toContain("вид вагона: крытый");
    expect(text).toContain("один ярус: да");
    expect(text).toContain("дверь посередине борта: нет");
    expect(text).toContain("вид груза");
    // служебные ключи и виды вагонов сервера не показываем
    expect(text).not.toContain("wagon_type");
    expect(text).not.toContain("covered");
    expect(text).not.toContain("one_layer");
  });

  it("неизвестное условие применимости не выдумываем — как пришло с сервера", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({
      fastening_scheme: {
        scheme_id: "FS-2",
        name: "Распорная рама",
        source: "гл. 11 п. 3.2",
        applicability: { max_mass_t: 40 },
      },
    }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/max_mass_t: 40/)).toBeInTheDocument());
  });

  it("оценка вывода без note — прочерк", async () => {
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({
      withdrawal_estimate: { service_life_years: 40, production_status: "withdrawn" },
    }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() => expect(screen.getByText(/Оценка вывода:/)).toBeInTheDocument());
    expect(screen.getByText("Оценка вывода: —")).toBeInTheDocument();
  });

  it("статус выпуска — из общего словаря панели, без выдумывания факта", async () => {
    // «discontinued» — код контракта, «withdrawn» вне контракта: неизвестный код
    // называем нерасшифрованным (сервер его прислал — это не пробел данных),
    // а не угадываем и не выдаём за «нет данных»
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({ production_status: "discontinued" }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() =>
      expect(screen.getByText("Статус выпуска: снят с производства")).toBeInTheDocument(),
    );
    vi.mocked(api.normsForWagon).mockResolvedValue(NORMS({ production_status: "withdrawn" }));
    render(<NormsPanel wagonId="11-217" kind="box" />);
    await waitFor(() =>
      expect(screen.getByText("Статус выпуска: статус выпуска не расшифрован (withdrawn)")).toBeInTheDocument(),
    );
  });
});
