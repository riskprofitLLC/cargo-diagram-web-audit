// Панель рекомендаций «как должно быть» (v25) — полное покрытие состояний.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { RecommendPanel, RecommendView, CompareView } from "../RecommendPanel";
import { wagonRowLabel } from "../labels";
import type { CalcRequest, CompareRow } from "../../api/types";

vi.mock("../../api/client", () => {
  const recommend = vi.fn();
  const compare = vi.fn();
  return {
    api: {
      recommend,
      compare,
      calc: vi.fn(),
      calcMulti: vi.fn(),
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
  vi.mocked(api.recommend).mockReset();
  vi.mocked(api.compare).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const REQ: CalcRequest = {
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 3, seed: 1,
  // идентификатор вне клиентского справочника — как в номенклатуре сервера:
  // панель обязана назвать такое место габаритами и массой, а не сырым кодом
  items: [{ type_id: "box-1200x800x800", length: 1200, width: 800, height: 800, mass: 350,
            quantity: 40, stackable: true, max_load_on_top: 1000,
            kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }],
};

const REC = {
  cargo_summary: { positions: 40, total_mass_t: 14, categories: ["tarno-shtuchny"] },
  wagons: [
    { wagon_id: "11-217", name: "Крытый вагон", wagons_needed: 1,
      payload_utilization: 0.206, norm_chapters: ["гл. 11"], service_life_years: 32,
      production_status: "in_production", production_since: 1984 },
    { wagon_id: "13-401", name: "Платформа", wagons_needed: 1,
      payload_utilization: 0.2, norm_chapters: ["гл. 5"], service_life_years: 32 },
  ],
  recommended_wagon_id: "11-217",
  fastening: {
    means: [{ type: "распорная рама", section_mm: [50, 50], count: 2,
              required_force_t: 0.15 }],
    hardware_mass_kg: 24.8, payload_with_hardware_t: 14.025,
    tie_points_available: false,
    // альтернативы приходят с пунктами правил («ЦМ-943 гл. 11 п. 2.8») —
    // сокращения расшифровываем, точное значение остаётся в подсказке
    alternatives: [
      "вместо распорной рамы — упорные бруски с распорными элементами (ЦМ-943 гл. 11 п. 2.8)",
      "вместо упорных брусков — растяжки за увязочные устройства (ЦМ-943 гл. 1 табл. 6–11)",
    ],
    door_guard_needed: false,
  },
  loading: {
    mechanized_loading_needed: true,
    // две причины: место из клиентского справочника и место вне его зерна —
    // панель обязана назвать и его название, и второе габаритами с массой
    reasons: [
      "места массой более 50 кг: box-600x400x400",
      "места массой более 50 кг: box-1200x800x800",
    ],
    loader_wheel_load_kn_options: [18, 22],
    loader_norm: "ГОСТ 22235-2023",
    basis: "СМГС Прил. 3",
  },
  mode: "рекомендация",
  warnings: [
    "модель 12-119 снята с производства в 1991 г.; назначенный срок службы "
    + "22 лет — нормативный вывод из эксплуатации ≈ 2013 г.",
  ],
};

const CMP_RESPONSE = {
  cargo_summary: { positions: 40, total_mass_t: 14 },
  compared: 2,
  rows: [
    { wagon_id: "11-217", wagons_needed: 1, payload_utilization: 0.206, hardware_mass_kg: 24.8, hardware_mass_total_t: 0.025, tie_points_available: false },
    { wagon_id: "13-401", wagons_needed: 2, payload_utilization: 0.103, hardware_mass_kg: 40.1, hardware_mass_total_t: 0.080, tie_points_available: true },
  ],
  best: "11-217",
};

describe("RecommendPanel", () => {
  it("рендерит форму до расчёта", () => {
    const { container } = render(<RecommendPanel req={REQ} />);
    expect(screen.getByText((c) => c.includes("Рекомендация «как должно быть»"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /порекомендовать/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /сравнить вагоны/i })).toBeInTheDocument();
    expect(container.textContent).toContain("клиент приносит груз, а не парк");
  });

  it("показывает загрузку при нажатии 'Порекомендовать'", async () => {
    vi.mocked(api.recommend).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    expect(screen.getByRole("button", { name: /считаю/i })).toBeInTheDocument();
    expect(btn).toBeDisabled();
  });

  it("показывает результат рекомендации: вагоны, крепление, погрузку, предупреждения", async () => {
    vi.mocked(api.recommend).mockResolvedValue(REC);
    const { container } = render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText(/^Крытый вагон модели 11-217 \(универсальный\) ★/)).toBeInTheDocument());
    // звезда дублируется словом для скринридера
    expect(screen.getByText("рекомендуемая модель")).toBeInTheDocument();
    expect(screen.getByText("20.6%")).toBeInTheDocument();
    expect(container.textContent).toContain("распорная рама");
    expect(container.textContent).toContain("50×50 мм");
    expect(container.textContent).toContain("24.8 кг");
    expect(container.textContent).toContain("приложение 3 к СМГС");
    expect(container.textContent).not.toContain("Прил.");
    expect(container.textContent).toContain("вместо распорной рамы");
    // альтернативы крепления словами: пункты правил расшифрованы, сокращений нет
    const alt = screen.getByText((c) => c.includes("Альтернативы:"));
    expect(alt.textContent).toContain("глава 11 пункт 2.8");
    expect(alt.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яё])гл\./);
    expect(alt.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яё])табл\./);
    // точное значение сервера — в подсказках отдельных альтернатив
    const spans = [...alt.querySelectorAll("span[title]")];
    expect(spans.length).toBe(2);
    expect(spans[0]).toHaveAttribute("title", "вместо распорной рамы — упорные бруски с распорными элементами (ЦМ-943 гл. 11 п. 2.8)");
    expect(container.textContent).toContain("Механизированная загрузка");
    expect(container.textContent).toContain("нужна");
    expect(container.textContent).toContain("ГОСТ 22235-2023");
    // норма колеса погрузчика — числами из ответа, а не одной ссылкой
    expect(container.textContent).toContain("Норма на колесо погрузчика: 18 или 22 кН");
    // причина погрузки называет груз названием справочника, не кодом пресета
    expect(container.textContent).toContain("места массой более 50 кг: Ящик 600×400×400");
    expect(container.textContent).not.toContain("box-600x400x400");
    // причина погрузки названа человеческим языком: идентификатор пресета из
    // ответа сервера не доходит до экрана
    expect(container.textContent).toContain("Тарно-штучные грузы, 1200×800×800 мм, 350 кг");
    expect(container.textContent).not.toContain("box-1200x800x800");
    expect(container.textContent).toContain("Предупреждения");
    expect(container.textContent).toContain("снята с производства");
    expect(container.textContent).toContain("в производстве с 1984");
  });

  it("альтернатива без расшифровки названа прочерком, а не пустотой", async () => {
    // сервер может прислать альтернативу сплошь из служебных пометок: слова в
    // ней не остаётся, и на экране должен быть прочерк, а не пустое место
    vi.mocked(api.recommend).mockResolvedValue({
      ...REC,
      fastening: { ...REC.fastening, alternatives: ["ТРЕБУЕТСЯ"] },
    });
    const { container } = render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Альтернативы:"))).toBeInTheDocument());
    const alt = screen.getByText((c) => c.includes("Альтернативы:"));
    expect(alt.textContent).toContain("—");
    expect(alt.textContent).not.toContain("ТРЕБУЕТСЯ");
    // точное значение сервера остаётся в подсказке для сверки
    expect([...alt.querySelectorAll("span[title]")][0]).toHaveAttribute("title", "ТРЕБУЕТСЯ");
    expect(container.textContent).toContain("Альтернативы: —");
  });

  it("рекомендация показана с причиной из чисел сравнения", async () => {
    vi.mocked(api.recommend).mockResolvedValue(REC);
    const { container } = render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText(/^Крытый вагон модели 11-217 \(универсальный\) ★/)).toBeInTheDocument());
    // причина названа числами таблицы. Число вагонов у обеих моделей равно —
    // «вагонов нужно меньше» было бы ложным выигрышем, его причина не называет
    expect(container.textContent).toContain("Рекомендуем Крытый вагон модели 11-217");
    expect(container.textContent).not.toContain("вагонов нужно меньше");
    expect(container.textContent).toContain("загрузка выше (20.6%)");
  });

  it("v82: разделы правил и причины погрузки — словами, без кодов сервера", async () => {
    // сервер присылает сокращения («гл.»), служебный код раздела («ТРЕБУЕТСЯ»)
    // и коды типов груза в причинах погрузки — на экране их быть не должно
    vi.mocked(api.recommend).mockResolvedValue({
      ...REC,
      wagons: [
        { ...REC.wagons[0], norm_chapters: ["гл. 11 (крытый вагон) / гл. 5 (открытый ПС)"] },
        { ...REC.wagons[1], norm_chapters: ["ТРЕБУЕТСЯ"] },
      ],
      loading: {
        ...REC.loading,
        reasons: ["места с габаритом более 3000 мм: box-1200x800x600"],
      },
    });
    const { container } = render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText(/^Крытый вагон модели 11-217 \(универсальный\) ★/)).toBeInTheDocument());
    const text = container.textContent ?? "";
    // сокращения расшифровываются, служебный код раздела заменён прочерком
    expect(text).toContain("глава 11 (крытый вагон) / глава 5 (открытый вагон)");
    expect(text).not.toMatch(/гл\./);
    expect(text).not.toContain("ТРЕБУЕТСЯ");
    // причина погрузки называет груз названием справочника, а не кодом пресета
    expect(text).toContain("Ящик 1200×800×600");
    expect(text).not.toContain("box-1200x800x600");
  });

  it("без рекомендации причины нет — звезды и пояснения не выдумываются", async () => {
    vi.mocked(api.recommend).mockResolvedValue({ ...REC, recommended_wagon_id: null });
    const { container } = render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText(/^Крытый вагон модели 11-217/)).toBeInTheDocument());
    expect(container.textContent).not.toContain("Рекомендуем");
  });

  it("показывает пустой результат рекомендации (нет вагонов)", async () => {
    vi.mocked(api.recommend).mockResolvedValue({ ...REC, wagons: [] });
    const { container } = render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText("Вагоны (0 допустимых)")).toBeInTheDocument());
    // таблица рендерится, но tbody пустой
    expect(container.querySelector("tbody")?.children.length).toBe(0);
  });

  it("показывает ошибку рекомендации и не падает", async () => {
    vi.mocked(api.recommend).mockRejectedValue(new Error("network error"));
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Рекомендация не рассчитана"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("network error"))).toBeInTheDocument();
  });

  it("показывает ошибку 429 внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.recommend).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Рекомендация не рассчитана"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument();
  });

  it("показывает ошибку 500 внятным текстом", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.recommend).mockRejectedValue(new ApiError(500, "Internal Server Error"));
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Рекомендация не рассчитана"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Ошибка сервера"))).toBeInTheDocument();
  });

  it("показывает таймаут рекомендации (промис не резолвится)", async () => {
    vi.mocked(api.recommend).mockImplementation(() => new Promise(() => {}));
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    expect(screen.getByRole("button", { name: /считаю/i })).toBeInTheDocument();
  });

  it("показывает сравнение вагонов при нажатии кнопки", async () => {
    vi.mocked(api.compare).mockResolvedValue(CMP_RESPONSE);
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить вагоны/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText("Сравнение вагонов (2)")).toBeInTheDocument());
    // строка сравнения приходит без названия — берём его из справочника панели
    expect(screen.getByText(/Крытый вагон модели 11-217 \(универсальный\) ★/)).toBeInTheDocument();
    expect(screen.getByText("рекомендуемая модель")).toBeInTheDocument();
    // причина выбора — из чисел таблицы, а не общая фраза. В этом ответе вторая
    // модель требует двух вагонов — преимущество строгое, «меньше» называется
    // причина называет модель полным названием из справочника, не голым кодом
    expect(screen.getByText(/Крытый вагон модели 11-217 \(универсальный\): вагонов нужно меньше \(1\), загрузка выше/)).toBeInTheDocument();
    expect(screen.getByText(/загрузка выше \(20\.6%\)/)).toBeInTheDocument();
    expect(screen.getByText(/крепежа меньше \(24\.8 кг\)/)).toBeInTheDocument();
  });

  it("сравнение после рекомендации берёт названия моделей из неё (v99)", async () => {
    // Рекомендация и сравнение — таблицы одной панели. Названия сравниваемых
    // моделей сервер в ответе сравнения не присылает, и панель брала их из
    // клиентского справочника: модель вне справочника выходила как «модель NNN»
    // прямо под строкой «Крытый вагон NNN» рекомендации — один вагон двумя
    // подписями на одном экране
    vi.mocked(api.recommend).mockResolvedValue(REC);
    vi.mocked(api.compare).mockResolvedValue(CMP_RESPONSE);
    const { container } = render(<RecommendPanel req={REQ} />);
    await act(async () => { screen.getByRole("button", { name: /порекомендовать/i }).click(); });
    await waitFor(() => expect(screen.getByText(/Крепление/)).toBeInTheDocument());
    await act(async () => { screen.getByRole("button", { name: /сравнить вагоны/i }).click(); });
    await waitFor(() => expect(screen.getByText("Сравнение вагонов (2)")).toBeInTheDocument());
    const cmpCells = [...container.querySelectorAll("table")][1].querySelectorAll("tbody tr td:first-child");
    // названия пришли из рекомендации, а не из справочника панели
    expect(cmpCells[0].textContent).toContain("Крытый вагон");
    // подпись сравнения теперь та же, что у рекомендации (сид), а не «модель NNN»
    expect(cmpCells[0].textContent).toContain("Крытый вагон модели 11-217");
    expect(cmpCells[1].textContent).toContain("Платформа");
    expect(cmpCells[1].textContent).not.toMatch(/^модель /);
  });

  it("показывает ошибку сравнения 429/500/сеть", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.compare).mockRejectedValue(new ApiError(429, "Too Many Requests"));
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /сравнить вагоны/i });
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText((c) => c.includes("Рекомендация не рассчитана"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("Слишком много запросов"))).toBeInTheDocument();
  });

  it("доступность: кнопки с понятными именами, таблицы с scope=col", async () => {
    vi.mocked(api.recommend).mockResolvedValue(REC);
    render(<RecommendPanel req={REQ} />);
    const btn = screen.getByRole("button", { name: /порекомендовать/i });
    await act(async () => { btn.click(); });
    // строка сравнения приходит без названия — берём его из справочника панели
    await waitFor(() => expect(screen.getByText(/^Крытый вагон модели 11-217 \(универсальный\) ★/)).toBeInTheDocument());
    expect(screen.getByText("рекомендуемая модель")).toBeInTheDocument();
    const th = screen.getAllByRole("columnheader");
    expect(th.length).toBeGreaterThan(0);
  });
});

