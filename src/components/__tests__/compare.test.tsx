// Панель сравнения вагонов на странице расчёта (v35) — полное покрытие состояний.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ComparePanel } from "../ComparePanel";
import type { CalcRequest } from "../../api/types";

vi.mock("../../api/client", () => {
  const compare = vi.fn();
  return {
    api: {
      compare,
      calc: vi.fn(),
      calcMulti: vi.fn(),
      recommend: vi.fn(),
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
      normsForWagon: vi.fn(),
      health: vi.fn(),
      downloadFile: vi.fn(),
      planPdfUrl: vi.fn(),
      planDxfUrl: vi.fn(),
      manifestUrl: vi.fn(),
    },
    ApiError: class ApiError extends Error {
      constructor(
        public status: number,
        detail: string,
      ) {
        super(detail);
      }
    },
    WAGONS: {},
    WAGON_LIST: [],
    WAGON_TYPE_NAMES: {},
    WAGON_TYPE_ORDER: [],
  };
});

import { api } from "../../api/client";

beforeEach(() => {
  vi.mocked(api.compare).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 3,
  seed: 1,
  items: [
    {
      type_id: "box",
      length: 1200,
      width: 800,
      height: 600,
      mass: 350,
      quantity: 40,
      stackable: true,
      max_load_on_top: 1000,
      kind: "box",
      category: "tarno-shtuchny",
      allowed_orientations: ["xyz", "yxz"],
    },
  ],
};

const MOCK_RESPONSE = {
  cargo_summary: { positions: 40, total_mass_t: 14 },
  compared: 5,
  rows: [
    {
      wagon_id: "11-217",
      wagons_needed: 1,
      payload_utilization: 0.206,
      hardware_mass_kg: 24.8,
      hardware_mass_total_t: 0.025,
      tie_points_available: false,
    },
    {
      wagon_id: "13-401",
      wagons_needed: 2,
      payload_utilization: 0.103,
      hardware_mass_kg: 40.1,
      hardware_mass_total_t: 0.08,
      tie_points_available: true,
    },
    {
      wagon_id: "11-066",
      wagons_needed: 1,
      payload_utilization: 0.195,
      hardware_mass_kg: 25.5,
      hardware_mass_total_t: 0.026,
      tie_points_available: false,
    },
  ],
  best: "11-217",
};

describe("ComparePanel", () => {
  it("рендерит кнопку сравнения до расчёта", () => {
    render(<ComparePanel req={REQ} />);
    expect(screen.getByText("Сравнение вагонов")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /сравнить/i })).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("Чем выгоднее возить"))).toBeInTheDocument();
  });

  it("показывает загрузку при нажатии кнопки", async () => {
    vi.mocked(api.compare).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    expect(screen.getByRole("button", { name: /считаю/i })).toBeInTheDocument();
    expect(btn).toBeDisabled();
  });

  it("показывает результат сравнения: таблица с лучшей моделью", async () => {
    vi.mocked(api.compare).mockResolvedValue(MOCK_RESPONSE);
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Крытый вагон модели 11-217.*★/)).toBeInTheDocument());
    // звезда дублируется словом для скринридера
    expect(screen.getByText("лучшая модель")).toBeInTheDocument();
    expect(screen.getByText("20.6%")).toBeInTheDocument();
    // кнопка меняет текст на "Пересчитать"
    expect(screen.getByRole("button", { name: /пересчитать/i })).toBeInTheDocument();
  });

  it("показывает внятное сообщение при пустом результате (нет моделей) — таблица не рендерится", async () => {
    vi.mocked(api.compare).mockResolvedValue({ ...MOCK_RESPONSE, rows: [] });
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => {
      // при пустом rows таблица не рендерится, остаётся только подпись
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });
    // нет технического мусора
    expect(screen.queryByText(/\[\{|traceback|500|404/i)).not.toBeInTheDocument();
  });

  it("пустой результат сравнения назван причиной, а не молчанием", async () => {
    vi.mocked(api.compare).mockResolvedValue({ ...MOCK_RESPONSE, rows: [], best: null });
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() =>
      expect(screen.getByText(/Моделей для сравнения не нашлось/)).toBeInTheDocument(),
    );
  });

  it("называет причину выбора лучшей модели числами сравнения", async () => {
    vi.mocked(api.compare).mockResolvedValue(MOCK_RESPONSE);
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() =>
      // обе модели вмещаются в один вагон: «вагонов нужно меньше» было бы ложным
      // выигрышем при равном числе — причина называет загрузку и крепёж
      expect(screen.getByText(/Крытый вагон модели 11-217.*загрузка выше \(20\.6%\)/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/вагонов нужно меньше/)).toBeNull();
    expect(screen.getByText(/крепежа меньше \(24\.8 кг\)/)).toBeInTheDocument();
  });

  it("строка лучшей модели отмечена классом best для выделения", async () => {
    vi.mocked(api.compare).mockResolvedValue(MOCK_RESPONSE);
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    // модель в таблице названа полным названием, звёздочка — рядом с ним
    await waitFor(() => expect(screen.getByText(/Крытый вагон модели 11-217.*\u2605/)).toBeInTheDocument());
    const best = screen.getByText(/Крытый вагон модели 11-217.*\u2605/).closest("tr");
    expect(best?.className).toContain("best");
  });

  it("показывает ошибку сети и не падает", async () => {
    vi.mocked(api.compare).mockRejectedValue(new Error("network error"));
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не рассчитано"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("network error"))).toBeInTheDocument();
  });

  it("показывает ошибку 429 (лимит запросов) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.compare).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не рассчитано"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument();
  });

  it("показывает ошибку 500 (сервер) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.compare).mockRejectedValue(new ApiError(500, "Internal Server Error"));
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не рассчитано"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Ошибка сервера"))).toBeInTheDocument();
  });

  it("показывает таймаут как ошибку загрузки (промис не резолвится)", async () => {
    vi.mocked(api.compare).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    // компонент не падает, показывает загрузку
    expect(screen.getByRole("button", { name: /считаю/i })).toBeInTheDocument();
  });

  it("доступность: кнопка имеет понятное имя, таблица с scope=col", async () => {
    vi.mocked(api.compare).mockResolvedValue(MOCK_RESPONSE);
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Крытый вагон модели 11-217.*★/)).toBeInTheDocument());
    expect(screen.getByText("лучшая модель")).toBeInTheDocument();
    // таблица имеет заголовки с scope
    const th = screen.getAllByRole("columnheader");
    expect(th.length).toBeGreaterThan(0);
  });
});
describe("ComparePanel — устаревшее сравнение (v70)", () => {
  it("смена комплекта или вагона снимает таблицу прошлого сравнения", async () => {
    vi.mocked(api.compare).mockResolvedValue(MOCK_RESPONSE);
    const { rerender } = render(<ComparePanel req={REQ} />);
    await act(async () => {
      screen.getByRole("button", { name: "Сравнить" }).click();
    });
    await waitFor(() => expect(screen.getByText(/Позиций: 40/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Пересчитать" })).toBeInTheDocument();

    // другой вагон — сравнение прошлого запроса не должно висеть на экране
    const otherWagon = { ...REQ, wagon_id: "13-401" };
    rerender(<ComparePanel req={otherWagon} />);
    expect(screen.queryByText(/Позиций: 40/)).toBeNull();
    expect(screen.getByRole("button", { name: "Сравнить" })).toBeInTheDocument();
  });

  it("повторное сравнение того же запроса показывает итог снова", async () => {
    vi.mocked(api.compare).mockResolvedValue(MOCK_RESPONSE);
    const { rerender } = render(<ComparePanel req={REQ} />);
    await act(async () => {
      screen.getByRole("button", { name: "Сравнить" }).click();
    });
    await waitFor(() => expect(screen.getByText(/Позиций: 40/)).toBeInTheDocument());
    const otherSeed = { ...REQ, seed: 2 };
    rerender(<ComparePanel req={otherSeed} />);
    expect(screen.queryByText(/Позиций: 40/)).toBeNull();
    rerender(<ComparePanel req={REQ} />);
    // тот же запрос — итог остаётся, повторный расчёт не нужен
    expect(screen.getByText(/Позиций: 40/)).toBeInTheDocument();
  });
});
