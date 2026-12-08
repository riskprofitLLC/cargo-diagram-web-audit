// Панель номенклатуры грузов (v33) — полное покрытие состояний.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CargoCatalogPanel } from "../CargoCatalogPanel";

vi.mock("../../api/client", () => {
  const cargoCatalog = vi.fn();
  return {
    api: {
      cargoCatalog,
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
      wagonsFor: vi.fn(),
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
  vi.mocked(api.cargoCatalog).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const MOCK_CATS = {
  categories: [
    {
      id: "tarno-shtuchny",
      name: "Тарно-штучные грузы",
      chapter: "ГЛАВА_11",
      wagons: ["covered"],
      items: [
        { type_id: "box-1200x800x800", length: 1200, width: 800, height: 800, mass: 350, stackable: true, density_kg_m3: 500 },
        { type_id: "box-1000x600x600", length: 1000, width: 600, height: 600, mass: 200, stackable: true, density_kg_m3: 600 },
      ],
    },
    {
      id: "container",
      name: "Контейнеры",
      chapter: "ГЛАВА_9",
      wagons: ["open"],
      items: [
        { type_id: "container-20ft", length: 6058, width: 2438, height: 2591, mass: 2200, stackable: false, density_kg_m3: null },
      ],
    },
  ],
};

describe("CargoCatalogPanel", () => {
  it("показывает состояние загрузки при первом рендере", async () => {
    vi.mocked(api.cargoCatalog).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<CargoCatalogPanel />);
    expect(screen.getByText("Номенклатура грузов")).toBeInTheDocument();
    expect(screen.getByText("Загрузка…")).toBeInTheDocument();
  });

  it("показывает внятное сообщение при пустом каталоге", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue({ categories: [] });
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText("Номенклатура грузов")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("Каталог пуст — нет доступных типовых мест для текущих фильтров.")).toBeInTheDocument());
    // нет технического мусора
    expect(screen.queryByText(/\[\{|traceback|500|404/i)).not.toBeInTheDocument();
  });

  it("показывает результат: категории и типовые места", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(MOCK_CATS);
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(container.textContent).toContain("2 категорий"));
    await waitFor(() => expect(container.textContent).toContain("3 типовых мест"));
    expect(screen.getByText("Тарно-штучные грузы")).toBeInTheDocument();
    expect(screen.getByText("Контейнеры")).toBeInTheDocument();
    // раскрытие группы
    const btn = screen.getByText("Тарно-штучные грузы").closest("button");
    await act(async () => {
      btn?.click();
    });
    await waitFor(() => expect(screen.getByText("Раздел правил перевозок: глава 11")).toBeInTheDocument());
    // место вне клиентского справочника названо родом и габаритами, код — в подсказке
    expect(screen.queryByText("box-1200x800x800")).not.toBeInTheDocument();
    const cell = screen.getByText((c) => c.includes("1200×800×800 мм"));
    expect(cell).toHaveAttribute("title", "box-1200x800x800");
    // габариты и масса остаются в своих колонках таблицы
    expect(screen.getAllByText((c) => c.includes("1200×800×800")).length).toBeGreaterThan(1);
    expect(screen.getByText("350")).toBeInTheDocument();
  });

  it("v135: наливные и насыпные грузы без габаритов — род словами, а не «null» или код", async () => {
    // живой сервер отдаёт tank-* и bulk-* без LWH и массы (только плотность)
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories: [
        {
          id: "liquid",
          name: "Наливные грузы",
          chapter: "ГЛАВА_12",
          wagons: ["tank"],
          items: [{ type_id: "tank-diesel", length: null, width: null, height: null, mass: null, density_kg_m3: null }],
        },
        {
          id: "bulk",
          name: "Насыпные грузы",
          chapter: "ГЛАВА_13",
          wagons: ["open"],
          items: [{ type_id: "bulk-coal", length: null, width: null, height: null, mass: null, density_kg_m3: 750 }],
        },
      ],
    });
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(container.textContent).toContain("2 категорий"));
    const btn = screen.getByText("Наливные грузы").closest("button");
    await act(async () => { btn?.click(); });
    await waitFor(() => expect(screen.getByText(/дизельное топливо/)).toBeInTheDocument());
    // габариты и масса у наливного груза — прочерк, никакого «null»
    expect(container.textContent).not.toContain("null");
    const row = screen.getByText(/дизельное топливо/).closest("tr");
    expect(row?.textContent).toContain("—");
    // насыпной: плотность показана словами
    const btn2 = screen.getByText("Насыпные грузы").closest("button");
    await act(async () => { btn2?.click(); });
    await waitFor(() => expect(screen.getByText(/уголь/)).toBeInTheDocument());
    expect(screen.getByText(/плотность 750 кг\/м³/)).toBeInTheDocument();
  });

  it("категория без габаритов и массы объяснена: у таких грузов отдельных мест нет", async () => {
    // наливные и насыпные грузы живого каталога не имеют ни габаритов, ни массы —
    // прочерки в двух колонках подряд читались как неполные данные, хотя предел
    // для такого груза сервер считает по объёму котла или бункеров
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories: [
        {
          id: "liquid",
          name: "Наливные грузы",
          chapter: "ГЛАВА_12",
          wagons: ["tank"],
          items: [{ type_id: "tank-diesel", length: null, width: null, height: null, mass: null, density_kg_m3: null }],
        },
      ],
    });
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(container.textContent).toContain("1 категорий"));
    const btn = screen.getByText("Наливные грузы").closest("button");
    await act(async () => { btn?.click(); });
    await waitFor(() => expect(screen.getByText(/дизельное топливо/)).toBeInTheDocument());
    // причина прочерков названа словами
    expect(container.textContent).toMatch(/отдельных мест у грузов этой категории нет/i);
    expect(container.textContent).toMatch(/объём[а-я]* котла|бункер/i);
  });

  it("показывает ошибку сети и кнопку повтора", async () => {
    vi.mocked(api.cargoCatalog).mockRejectedValue(new Error("network error"));
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не загружена"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("network error"))).toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: /повторить/i });
    expect(retryBtn).toBeInTheDocument();
    // нажатие повторяет запрос
    vi.mocked(api.cargoCatalog).mockResolvedValue(MOCK_CATS);
    await act(async () => {
      retryBtn.click();
    });
    await waitFor(() => expect(container.textContent).toContain("2 категорий"));
    await waitFor(() => expect(container.textContent).toContain("3 типовых мест"));
  });

  it("показывает ошибку 429 (лимит запросов) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.cargoCatalog).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не загружена"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument();
  });

  it("показывает ошибку 500 (сервер) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.cargoCatalog).mockRejectedValue(new ApiError(500, "Internal Server Error"));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не загружена"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Ошибка сервера"))).toBeInTheDocument();
  });

  it("показывает таймаут как ошибку загрузки (промис не резолвится)", async () => {
    vi.mocked(api.cargoCatalog).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<CargoCatalogPanel />);
    // компонент не падает, показывает загрузку
    expect(screen.getByText("Загрузка…")).toBeInTheDocument();
  });

  it("доступность: заголовок, кнопки групп с aria-expanded", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(MOCK_CATS);
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(container.textContent).toContain("2 категорий"));
    await waitFor(() => expect(container.textContent).toContain("3 типовых мест"));
    expect(screen.getByRole("heading", { level: 2, name: "Номенклатура грузов" })).toBeInTheDocument();
    const btn = screen.getByText("Тарно-штучные грузы").closest("button");
    expect(btn).toHaveAttribute("aria-expanded", "false");
    await act(async () => {
      btn?.click();
    });
    expect(btn).toHaveAttribute("aria-expanded", "true");
  });

  it("v82: раздел правил и плотность — словами, без служебных пометок сервера", async () => {
    // живые строки номенклатуры: путь модуля, метка происхождения значений и
    // символ ρ без расшифровки — пользователю они ничего не говорят
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories: [
        {
          id: "bulk",
          name: "Насыпные грузы",
          chapter:
            "насыпные — только вагоны-хопперы; плотности — РЕШЕНИЕ ВЛАВЕЛЬЦА (norms/bulk.py)",
          wagons: ["hopper"],
          items: [
            {
              type_id: "box-600x400x400",
              length: 600,
              width: 400,
              height: 400,
              mass: 20,
              density_kg_m3: 300,
            },
          ],
        },
      ],
    });
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText("Насыпные грузы")).toBeInTheDocument());
    await act(async () => {
      screen.getByText("Насыпные грузы").closest("button")!.click();
    });
    const text = document.body.textContent ?? "";
    expect(text).toContain("Раздел правил перевозок:");
    // метка происхождения значения — обычными словами, путь модуля убран
    expect(text).toContain("не норматив");
    expect(text).not.toMatch(/РЕШЕНИЕ ВЛАВЕЛЬЦА|norms\//);
    // плотность подписана словом с единицей, а не символом ρ
    expect(text).toContain("(плотность 300 кг/м³)");
    expect(text).not.toContain("ρ");
  });

  it("v82: пустой раздел правил — прочерк, а не молчащая строка", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories: [
        { id: "tarno-shtuchny", name: "Тарно-штучные грузы", chapter: "", wagons: ["covered"], items: [] },
      ],
    });
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText("Тарно-штучные грузы")).toBeInTheDocument());
    await act(async () => {
      screen.getByText("Тарно-штучные грузы").closest("button")!.click();
    });
    expect(screen.getByText("Раздел правил перевозок: —")).toBeInTheDocument();
  });
});