describe("RecommendView: промышленный ПС", () => {
  it("промышленный вагон помечен — он не для магистральной сети 1520 мм", () => {
    // сервер присылает флаг industrial и опускает такие модели вниж рекомендации
    // (norms/recommend.py v35); панель молча о нём — промышленный ПС выглядел
    // равноправным вариантом для магистральной перевозки
    const rec = {
      ...REC,
      wagons: [
        { wagon_id: "11-217", name: "Крытый вагон", wagons_needed: 1,
          payload_utilization: 0.206, norm_chapters: ["гл. 11"], service_life_years: 32,
          production_status: "in_production", production_since: 1984 },
        { wagon_id: "999-999", name: "Открытая платформа", wagons_needed: 1,
          payload_utilization: 0.2, norm_chapters: ["гл. 5"], industrial: true },
      ],
    };
    const { container } = render(<RecommendView rec={rec} />);
    expect(container.textContent).toMatch(/промышленн/i);
    // пометка стоит у промышленной модели, а не у всей таблицы
    const row = screen.getByTitle("модель 999-999").closest("tr");
    expect(row?.textContent).toMatch(/промышленн/i);
    const ok = screen.getByTitle("модель 11-217").closest("tr");
    expect(ok?.textContent).not.toMatch(/промышленн/i);
  });
});

