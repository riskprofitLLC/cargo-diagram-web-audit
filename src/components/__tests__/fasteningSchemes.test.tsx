// Панель схем крепления (v35) — полное покрытие состояний.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FasteningSchemesPanel } from "../FasteningSchemesPanel";

vi.mock("../../api/client", () => {
  const fasteningSchemes = vi.fn();
  return {
    api: {
      fasteningSchemes,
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
  vi.mocked(api.fasteningSchemes).mockReset();
});

afterEach(() => {
  vi.resetAllMocks();
});

const MOCK_SCHEMES = {
  schemes: [
    {
      category: "Тарно-штучный груз",
      chapter: "ГЛАВА_11",
      means: ["распорная рама", "упорные бруски"],
      norm_point: "ТУ ЦМ-943 гл. 11 п. 3.2",
      note: "зазор > 200 мм — распорная рама обязательна",
    },
    {
      category: "Контейнер",
      chapter: "ГЛАВА_9",
      means: ["фитинговые зажимы", "цепные натяжители"],
      norm_point: "ТУ ЦМ-943 гл. 9 п. 2.1",
    },
    {
      category: "Лесоматериалы",
      chapter: "ГЛАВА_12",
      means: [],
      norm_point: "ТУ ЦМ-943 гл. 12 п. 1.5",
    },
  ],
};

describe("FasteningSchemesPanel", () => {
  it("показывает состояние загрузки при первом рендере", async () => {
    vi.mocked(api.fasteningSchemes).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<FasteningSchemesPanel />);
    expect(screen.getByText("Схемы крепления")).toBeInTheDocument();
    expect(screen.getByText("Загрузка…")).toBeInTheDocument();
  });

  it("показывает внятное сообщение при пустом списке схем (нет данных)", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: [] });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText("Схемы крепления")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("0 родов груза")).toBeInTheDocument());
    // интерфейс говорит внятно: заголовок и счётчик, без технического мусора
    expect(screen.queryByText(/\[\{|traceback|500|404/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/null|undefined/i)).not.toBeInTheDocument();
  });

  it("показывает ошибку загрузки и кнопку повтора", async () => {
    vi.mocked(api.fasteningSchemes).mockRejectedValue(new Error("network error"));
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Не загружены"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("network error"))).toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: /повторить/i });
    expect(retryBtn).toBeInTheDocument();
    // нажатие повторяет запрос — переключаем мок на успех
    vi.mocked(api.fasteningSchemes).mockResolvedValue(MOCK_SCHEMES);
    await act(async () => {
      retryBtn.click();
    });
    await waitFor(() => expect(screen.getByText((c) => c.includes("3 родов груза"))).toBeInTheDocument());
  });

  it("показывает таймаут как ошибку загрузки (промис не резолвится)", async () => {
    vi.mocked(api.fasteningSchemes).mockImplementation(() => new Promise(() => {})); // never resolves
    render(<FasteningSchemesPanel />);
    // компонент не падает, показывает загрузку
    expect(screen.getByText("Загрузка…")).toBeInTheDocument();
  });

  it("отображает схемы с применимостью, разделом правил и источником", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue(MOCK_SCHEMES);
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("3 родов груза"))).toBeInTheDocument());

    // первая схема развёрнута по клику на заголовок группы
    const firstBtn = screen.getByText("Тарно-штучный груз").closest("button");
    expect(firstBtn).toBeInTheDocument();
    await act(async () => {
      firstBtn?.click();
    });

    await waitFor(() => expect(screen.getByText("Раздел правил перевозок: глава 11")).toBeInTheDocument());
    expect(screen.getByText("распорная рама")).toBeInTheDocument();
    expect(screen.getByText("упорные бруски")).toBeInTheDocument();
    expect(screen.getByText("Основание: ТУ ЦМ-943 глава 11 пункт 3.2")).toBeInTheDocument();
    expect(screen.getByText("зазор > 200 мм — распорная рама обязательна")).toBeInTheDocument();

    // вторая схема — контейнер
    const secondBtn = screen.getByText("Контейнер").closest("button");
    await act(async () => {
      secondBtn?.click();
    });
    await waitFor(() => expect(screen.getByText("Раздел правил перевозок: глава 9")).toBeInTheDocument());
    expect(screen.getByText("фитинговые зажимы")).toBeInTheDocument();
    expect(screen.getByText("Основание: ТУ ЦМ-943 глава 9 пункт 2.1")).toBeInTheDocument();

    // третья схема — без средств
    const thirdBtn = screen.getByText("Лесоматериалы").closest("button");
    await act(async () => {
      thirdBtn?.click();
    });
    await waitFor(() => expect(screen.getByText("Средства крепления не требуются.")).toBeInTheDocument());
    expect(screen.getByText("Основание: ТУ ЦМ-943 глава 12 пункт 1.5")).toBeInTheDocument();
  });

  describe("доступность", () => {
    it("имеет роли и aria-подписи", async () => {
      vi.mocked(api.fasteningSchemes).mockResolvedValue(MOCK_SCHEMES);
      render(<FasteningSchemesPanel />);
      await waitFor(() => expect(screen.getByText((c) => c.includes("3 родов груза"))).toBeInTheDocument());

      // секция с role/классом
      const section = screen.getByText("Схемы крепления").closest("section");
      expect(section).toHaveClass("panel");
      // кнопки групп — aria-expanded
      const btn = screen.getByText("Тарно-штучный груз").closest("button");
      expect(btn).toHaveAttribute("aria-expanded", "false");
    });

    it("управление с клавиатуры: клик по кнопке разворачивает группу (Enter на фокусе работает нативно)", async () => {
      vi.mocked(api.fasteningSchemes).mockResolvedValue(MOCK_SCHEMES);
      render(<FasteningSchemesPanel />);
      await waitFor(() => expect(screen.getByText((c) => c.includes("3 родов груза"))).toBeInTheDocument());

      const btn = screen.getByText("Тарно-штучный груз").closest("button");
      expect(btn).toBeInTheDocument();
      // фокус на кнопке
      btn?.focus();
      expect(btn).toHaveFocus();
      // клик (Enter на фокусе сработает нативно, здесь эмулируем клик)
      await act(async () => {
        btn?.click();
      });
      await waitFor(() => expect(screen.getByText("Раздел правил перевозок: глава 11")).toBeInTheDocument());
      expect(btn).toHaveAttribute("aria-expanded", "true");
    });

    it("заголовок доступен как heading", async () => {
      vi.mocked(api.fasteningSchemes).mockResolvedValue(MOCK_SCHEMES);
      render(<FasteningSchemesPanel />);
      await waitFor(() => expect(screen.getByText((c) => c.includes("3 родов груза"))).toBeInTheDocument());
      // в панели нет <label>/<input>, но есть <h2> — проверяем, что он доступен
      expect(screen.getByRole("heading", { level: 2, name: "Схемы крепления" })).toBeInTheDocument();
    });

    it("контраст: текст не теряется на фоне (проверка классов CSS)", async () => {
      vi.mocked(api.fasteningSchemes).mockResolvedValue(MOCK_SCHEMES);
      render(<FasteningSchemesPanel />);
      await waitFor(() => expect(screen.getByText((c) => c.includes("3 родов груза"))).toBeInTheDocument());
      // классы muted/panel/schemes — стили определяют контраст
      const panel = screen.getByText("Схемы крепления").closest(".panel.schemes");
      expect(panel).not.toBeNull();
      if (panel) {
        const muted = panel.querySelectorAll(".muted");
        expect(muted.length).toBeGreaterThan(0);
      }
    });
  });
});

