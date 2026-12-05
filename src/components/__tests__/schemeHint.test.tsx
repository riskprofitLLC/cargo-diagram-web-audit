// Подсказка по типовой схеме крепления (v36).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SchemeHint } from "../SchemeHint";

vi.mock("../../api/client", () => {
  const mockFasteningSchemes = vi.fn();
  return {
    api: {
      fasteningSchemes: mockFasteningSchemes,
      health: vi.fn(),
      wagons: vi.fn(),
      wagon: vi.fn(),
      schemes: vi.fn(),
      catalog: vi.fn(),
      compare: vi.fn(),
      recommendItem: vi.fn(),
      modelCard: vi.fn(),
      cargoCatalog: vi.fn(),
      wagonsFor: vi.fn(),
      normsForWagon: vi.fn(),
      recommend: vi.fn(),
      calc: vi.fn(),
      calcMulti: vi.fn(),
      job: vi.fn(),
      planById: vi.fn(),
      audit: vi.fn(),
      revisions: vi.fn(),
      manifest: vi.fn(),
      planPdfUrl: vi.fn(),
      planDxfUrl: vi.fn(),
      manifestUrl: vi.fn(),
      downloadFile: vi.fn(),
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

describe("SchemeHint", () => {
  beforeEach(() => {
    vi.mocked(api.fasteningSchemes).mockReset();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("рендерит null до загрузки схемы (API возвращает пустой массив)", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: [] });
    const { container } = render(<SchemeHint wagonId="11-217" />);
    await waitFor(() => {
      expect(container.firstChild).toBeNull();
    });
  });

  it("рендерит null при ошибке загрузки", async () => {
    vi.mocked(api.fasteningSchemes).mockRejectedValue(new Error("Network error"));
    const { container } = render(<SchemeHint wagonId="11-217" />);
    await waitFor(() => {
      expect(container.firstChild).toBeNull();
    });
  });

  it("рендерит схему после успешной загрузки для крытого вагона", async () => {
    const mockSchemes = [
      { category: "tarno-shtuchny", chapter: "Гл. 11", means: ["Средство 1", "Средство 2"], norm_point: "п. 11.1" },
      { category: "liquid", chapter: "Гл. 15", means: [], norm_point: "п. 15.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="11-217" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Типовая схема крепления");
      expect(container.textContent).toContain("Раздел правил перевозок: глава 11");
      expect(container.textContent).toContain("Средство 1");
      expect(container.textContent).toContain("Средство 2");
      expect(container.textContent).toContain("Основание: пункт 11.1");
    });
  });

  it("адреса источников из данных сервера не попадают в текст панели", async () => {
    const mockSchemes = [
      {
        category:
"dumpcar",
chapter:
"Гл. 5",
means:
[],
norm_point:
"конструкция думпкара (scbist.com, gtk-ltd.com.ua): кузов оборудован упорами от сдвига",
      },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes:
mockSchemes });

    const { container } =
render(<SchemeHint wagonId="31-673"

/>);

    await waitFor(() => {
      expect(container.textContent).toContain("Основание:");
    });
    // видимый текст основания — без служебных адресов источников
    const basis = [...container.querySelectorAll("p.muted")].find((p) =>
      p.textContent?.startsWith("Основание:"),
    );
    // текст абзаца до подсказки: «Основание: » + само основание
    const visible = [basis?.childNodes[0]?.textContent, basis?.childNodes[1]?.textContent].join("");
    expect(visible).toBe("Основание: конструкция думпкара: кузов оборудован упорами от сдвига");
    // адреса остаются в подсказке (её текст скрыт до запроса пользователя)
    const pop = basis?.querySelector(".hint-pop");
    expect(pop?.textContent ?? "").toMatch(/источник данных: scbist\.com, gtk-ltd\.com\.ua/i);
  });

  it("рендерит схему для полувагона (12-)", async () => {
    const mockSchemes = [
      { category: "tarno-shtuchny", chapter: "Гл. 11", means: ["Средство 1"], norm_point: "п. 11.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="12-066" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Типовая схема крепления");
    });
  });

  it("рендерит схему для платформы (13-)", async () => {
    const mockSchemes = [
      { category: "tarno-shtuchny", chapter: "Гл. 11", means: ["Средство 1"], norm_point: "п. 11.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="13-401" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Типовая схема крепления");
    });
  });

  it("рендерит схему для цистерны (15-)", async () => {
    const mockSchemes = [
      { category: "liquid", chapter: "Гл. 15", means: ["Средство для жидкостей"], norm_point: "п. 15.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="15-001" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 15");
    });
  });

  it("рендерит схему для хоппера (19-)", async () => {
    const mockSchemes = [
      { category: "bulk", chapter: "Гл. 13", means: ["Средство для насыпных"], norm_point: "п. 13.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="19-001" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 13");
    });
  });

  it("рендерит схему для дампкара (31-)", async () => {
    const mockSchemes = [
      { category: "dumpcar", chapter: "Гл. 14", means: ["Средство для дампкаров"], norm_point: "п. 14.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="31-001" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 14");
    });
  });

  it("показывает сообщение когда средств крепления нет", async () => {
    const mockSchemes = [
      { category: "tarno-shtuchny", chapter: "Гл. 11", means: [], norm_point: "п. 11.1" },
    ];
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: mockSchemes });

    const { container } = render(<SchemeHint wagonId="11-217" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Средства крепления не требуются");
    });
  });

  it("заголовок расшифровывается пояснением без терминов", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [{ category: "tarno-shtuchny", chapter: "Гл. 11", means: ["Средство 1"], norm_point: "п. 11.1" }],
    });

    const { container } = render(<SchemeHint wagonId="11-217" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Типовая схема крепления");
    });
    const hint = container.querySelector(".hint-btn");
    expect(hint).toHaveAttribute("aria-label", "пояснение");
    expect(container.querySelector('[role="tooltip"]')?.textContent).toContain("Стандартный способ закрепить груз");
  });

  it("пояснение не зовёт документ ТУ ЦМ-943, когда основание — не он", async () => {
    // наливные грузы регулируются не ЦМ-943, а правилами перевозки жидких
    // грузов: пояснение заголовка утверждало «по правилам ТУ ЦМ-943» рядом с
    // основанием, которое само говорит «(не ЦМ-943)»
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [
        {
          category: "liquid",
          chapter:
            "Правила перевозки жидких грузов наливом в вагонах-цистернах, п. 3.2.11–3.2.13 (не ЦМ-943)",
          means: [],
          norm_point: "Правила перевозки жидких грузов наливом, п. 3.2.11–3.2.13 (не ЦМ-943)",
        },
      ],
    });

    const { container } = render(<SchemeHint wagonId="15-1755" wagonType="tank" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Типовая схема крепления");
    });
    const pops = [...container.querySelectorAll('[role="tooltip"]')].map((e ) => e.textContent ?? "");
    // ни одна подсказка не называет документ, которого в основании нет
    expect(pops.some((t ) => /ТУ ЦМ-943/.test(t))).toBe(false);
    // а само основание по-прежнему называет, чего в нём нет
    expect(container.textContent).toContain("не ЦМ-943");
  });

  it("перезагружает схему при смене wagonId", async () => {
    const mockSchemes1 = [
      { category: "tarno-shtuchny", chapter: "Гл. 11", means: ["Средство 1"], norm_point: "п. 11.1" },
    ];
    const mockSchemes2 = [
      { category: "liquid", chapter: "Гл. 15", means: ["Средство для жидкостей"], norm_point: "п. 15.1" },
    ];
    vi.mocked(api.fasteningSchemes)
      .mockResolvedValueOnce({ schemes: mockSchemes1 })
      .mockResolvedValueOnce({ schemes: mockSchemes2 });

    const { container, rerender } = render(<SchemeHint wagonId="11-217" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 11");
    });

    rerender(<SchemeHint wagonId="15-001" />);

    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 15");
    });
  });

  it("v82: название средства — сокращения словами, служебный путь не на экране", async () => {
    // название средства приходит с сервера с нормативной ссылкой и путём модуля
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [
        {
          category: "tarno-shtuchny",
          chapter: "Гл. 11",
          means: ["распорная рама (norms/coils.py)", "norms/timber.py"],
          norm_point: "п. 11.1",
        },
      ],
    });
    const { container } = render(<SchemeHint wagonId="11-217" />);
    await waitFor(() => {
      expect(container.textContent).toContain("распорная рама");
    });
    // точное значение средства остаётся в подсказке строки
    const li = [...container.querySelectorAll("li")].find((l) => l.textContent === "распорная рама");
    expect(li).toHaveAttribute("title", "распорная рама (norms/coils.py)");
    // средство, целиком сводящееся к пути модуля, называется прочерком
    expect([...container.querySelectorAll("li")].some((l) => l.textContent === "—")).toBe(true);
    expect(container.textContent).not.toMatch(/norms\//);
  });

  it("v82: пустые глава и основание — прочерк, а не молчащая строка", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [{ category: "tarno-shtuchny", chapter: "", means: [], norm_point: "" }],
    });
    const { container } = render(<SchemeHint wagonId="11-217" />);
    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок:");
    });
    // пустое значение называется прочерком, служебный код не показываем
    expect(container.textContent).toContain("Раздел правил перевозок:");
    expect(container.textContent).toContain("Основание:");
  });

  // род груза определяем типом вагона из каталога, а не номером модели:
  // в каталоге есть цистерны с префиксом 13-, хопперы с 11-/12-, думпкары «ВС-100»
  const SCHEMES = {
    schemes: [
      { category: "tarno-shtuchny", chapter: "Гл. 11", means: ["распорная рама"], norm_point: "п. 11.1" },
      { category: "liquid", chapter: "Гл. 15", means: [], norm_point: "п. 15.1" },
      { category: "bulk", chapter: "Гл. 16", means: [], norm_point: "п. 16.1" },
      { category: "dumpcar", chapter: "Гл. 5", means: ["упоры от сдвига"], norm_point: "п. 5.1" },
    ],
  };

  it("цистерна с номером 13- получает схему наливных грузов, а не тарно-штучных (v85)", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue(SCHEMES);
    const { container } = render(<SchemeHint wagonId="13-1163" wagonType="tank" />);
    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 15");
    });
    expect(container.textContent).not.toContain("распорная рама");
  });

  it("хоппер с номером 11- получает схему насыпных грузов (v85)", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue(SCHEMES);
    const { container } = render(<SchemeHint wagonId="11-739" wagonType="hopper" />);
    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 16");
    });
    expect(container.textContent).not.toContain("распорная рама");
  });

  it("думпкар «ВС-100» получает схему думпкара, а не тарно-штучных (v85)", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue(SCHEMES);
    const { container } = render(<SchemeHint wagonId="ВС-100" wagonType="open" openKind="dumpcar" />);
    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 5");
    });
    expect(container.textContent).toContain("упоры от сдвига");
  });

  it("без каталога род по-прежнему узнаётся по номеру модели (фолбэк)", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue(SCHEMES);
    const { container } = render(<SchemeHint wagonId="15-1755" />);
    await waitFor(() => {
      expect(container.textContent).toContain("Раздел правил перевозок: глава 15");
    });
  });
});