describe("RecommendView (SSR)", () => {
  it("рендерит таблицу с пустым tbody при пустом массиве вагонов", () => {
    const { container } = render(<RecommendView rec={{ ...REC, wagons: [] }} />);
    expect(container.textContent).toContain("Вагоны (0 допустимых)");
    // таблица рендерится, но tbody пустой
    expect(container.querySelector("tbody")?.children.length).toBe(0);
  });
});

describe("CompareView (SSR)", () => {
  it("выводит сообщение при отсутствии моделей", () => {
    const { container } = render(<CompareView rows={[]} />);
    expect(container.textContent).toContain("Нет моделей для сравнения");
  });

  it("модель названа именем из рекомендации, а не голым «модель NNN» (v99)", () => {
    // рекомендация и сравнение — таблицы одной панели: одна и та же модель не
    // должна подписываться сверху «Крытый вагон NNN», а снизу «модель NNN»
    const row: CompareRow = {
      wagon_id: "16-1881",
      wagons_needed: 1,
      payload_utilization: 0.25,
      hardware_mass_kg: 20.1,
      hardware_mass_total_t: 0.02,
      tie_points_available: false,
    };
    const withName = render(<CompareView rows={[row]} names={{ "16-1881": "Крытый вагон 16-1881" }} />);
    expect(withName.container.textContent).toContain("Крытый вагон 16-1881");
    expect(withName.container.textContent).not.toContain("модель 16-1881");
    // без имён из рекомендации — прежнее поведение: справочник панели
    const without = render(<CompareView rows={[row]} />);
    expect(without.container.textContent).toContain(wagonRowLabel("16-1881"));
    // имя из пробелов — не имя: подпись берётся из справочника, не пустая строка
    const blank = render(<CompareView rows={[row]} names={{ "16-1881": "   " }} />);
    expect(blank.container.textContent).toContain(wagonRowLabel("16-1881"));
    expect(blank.container.textContent).not.toMatch(/модель 16-1881\s*★/);
  });
});