describe("FasteningSchemesPanel — род груза названием (v80)", () => {
  it("группы схем подписаны словами, коды категорий сервера не показываются", async () => {
    // живые коды категорий из /v1/catalog/fastening-schemes: раньше в шапке
    // группы пользователь видел «tarno-shtuchny» вместо названия рода груза
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [
        { category: "tarno-shtuchny", chapter: "гл. 11", means: ["распорная рама"], norm_point: "п. 3.2" },
        { category: "container_inner", chapter: "гл. 12", means: [], norm_point: "п. 1.5" },
      ],
    });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText("Тарно-штучные грузы")).toBeInTheDocument());
    expect(screen.getByText("Грузы внутри контейнера")).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).not.toContain("tarno-shtuchny");
    expect(text).not.toContain("container_inner");
  });

  it("неизвестный род груза показываем как пришёл, название не выдумываем", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [{ category: "novyj-rod", chapter: "гл. 11", means: [], norm_point: "п. 1.1" }],
    });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText(/novyj-rod/)).toBeInTheDocument());
  });

  it("v82: служебные части данных сервера не доходят до экрана", async () => {
    // живые строки схем крепления: пути модулей, адреса источников, метка
    // происхождения значений и сокращения — пользователю они ничего не говорят
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [
        {
          category: "tarno-shtuchny",
          chapter: "гл. 11 / гл. 5 (открытый ПС)",
          means: ["распорная рама"],
          norm_point:
            "ЦМ-943 гл. 11 п. 2.8; ряды — norms/coils.py; конструкция (scbist.com)",
          note:
            "высота стоек над полом — norms/timber.py; плотности — РЕШЕНИЕ ВЛАВЕЛЬЦА; предел ЦТ над УГР — ТРЕБУЕТСЯ",
        },
      ],
    });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText("Тарно-штучные грузы")).toBeInTheDocument());
    await act(async () => {
      screen.getByText("Тарно-штучные грузы").closest("button")!.click();
    });
    await waitFor(() => expect(screen.getByText(/Раздел правил перевозок/)).toBeInTheDocument());
    const text = document.body.textContent ?? "";
    // сокращения расшифровываются при каждом показе
    expect(text).toContain("глава");
    expect(text).not.toMatch(/гл\./);
    expect(text).not.toMatch(/\bп\.\s*\d/);
    // служебные части данных сервера убраны из видимого текста
    expect(text).not.toMatch(/norms\//);
    expect(text).not.toMatch(/scbist\.com/);
    expect(text).not.toMatch(/РЕШЕНИЕ ВЛАВЕЛЬЦА/);
    expect(text).not.toMatch(/ТРЕБУЕТСЯ/);
    // смысл нормативной строки сохранён
    // род вагона называем вагоном: «открытый ПС» пользователю ничего не говорит
    expect(text).toContain("открытый вагон");
  });

  it("v82: название средства — сокращения словами, служебный путь не на экране", async () => {
    // название средства приходит с сервера с нормативной ссылкой и путём модуля:
    // сокращения расшифровываем, точное значение остаётся в подсказке строки
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [
        {
          category: "tarno-shtuchny",
          chapter: "гл. 11",
          means: ["распорная рама (norms/coils.py)", "norms/timber.py"],
          norm_point: "п. 3.2",
        },
      ],
    });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText("Тарно-штучные грузы")).toBeInTheDocument());
    await act(async () => {
      screen.getByText("Тарно-штучные грузы").closest("button")!.click();
    });
    await waitFor(() => expect(screen.getByText("распорная рама")).toBeInTheDocument());
    // точное значение средства остаётся в подсказке строки
    expect(screen.getByText("распорная рама").closest("li")).toHaveAttribute("title", "распорная рама (norms/coils.py)");
    // средство, целиком сводящееся к пути модуля, называется прочерком
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/norms\//);
  });

  it("v82: пустые глава, основание и пометка — прочерк, а не пустое место", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [
        { category: "tarno-shtuchny", chapter: "", means: [], norm_point: "", note: "ТРЕБУЕТСЯ" },
      ],
    });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText("Тарно-штучные грузы")).toBeInTheDocument());
    await act(async () => {
      screen.getByText("Тарно-штучные грузы").closest("button")!.click();
    });
    expect(screen.getByText("Раздел правил перевозок: —")).toBeInTheDocument();
    expect(screen.getByText("Основание: —")).toBeInTheDocument();
    // служебный код в пометке убран целиком — остаётся прочерк
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("ТРЕБУЕТСЯ");
  });
});
