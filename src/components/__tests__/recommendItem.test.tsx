// Панель рекомендации по типовому месту номенклатуры (v36).
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { RecommendItemPanel } from "../RecommendItemPanel";

vi.mock("../../api/client", () => {
  const cargoCatalog = vi.fn();
  const recommendItem = vi.fn();
  return {
    api: {
      cargoCatalog,
      recommendItem,
      calc: vi.fn(),
      calcMulti: vi.fn(),
      manifest: vi.fn(),
      wagons: vi.fn(),
      wagon: vi.fn(),
      schemes: vi.fn(),
      catalog: vi.fn(),
      modelCard: vi.fn(),
      fasteningSchemes: vi.fn(),
      wagonsFor: vi.fn(),
      normsForWagon: vi.fn(),
      health: vi.fn(),
      downloadFile: vi.fn(),
      planPdfUrl: vi.fn(),
      planDxfUrl: vi.fn(),
      manifestUrl: vi.fn(),
      recommend: vi.fn(),
      compare: vi.fn(),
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
  vi.mocked(api.cargoCatalog).mockReset();
  vi.mocked(api.recommendItem).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const CATALOG_RESPONSE = {
  doc: "test",
  updated: "2024-01-01",
  gauge_mm: 1520,
  categories: [
    {
      // группа каталога названа родом груза — как отвечает /v1/catalog/cargo
      id: "tarno-shtuchny",
      name: "Тарно-штучные грузы",
      chapter: "гл. 11",
      items: [
        { type_id: "box-1", length: 1200, width: 800, height: 600, mass: 350, quantity: 10 },
        { type_id: "box-2", length: 1000, width: 600, height: 500, mass: 200, quantity: 20 },
      ],
    },
  ],
  wagons: [],
};

const RECOMMEND_RESPONSE = {
  type_id: "box-1",
  category: "tarno-shtuchny",
  note: "Рекомендация рассчитана для типового места",
  recommended_wagon_id: "11-217",
  wagons: [
    {
      wagon_id: "11-217",
      name: "Крытый вагон",
      wagons_needed: 1,
      payload_utilization: 0.25,
      norm_chapters: ["гл. 11"],
      service_life_years: 32,
      production_status: "in_production",
      production_since: 1984,
    },
    {
      wagon_id: "11-066",
      name: "Крытый вагон 11-066",
      wagons_needed: 1,
      payload_utilization: 0.22,
      norm_chapters: ["гл. 11"],
      service_life_years: 32,
      production_status: "discontinued",
      production_since: 1975,
    },
  ],
};

describe("RecommendItemPanel: промышленный ПС", () => {
  it("промышленный вагон помечен — он не для магистральной сети 1520 мм", async () => {
    // сервер присылает флаг industrial (norms/recommend.py v35); панель молча о
    // нём — промышленный ПС выглядел равноправным вариантом для магистральной перевозки
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue({
      ...RECOMMEND_RESPONSE,
      wagons: [
        RECOMMEND_RESPONSE.wagons[0],
        { ...RECOMMEND_RESPONSE.wagons[1], wagon_id: "999-999", name: "Открытая платформа для техники модели 999-999", industrial: true },
      ],
    });
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByRole("button", { name: /порекомендовать/i })).toBeEnabled());
    await act(async () => {
      screen.getByRole("button", { name: /порекомендовать/i }).click();
    });
    await waitFor(() => expect(screen.getByText(/Допустимых моделей/)).toBeInTheDocument());
    const item = screen.getByText(/999-999 \(техника\)/).closest("li");
    expect(item?.textContent).toMatch(/промышленный ПС/);
  });
});

describe("RecommendItemPanel", () => {
  it("показывает загрузку номенклатуры", () => {
    vi.mocked(api.cargoCatalog).mockImplementation(() => new Promise(() => {}));
    render(<RecommendItemPanel />);
    expect(screen.getByText("Загрузка номенклатуры…")).toBeInTheDocument();
  });

  it("показывает ошибку загрузки номенклатуры", async () => {
    vi.mocked(api.cargoCatalog).mockRejectedValue(new Error("network error"));
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Не удалось загрузить номенклатуру/)).toBeInTheDocument());
  });

  it("показывает пустую номенклатуру", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue({ ...CATALOG_RESPONSE, categories: [] });
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Номенклатура пуста/)).toBeInTheDocument());
  });

  it("подпись типового места вне справочника называет род груза (приёмка блока ввода)", async () => {
    // приёмка: позиция номенклатуры вне клиентского справочника подписывалась
    // одними габаритами («1200×800×600 мм, 350 кг») — по такому списку не
    // понять, что за груз. Род берём из группы каталога.
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      ...CATALOG_RESPONSE,
      categories: [
        {
          id: "tarno-shtuchny",
          name: "Тарно-штучные грузы",
          items: [{ type_id: "box-1", length: 1200, width: 800, height: 600, mass: 350 }],
        },
      ],
    });
   render(<RecommendItemPanel />);
   await waitFor(() => expect(screen.getByText(/Типовое место/)).toBeInTheDocument());
   const option = screen.getByRole("option", { name: /box-1|Тарно-штучные/ }) as HTMLOptionElement;
   // род назван словом, габариты и масса остались, кода в тексте нет
   expect(option.textContent).toContain("Тарно-штучные грузы");
   expect(option.textContent).toContain("1200×800×600 мм");
   expect(option.textContent).toContain("350 кг");
   expect(option.textContent).not.toContain("box-1");
  });

  it("рендерит выбор типового места и количества после загрузки", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Типовое место/)).toBeInTheDocument());
    expect(screen.getByText(/Количество/)).toBeInTheDocument();
    expect(screen.getByText(/ручной ввод габаритов не нужен/)).toBeInTheDocument();
    const select = screen.getByLabelText(/типовое место/i);
    expect(select).toHaveValue("box-1");
    const quantityInput = screen.getByLabelText(/количество/i);
    expect(quantityInput).toHaveValue(10);
  });

  it("показывает загрузку рекомендации при нажатии", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockImplementation(() => new Promise(() => {}));
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText("Типовое место")).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    expect(screen.getByRole("button", { name: /считаю/i })).toBeInTheDocument();
    expect(btn).toBeDisabled();
  });

  it("показывает результат рекомендации с предупреждением о снятой модели", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue(RECOMMEND_RESPONSE);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Типовое место/)).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Рекомендованный вагон/)).toBeInTheDocument());
    const wagonText = screen.getByText(/Рекомендованный вагон/);
    // модель названа человеческим названием, точный идентификатор — в подсказке
    expect(wagonText).toHaveTextContent("11-217 (ящики, мешки, паллеты)");
    expect(screen.getByTitle("11-217")).toBeInTheDocument();
    expect(screen.getByText(/снятые с производства/)).toBeInTheDocument();
    // статус выпуска не сливается с процентом загрузки: «12.5%,в производстве»
    expect(
      screen.getByText(/25\.0% грузоподъёмности, разделы правил: глава 11 в производстве с 1984/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/%,в производстве/)).toBeNull();
    expect(screen.getByText(/снят с производства/)).toBeInTheDocument();
  });

  it("не выдумывает главу ТУ, если сервер её не прислал (налив/насыпь)", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue({
      ...RECOMMEND_RESPONSE,
      wagons: [{ wagon_id: "11-217", wagons_needed: 1, payload_utilization: 0.25 }],
    });
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Типовое место/)).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Рекомендованный вагон/)).toBeInTheDocument());
    expect(screen.queryByText(/глава ТУ|разделы правил/)).toBeNull();
    expect(screen.getByText(/25\.0% грузоподъёмности нет данных/)).toBeInTheDocument();
  });

  it("показывает ошибку рекомендации", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockRejectedValue(new Error("network error"));
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText("Типовое место")).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Не рассчитано/)).toBeInTheDocument());
    expect(screen.getByText(/network error/)).toBeInTheDocument();
  });

  it("показывает ошибку 429 внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText("Типовое место")).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Слишком много запросов/)).toBeInTheDocument());
  });

  it("показывает сообщение когда подходящих вагонов нет", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue({
      ...RECOMMEND_RESPONSE,
      recommended_wagon_id: null,
      wagons: [],
      error: undefined,
    });
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText("Типовое место")).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText("Подходящих вагонов не найдено.")).toBeInTheDocument());
  });

  it("показывает причину рекомендации из чисел сравнения", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue(RECOMMEND_RESPONSE);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Типовое место/)).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Рекомендованный вагон/)).toBeInTheDocument());
    // причина — из таблицы допустимых моделей, без общих фраз
    expect(
      screen.getByText(/Рекомендуем 11-217 \(ящики, мешки, паллеты\): .*загрузка выше \(25\.0%\)/),
    ).toBeInTheDocument();
  });

  it("сервер без списка вагонов — рекомендация показана, причина не выдумывается", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue({
      ...RECOMMEND_RESPONSE,
      wagons: undefined,
    } as unknown as Awaited<ReturnType<typeof api.recommendItem>>);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText(/Типовое место/)).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText(/Рекомендованный вагон/)).toBeInTheDocument());
    expect(screen.queryByText(/Рекомендуем/)).toBeNull();
  });

  it("показывает note из ответа сервера", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG_RESPONSE);
    vi.mocked(api.recommendItem).mockResolvedValue({ ...RECOMMEND_RESPONSE, note: "Проверьте массу груза" });
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByText("Типовое место")).toBeInTheDocument());
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => {
      btn.click();
    });
    await waitFor(() => expect(screen.getByText("Проверьте массу груза")).toBeInTheDocument());
  });
});
describe("RecommendItemPanel — типовое место названием (v80)", () => {
  it("вариант номенклатуры подписан названием из справочника, код — в подсказке", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories: [
        { id: "tarno-shtuchny", items: [{ type_id: "box-600x400x400", length: 600, mass: 20 }] },
      ],
    } as unknown as Awaited<ReturnType<typeof api.cargoCatalog>>);
    render(<RecommendItemPanel />);
    const option = await screen.findByRole("option", { name: /Ящик 600×400×400/ });
    // код типа остаётся значением и подсказкой — по нему сервер находит типоразмер
    expect(option).toHaveValue("box-600x400x400");
    expect(option).toHaveAttribute("title", "код типа в системе: box-600x400x400");
  });
});

describe("RecommendItemPanel — повторный монтаж в StrictMode (v70)", () => {
  it("номенклатура загружается после двойного запуска эффекта", async () => {
    // в dev панель обёрнута в StrictMode: эффект выполняется дважды, и панель
    // с флагом mounted без сброса навсегда оставалась в «Загрузка номенклатуры…»
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories: [{ id: "tarno-shtuchny", items: [{ type_id: "box-600x400x400", length: 600, mass: 20 }] }],
    } as unknown as Awaited<ReturnType<typeof api.cargoCatalog>>);
    render(
      <React.StrictMode>
        <RecommendItemPanel />
      </React.StrictMode>,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Порекомендовать" })).toBeInTheDocument());
  });
});
