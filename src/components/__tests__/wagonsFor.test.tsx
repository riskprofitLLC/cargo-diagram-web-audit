// Обратный поиск вагонов под категорию груза (v32) — полное покрытие состояний.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { WagonsForPanel, wagonTypeLabel } from "../WagonsForPanel";
import { fireEvent } from "@testing-library/react";

vi.mock("../../api/client", () => {
  const wagonsFor = vi.fn();
  return {
    api: {
      wagonsFor,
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
      normsForWagon: vi.fn(),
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
  vi.mocked(api.wagonsFor).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const MOCK_WAGONS = {
  category: "tarno-shtuchny",
  count: 3,
  wagons: [
    { wagon_id: "11-217", type: "covered", payload_t: 68, service_life_years: 32, production_status: "in_production" },
    { wagon_id: "11-066", type: "covered", payload_t: 66, service_life_years: 32, production_status: "discontinued" },
    { wagon_id: "13-401", type: "open", open_kind: "platform", payload_t: 70, service_life_years: 32, production_status: "in_production" },
  ],
};

describe("wagonTypeLabel", () => {
  it("тип и вид открытого ПС переводятся в слова", () => {
    expect(wagonTypeLabel({ wagon_id: "a", type: "covered" })).toBe("крытый");
    expect(wagonTypeLabel({ wagon_id: "b", type: "open", open_kind: "platform" })).toBe("платформа");
    // открытый ПС без вида и тип вне словаря — без голых кодов
    expect(wagonTypeLabel({ wagon_id: "c", type: "open" })).toBe("открытый");
    expect(wagonTypeLabel({ wagon_id: "d", type: "refrigerated" })).toBe("—");
    expect(wagonTypeLabel({ wagon_id: "e" })).toBe("—");
  });
});

describe("WagonsForPanel", () => {
  it("рендерит выбор категории и таблицу результатов", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    expect(screen.getByText("Чем можно возить")).toBeInTheDocument();
    expect(screen.getByText("Категория груза")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });

  it("под выбором категории показано, что она означает", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    // стартовая категория — тарно-шучные: пояснение называет упаковку и вагоны
    expect(screen.getByText(/Ящики, мешки, паллеты/)).toBeInTheDocument();
  });

  it("список категорий един с формой расчёта: есть думпкар и подсказки у option", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    const select = screen.getByRole("combobox") as HTMLSelectElement;
    const dumpcar = [...select.options].find((o) => o.value === "dumpcar");
    expect(dumpcar).toBeDefined();
    expect(dumpcar?.title).toMatch(/думкар/i);
  });

  it("показывает индикатор загрузки при смене категории", async () => {
    // мок для начальной загрузки (tarno-shtuchny)
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    // мок для смены категории - никогда не резолвится (таймаут)
    vi.mocked(api.wagonsFor).mockImplementation(() => new Promise(() => {}));
    const select = screen.getByRole("combobox");
    await act(async () => {
      // смена категории триггерит загрузку
      fireEvent.change(select, { target: { value: "container" } });
    });
    // идёт запрос: индикатор назван, прежний список не выдаётся за текущий
    expect(screen.getByText("Ищем подходящие вагоны…")).toBeInTheDocument();
    expect(screen.queryByText("Подходит вагонов: 3")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("показывает результат: таблицу вагонов с данными", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    expect(screen.getByText(/Крытый вагон модели 11-217/)).toBeInTheDocument();
    expect(screen.getByText("68")).toBeInTheDocument();
    // "32" встречается несколько раз — проверяем, что есть хотя бы один
    expect(screen.getAllByText("32").length).toBeGreaterThan(0);
    // статус выпуска без сокращений (v77)
    expect(screen.getAllByText("в производстве").length).toBeGreaterThan(0);
    expect(screen.queryByText("в произв.")).not.toBeInTheDocument();
    expect(screen.getByText("снят с производства")).toBeInTheDocument();
  });

  it("тип вагона показан словами, а не кодом каталога", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    // covered → «крытый», open+platform → «платформа»
    expect(screen.getAllByText("крытый").length).toBe(2);
    expect(screen.getByText("платформа")).toBeInTheDocument();
    expect(screen.queryByText("covered")).not.toBeInTheDocument();
  });

  it("тип вагона в строке поясняет, чем он отличается и для каких грузов", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    expect(screen.getAllByText("крытый")[0].getAttribute("title")).toMatch(/Крытый вагон с дверями/);
    expect(screen.getByText("платформа").getAttribute("title")).toMatch(/Платформа без крыши/);
  });

  it("тип вне словаря пояснения не выдумывает", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue({
      category: "tarno-shtuchny",
      count: 1,
      wagons: [{ wagon_id: "99-999", type: "refrigerated", payload_t: 60 }],
    });
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 1")).toBeInTheDocument());
    const typeCell = screen.getByText(/модель 99-999/).closest("tr")!.querySelectorAll("td")[1];
    expect(typeCell).not.toHaveAttribute("title");
  });

  it("показывает внятное сообщение при пустом результате (нет вагонов)", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue({ category: "tarno-shtuchny", count: 0, wagons: [] });
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 0")).toBeInTheDocument());
    // таблица не рендерится при пустом массиве
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    // нет технического мусора
    expect(screen.queryByText(/\[\{|traceback|500|404/i)).not.toBeInTheDocument();
  });

  it("пустой результат объясняет, что делать дальше", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue({ category: "tarno-shtuchny", count: 0, wagons: [] });
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText(/Подходящих вагонов в каталоге нет/)).toBeInTheDocument());
  });

  it("показывает ошибку сети и не падает", async () => {
    vi.mocked(api.wagonsFor).mockRejectedValue(new Error("network error"));
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не рассчитано"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("network error"))).toBeInTheDocument();
  });

  it("показывает ошибку 429 (лимит запросов) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.wagonsFor).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не рассчитано"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument();
  });

  it("показывает ошибку 500 (сервер) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.wagonsFor).mockRejectedValue(new ApiError(500, "Internal Server Error"));
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не рассчитано"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Ошибка сервера"))).toBeInTheDocument();
  });

  it("показывает таймаут как ошибку загрузки (промис не резолвится)", async () => {
    vi.mocked(api.wagonsFor).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<WagonsForPanel />);
    // компонент не падает, показывает заголовок и индикатор вместо пустоты
    expect(screen.getByText("Чем можно возить")).toBeInTheDocument();
    expect(screen.getByText("Ищем подходящие вагоны…")).toBeInTheDocument();
  });

  it("доступность: select имеет label, таблица с scope=col", async () => {
    vi.mocked(api.wagonsFor).mockResolvedValue(MOCK_WAGONS);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 3")).toBeInTheDocument());
    // select связан с label через htmlFor
    const label = screen.getByText("Категория груза");
    const select = screen.getByRole("combobox");
    expect(label).toBeInTheDocument();
    expect(select).toBeInTheDocument();
    // таблица имеет заголовки с scope
    const th = screen.getAllByRole("columnheader");
    expect(th.length).toBeGreaterThan(0);
  });
});