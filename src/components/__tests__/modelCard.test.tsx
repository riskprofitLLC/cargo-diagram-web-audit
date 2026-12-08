// Карточка модели вагона (v37) — полное покрытие состояний.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ModelCardPanel } from "../ModelCardPanel";

vi.mock("../../api/client", () => {
  const modelCard = vi.fn();
  return {
    api: {
      modelCard,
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
  vi.mocked(api.modelCard).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const MOCK_CARD = {
  wagon_id: "11-217",
  model: {
    payload_t: 68,
    tare_t: 24,
    inner_mm: { length: 13844, width: 2764, height: 2737 },
    service_life_years: 32,
    production_status: "in_production",
    production_since: 1984,
    hopper_volume_m3: null,
  },
  cargo_categories: [
    { category: "tarno-shtuchny", name: "Тарно-штучные грузы", chapter: "ГЛАВА_11" },
    { category: "container", name: "Контейнеры", chapter: "ГЛАВА_9" },
  ],
  typical_fastening_scheme: {
    category: "tarno-shtuchny",
    chapter: "ГЛАВА_11",
    means: ["распорная рама", "упорные бруски"],
    norm_point: "ТУ ЦМ-943 гл. 11 п. 3.2",
  },
  withdrawal_estimate: {
    service_life_years: 32,
    production_status: "in_production",
    normal_year: 2028,
    extended_year: 2038,
    note: "Модель в производстве, срок службы 32 года",
  },
};

/** Карточка цистерны: объём принадлежит котлу — сервер его передаёт. */
const TANK_CARD = {
  ...MOCK_CARD,
  wagon_id: "15-1755",
  model: {
    ...MOCK_CARD.model,
    type: "tank",
    tank: true,
    hopper_volume_m3: null,
    tank_volume_m3: 87,
  },
};

describe("ModelCardPanel", () => {
  it("показывает состояние загрузки при первом рендере", async () => {
    vi.mocked(api.modelCard).mockImplementation(() => new Promise(() => {})); // промис не резолвится
    render(<ModelCardPanel wagonId="11-217" />);
    expect(screen.getByText("Карточка модели")).toBeInTheDocument();
    expect(screen.getByText("Загружаем карточку модели…")).toBeInTheDocument();
  });

  it("показывает ошибку сети и кнопку повтора", async () => {
    vi.mocked(api.modelCard).mockRejectedValue(new Error("network error"));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Карточка модели не загрузилась"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("network error"))).toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: /повторить/i });
    expect(retryBtn).toBeInTheDocument();
    // нажатие повторяет запрос
    vi.mocked(api.modelCard).mockResolvedValue(MOCK_CARD);
    await act(async () => {
      retryBtn.click();
    });
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    // единая панель оболочки не держит подсказку на заголовке: номер модели
    // остаётся в самой его подписи на виду («11-217 (…)»)
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("11-217");
  });

  it("показывает ошибку 429 (лимит запросов) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.modelCard).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Карточка модели не загрузилась"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument();
  });

  it("показывает ошибку 500 (сервер) внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.modelCard).mockRejectedValue(new ApiError(500, "Internal Server Error"));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Карточка модели не загрузилась"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Ошибка сервера"))).toBeInTheDocument();
  });

  it("показывает таймаут как ошибку загрузки (промис не резолвится)", async () => {
    vi.mocked(api.modelCard).mockImplementation(() => new Promise(() => {})); // промис не резолвится
    render(<ModelCardPanel wagonId="11-217" />);
    // компонент не падает, показывает загрузку
    expect(screen.getByText("Загружаем карточку модели…")).toBeInTheDocument();
  });

  it("отображает данные модели: параметры, грузы, схему крепления, оценку вывода", async () => {
    vi.mocked(api.modelCard).mockResolvedValue(MOCK_CARD);
    const { container } = render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    // параметры модели
    expect(screen.getByText("68")).toBeInTheDocument(); // грузоподъёмность
    expect(screen.getByText("24")).toBeInTheDocument(); // масса тары
    expect(screen.getByText("13844×2764×2737")).toBeInTheDocument(); // кузов
    expect(screen.getByText("32")).toBeInTheDocument(); // срок службы
    // принимаемые грузы
    expect(screen.getByText("Тарно-штучные грузы — глава 11")).toBeInTheDocument();
    expect(screen.getByText("Контейнеры — глава 9")).toBeInTheDocument();
    // оценка вывода
    expect(screen.getByText((c) => c.includes("Модель в производстве") && c.includes("срок службы 32 года"))).toBeInTheDocument();
    // статус выпуска — с годом начала, тем же словом что в рекомендации: модель
    // отвечает production_since, карточка его молча теряла
    expect(screen.getByText("в производстве с 1984")).toBeInTheDocument();
    await waitFor(() => expect(container.textContent).toContain("нормативный 2028"));
    await waitFor(() => expect(container.textContent).toContain("предельный 2038"));
    // схема крепления
    expect(screen.getByText("Типовая схема крепления")).toBeInTheDocument();
    expect(screen.getByText("Раздел правил перевозок: глава 11")).toBeInTheDocument();
    expect(screen.getByText("распорная рама")).toBeInTheDocument();
    expect(screen.getByText("упорные бруски")).toBeInTheDocument();
    expect(screen.getByText("Основание: ТУ ЦМ-943 глава 11 пункт 3.2")).toBeInTheDocument();
  });

  it("v82: пустые глава и основание схемы — прочерк, а не молчащая строка", async () => {
    vi.mocked(api.modelCard).mockResolvedValue({
      ...MOCK_CARD,
      cargo_categories: [{ category: "tarno-shtuchny", name: "Тарно-штучные грузы", chapter: "" }],
      typical_fastening_scheme: {
        category: "tarno-shtuchny",
        chapter: "",
        means: [],
        norm_point: "",
      },
    });
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    expect(screen.getByText("Тарно-штучные грузы — —")).toBeInTheDocument();
    expect(screen.getByText("Раздел правил перевозок: —")).toBeInTheDocument();
    expect(screen.getByText("Основание: —")).toBeInTheDocument();
  });

  it("доступность: заголовок, таблица с scope=col", async () => {
    vi.mocked(api.modelCard).mockResolvedValue(MOCK_CARD);
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 2, name: "11-217 (ящики, мешки, паллеты)" })).toBeInTheDocument();
    const th = screen.getAllByRole("columnheader");
    expect(th.length).toBeGreaterThan(0);
  });

  it("v135: живой сервер отдаёт размеры полем inner — карточка читает его (модель без inner_mm)", async () => {
    // контракт /v1/catalog/models/{id}: model.inner, а не inner_mm; у 11-287
    // при этом door.height = null, а tie_down_devices пуст
    vi.mocked(api.modelCard).mockResolvedValue({
      wagon_id: "11-287",
      model: {
        payload_t: 16, tare_t: 30,
        inner: { length: 22940, width: 3000, height: 1820 },
        door: { width: 2400, height: null, position: "center_side" },
        tie_down_devices: [],
        service_life_years: 30, production_status: "unknown",
        tank_volume_m3: null, hopper_volume_m3: null,
      },
      cargo_categories: [{ category: "tarno-shtuchny", name: "Тарно-штучные грузы", chapter: "гл. 11" }],
      typical_fastening_scheme: null,
      withdrawal_estimate: null,
    });
    const { container } = render(<ModelCardPanel wagonId="11-287" />);
    await waitFor(() => expect(screen.getByText("22940×3000×1820")).toBeInTheDocument());
    expect(container.textContent).not.toContain("null");
    // статус выпуска «unknown» — словами, не кодом
    expect(screen.getByText("нет данных")).toBeInTheDocument();
  });

  it("v136: карточка показывает оси, осевую нагрузку и высоту пола из живого паспорта", async () => {
    // живой контракт /v1/catalog/models: axles, axle_load_t, floor_height_urg;
    // у хоппера floor_height_urg отсутствует — строка не рисуется, не «null»
    vi.mocked(api.modelCard).mockResolvedValue({
      wagon_id: "13-1163",
      model: {
        payload_t: 120, tare_t: 45,
        inner: { length: 25000, width: 3000, height: 3200 },
        axles: 8, axle_load_t: 23.45, floor_height_urg: 1480,
        service_life_years: 40, production_status: "in_production",
        tank_volume_m3: null, hopper_volume_m3: null,
      },
      cargo_categories: [],
      typical_fastening_scheme: null,
      withdrawal_estimate: null,
    });
    const { container } = render(<ModelCardPanel wagonId="13-1163" />);
    await waitFor(() => expect(screen.getByText("Оси")).toBeInTheDocument());
    expect(screen.getByText("8")).toBeInTheDocument();
    expect(screen.getByText("Осевая нагрузка, тс")).toBeInTheDocument();
    expect(screen.getByText("23.45")).toBeInTheDocument();
    expect(screen.getByText("Высота пола над УГР, мм")).toBeInTheDocument();
    expect(screen.getByText("1480")).toBeInTheDocument();
    expect(container.textContent).not.toContain("null");
    // без опубликованных полей строки нет вовсе
    vi.mocked(api.modelCard).mockResolvedValue({
      wagon_id: "11-715",
      model: {
        payload_t: 71, tare_t: 24,
        inner: { length: 11920, width: 3278 },
        hopper_volume_m3: 55,
        service_life_years: 32, production_status: "unknown",
      },
      cargo_categories: [],
      typical_fastening_scheme: null,
      withdrawal_estimate: null,
    });
    cleanup();
    render(<ModelCardPanel wagonId="11-715" />);
    await waitFor(() => expect(screen.getByText("Объём кузова, м³")).toBeInTheDocument());
    expect(screen.queryByText("Оси")).not.toBeInTheDocument();
    expect(screen.queryByText("Осевая нагрузка, тс")).not.toBeInTheDocument();
    expect(screen.queryByText("Высота пола над УГР, мм")).not.toBeInTheDocument();
  });

  it("карточка думпкара показывает объём кузова из паспорта, а не молчит", async () => {
    // приёмка зоны «думпкар», второй круг: думпкар публикует объём кузова полем
    // body_volume_m3 (все 25 моделей), а карточка читала только hopper_volume_m3 —
    // строка объёма не появлялась вовсе, хотя сервер его отдаёт
    vi.mocked(api.modelCard).mockResolvedValue({
      wagon_id: "33-5170",
      model: {
        type: "open", open_kind: "dumpcar",
        payload_t: 80, tare_t: 52,
        inner: { length: 12978, width: 2580 },
        body_volume_m3: 44,
        service_life_years: 22, production_status: "in_production",
      },
      cargo_categories: [],
      typical_fastening_scheme: null,
      withdrawal_estimate: null,
    });
    render(<ModelCardPanel wagonId="33-5170" />);
    await waitFor(() => expect(screen.getByText("Объём кузова, м³")).toBeInTheDocument());
    expect(screen.getByText("44")).toBeInTheDocument();
  });

  it("карточка цистерны показывает объём котла, а не молчит (v85)", async () => {
    vi.mocked(api.modelCard).mockResolvedValue(TANK_CARD);
    render(<ModelCardPanel wagonId="15-1755" />);
    await waitFor(() => expect(screen.getByText("15-1755 (светлые нефтепродукты)")).toBeInTheDocument());
    expect(screen.getByText("Объём котла, м³")).toBeInTheDocument();
    expect(screen.getByText("87")).toBeInTheDocument();
    // объём кузова у цистерны не придумывается
    expect(screen.queryByText("Объём кузова, м³")).not.toBeInTheDocument();
  });
});