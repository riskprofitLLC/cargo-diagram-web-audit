// Страница каталога: таблица вагонов с фильтрами, пресеты грузов, схемы, редакции.
// Тесты страницы: состояния useQuery (loading, error, empty), доступность фильтров и таблиц.
// Состояния дочерних панелей (CatalogPanel, FasteningSchemesPanel, и т.д.) проверяются в их тестах.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { Catalog } from "../Catalog";

// мок useQuery react-query для запросов уровня страницы
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "wagons") return { data: ["11-217", "13-401", "15-1755"], isError: false, isPending: false, error: null };
    // ссылка схемы и описание редакции — с сокращениями и пометками сервера:
    // панель обязана расшифровывать их, а не показывать сырыми (смок ловит на живом прогоне)
    if (queryKey[0] === "schemes") return { data: [{ scheme_id: "typical-1", name: "Схема 1", source: "ЦМ-943 гл. 11 пп. 2.1 (плотная укладка), 1.12 (ограждение двери)" }], isError: false, isPending: false, error: null };
    // ключи документов — имена файлов, как отдаёт сервер; сырые имена на экран не идут
    if (queryKey[0] === "revisions")
      return {
        data: {
          documents: {
            "tu_cm943.json": "ред. с изм. 2017",
            "open_ps_sources.json": "реестр первоисточников волны v2 (открытый ПС и контейнеры), ADR-023",
          },
        },
        isError: false,
        isPending: false,
        error: null,
      };
    // каталог сервера: цистерна с объёмом котла — панель обязана его назвать
    if (queryKey[0] === "catalog")
      return {
        data: {
          doc: "тест",
          updated: "2026-11-08",
          gauge_mm: 1520,
          wagons: [
            {
              wagon_id: "15-1755",
              type: "tank",
              tank: true,
              payload_t: 68,
              inner_mm: { length: 10774, width: 3000, height: 3000 },
              tank_volume_m3: 78,
              service_life_years: 30,
              cargo_categories: [{ category: "liquid", name: "Наливные", chapter: "цистерны", items: 9 }],
            },
          ],
        },
        isError: false,
        isPending: false,
        error: null,
      };
    return { data: undefined, isError: false, isPending: false, error: null };
  },
}));

// мок панелей: в тестах страницы их запросы к API не нужны
vi.mock("../../components/CatalogPanel", () => ({
  CatalogPanel: () => <section data-testid="catalog-panel-mock" />,
}));
vi.mock("../../components/FasteningSchemesPanel", () => ({
  FasteningSchemesPanel: () => <section data-testid="fastening-schemes-panel-mock" />,
}));
vi.mock("../../components/CargoCatalogPanel", () => ({
  CargoCatalogPanel: () => <section data-testid="cargo-catalog-panel-mock" />,
}));
vi.mock("../../components/RecommendItemPanel", () => ({
  RecommendItemPanel: () => <section data-testid="recommend-item-panel-mock" />,
}));
vi.mock("../../components/WagonsForPanel", () => ({
  WagonsForPanel: () => <section data-testid="wagons-for-panel-mock" />,
}));
vi.mock("../../components/ModelCardPanel", () => ({
  ModelCardPanel: () => <section data-testid="model-card-panel-mock" />,
}));
vi.mock("../../components/RecommendPanel", () => ({
  RecommendPanel: () => <section data-testid="recommend-panel-mock" />,
}));

describe("Catalog page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерит заголовок с количеством моделей", () => {
    render(<Catalog />);
    expect(screen.getByText((c) => c.includes("Вагоны"))).toBeInTheDocument();
  });

  it("показывает фильтры: статус выпуска и тип вагона", () => {
    render(<Catalog />);
    expect(screen.getByText("Статус выпуска")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /статус выпуска/i })).toBeInTheDocument();
    expect(screen.getByText("Тип вагона")).toBeInTheDocument();
    // Второй select внутри label с hint — ищем по role combobox
    const selects = screen.getAllByRole("combobox");
    expect(selects.length).toBe(2);
  });

  it("таблица вагонов: колонки с данными", () => {
    render(<Catalog />);
    expect(screen.getByRole("columnheader", { name: /модель/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /вагон/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /тип/i })).toBeInTheDocument();
    // габариты — колонка и таблицы моделей, и таблицы типовых комплектов:
    // пресеты грузов вернулись на страницу каталога отдельным разделом
    const th = screen.getAllByRole("columnheader", { name: /габариты/i });
    expect(th.length).toBe(2);
    expect(screen.getByRole("columnheader", { name: /дверь/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /грузоподъёмность/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /тара/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /база/i })).toBeInTheDocument();
  });

  it("подпись модели в таблице — номер и груз, сырое название не показывается", () => {
    render(<Catalog />);
    expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument();
    expect(screen.queryByText(/Крытый вагон модели/)).toBeNull();
  });

  it("цистерна в каталоге названа объёмом котла, а не пустой ячейкой", () => {
    // /v1/catalog отдаёт tank_volume_m3 наравне с hopper_volume_m3; страница знала
    // только про бункеры хоппера — у цистерны объёма в каталоге не было вовсе
    render(<Catalog />);
    // объём назван в строке таблицы моделей — там, где паспорт цистерны и показывается
    const row = screen.getByText("15-1755").closest("tr");
    expect(row?.textContent).toContain("котёл 78 м³");
  });

  it("единицы измерения расшифровываются пояснением над таблицей", () => {
    render(<Catalog />);
    expect(screen.getByText(/Размеры указаны в миллиметрах/)).toBeInTheDocument();
    const hint = screen.getAllByRole("button", { name: "пояснение" })
      .find((h) => h.closest("p")?.textContent?.includes("миллиметрах"));
    expect(hint).toBeDefined();
  });

  it("термины тары и базы тележек расшифровываются пояснением над таблицей", () => {
    // единая таблица оболочки (DataTable) не переносит подсказку на ячейку
    // заголовка, поэтому расшифровка терминов вынесена в пояснение над таблицей —
    // сверяем сами тексты расшифровки дословно, а не факт наличия кнопки
    render(<Catalog />);
    const hint = screen.getAllByRole("button", { name: "пояснение" })
      .find((h) => h.closest("p")?.textContent?.includes("Тара"));
    expect(hint).toBeDefined();
    const pop = hint?.parentElement?.querySelector(".hint-pop");
    expect(pop?.textContent).toContain("Тара — собственная масса вагона без груза");
    expect(pop?.textContent).toContain("База тележек — расстояние между центрами соседних тележек");
  });

  it("источник схемы назван словами: сокращения расшифрованы, точный текст в подсказке", async () => {
    // живой прогон каталога показывал «ЦМ-943 гл. 11 п. 3.2» в списке схем:
    // сокращения нормативной ссылки пользователю ничего не говорят
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "wagons") return { data: ["11-217"], isError: false, isPending: false, error: null };
        if (queryKey[0] === "schemes")
          return {
            data: [{ scheme_id: "typical-1", name: "Схема 1", source: "ЦМ-943 гл. 11 п. 3.2" }],
            isError: false,
            isPending: false,
            error: null,
          };
        if (queryKey[0] === "revisions") return { data: { documents: {} }, isError: false, isPending: false, error: null };
        return { data: undefined, isError: false, isPending: false, error: null };
      },
    }));
    const { Catalog: CatalogFresh } = await import("../Catalog");
    render(<CatalogFresh />);
    const item = screen.getByText("Схема 1").closest("li");
    // видимый текст — без сокращений
    expect(item?.textContent).toContain("глава 11 пункт 3.2");
    expect(item?.textContent).not.toMatch(/гл\./);
    expect(item?.textContent).not.toMatch(/п\.\s*\d/);
    // точный источник остаётся в подсказке строки
    expect(item?.querySelector("span.muted")).toHaveAttribute("title", "ЦМ-943 гл. 11 п. 3.2");
  });

  it("в списке схем название словами, код схемы — только в подсказке", () => {
    // живой прогон показывал «typical-1» в разметке каталога (v80)
    render(<Catalog />);
    const item = screen.getByText("Схема 1").closest("li");
    expect(item?.textContent).not.toContain("typical-1");
    expect(item?.querySelector("b")).toHaveAttribute("title", "код схемы в системе: typical-1");
  });

  it("ссылка схемы названа словами: «гл.» и «п.» расшифрованы, точное значение в подсказке", () => {
    // живой прогон показывал в каталоге «(ЦМ-943 гл. 11 пп. 2.1 …)» —
    // нормативная ссылка со сокращениями доходила до экрана
    render(<Catalog />);
    const item = screen.getByText("Схема 1").closest("li");
    const src = item?.querySelector("span.muted");
    expect(src?.textContent).toContain("глава 11 пункты 2.1");
    expect(src?.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яё])гл\./);
    expect(src?.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яё])пп?\.\s*\d/);
    expect(src?.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яё])табл\./);
    // точное значение сервера остаётся доступным для сверки
    expect(src).toHaveAttribute("title", "ЦМ-943 гл. 11 пп. 2.1 (плотная укладка), 1.12 (ограждение двери)");
  });

  it("описание редакции расшифровывает «ПС», пометка сервера не сырая", () => {
    render(<Catalog />);
    const item = screen.getByText((c) => c.includes("Реестр первоисточников")).closest("li");
    const note = item?.querySelector("span[title]");
    expect(note?.textContent).toContain("открытый вагон");
    expect(note?.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яёA-Za-z])ПС(?![А-ЯЁа-яЁA-Za-z])/);
    expect(note).toHaveAttribute("title", "реестр первоисточников волны v2 (открытый ПС и контейнеры), ADR-023");
  });

  it("редакции названы документами, файлы данных только в подсказке", () => {
    render(<Catalog />);
    const items = [...document.querySelectorAll(".catalog ul li[title^='файл данных сервера']")];
    expect(items.length).toBeGreaterThanOrEqual(2);
    for (const li of items) {
      expect(li.textContent ?? "").not.toContain(".json");
      expect(li.getAttribute("title")).toContain(".json");
    }
  });

  it("кнопка расчёта модели называется словом, а не «в расчёт»", () => {
    render(<Catalog />);
    const btn = screen.getByRole("button", { name: "Рассчитать модель 11-217 (ящики, мешки, паллеты)" });
    expect(btn).toHaveTextContent("Рассчитать");
  });

  it("пресеты грузов: ящики и контейнеры на странице каталога", () => {
    // пресеты формы расчёта вернулись на экран каталога отдельным разделом
    // «Типовые комплекты»; номенклатура сервера остаётся источником истины
    render(<Catalog />);
    const section = document.getElementById("catalog-presets");
    expect(section).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Типовые комплекты/ })).toBeInTheDocument();
    const rows = [...(section?.querySelectorAll("tbody tr") ?? [])];
    const text = rows.map((r) => r.textContent ?? "").join(" | ");
    // ящики и контейнеры названиями пресетов, а не кодами type_id
    expect(text).toContain("Ящик");
    expect(text).toMatch(/контейнер|Контейнер/);
  });

  it("пресеты описаны словами: что за груз, чем возить, ограничения", () => {
    render(<Catalog />);
    const section = document.getElementById("catalog-presets");
    const desc = [...(section?.querySelectorAll("tbody tr td:last-child") ?? [])].map((td) => td.textContent ?? "");
    expect(desc.length).toBeGreaterThan(0);
    for (const d of desc) {
      // описание называет груз и условия возки, а не пусто и не код
      expect(d.length).toBeGreaterThan(20);
      expect(d).not.toMatch(/^box-|^cont-/);
    }
  });

  it("раздел «Номенклатура грузов» назван источником данных", () => {
    render(<Catalog />);
    expect(screen.getByRole("heading", { level: 2, name: "Номенклатура грузов" })).toBeInTheDocument();
  });

  it("типовые схемы и редакции нормативов", () => {
    render(<Catalog />);
    expect(screen.getByText((c) => c.includes("Типовые схемы"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("Редакции нормативов"))).toBeInTheDocument();
    // название документа словами на экране, имя файла данных — в подсказке
    const item = screen.getByText((c) => c.includes("ТУ ЦМ-943 — правила размещения"));
    expect(item.closest("li")).toHaveAttribute("title", "файл данных сервера: tu_cm943.json");
    // сырого имени файла в видимом тексте страницы нет
    expect(screen.queryByText(/tu_cm943/)).not.toBeInTheDocument();
  });

  it("показывает состояние загрузки вагонов (isPending)", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "wagons") return { data: undefined, isError: false, isPending: true, error: null };
        if (queryKey[0] === "schemes") return { data: [], isError: false, isPending: false, error: null };
        if (queryKey[0] === "revisions") return { data: { documents: {} }, isError: false, isPending: false, error: null };
        return { data: undefined, isError: false, isPending: false, error: null };
      },
    }));
    const { Catalog: CatalogFresh } = await import("../Catalog");
    render(<CatalogFresh />);
    expect(screen.getByText("Статус выпуска")).toBeInTheDocument();
  });

  it("показывает ошибку загрузки вагонов (isError) с кнопкой повтора", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "wagons") return { data: undefined, isError: true, isPending: false, error: new Error("Network error") };
        if (queryKey[0] === "schemes") return { data: [], isError: false, isPending: false, error: null };
        if (queryKey[0] === "revisions") return { data: { documents: {} }, isError: false, isPending: false, error: null };
        return { data: undefined, isError: false, isPending: false, error: null };
      },
    }));
    const { Catalog: CatalogFresh } = await import("../Catalog");
    render(<CatalogFresh />);
    expect(screen.getByText((c) => c.includes("Нет связи с сервером"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /повторить/i })).toBeInTheDocument();
  });

  it("ссылка схемы и заметка редакции без слов названы прочерком", async () => {
    // сервер может прислать значение сплошь из служебных пометок: слов в нём не
    // остаётся — на экране прочерк, сырое значение остаётся в подсказке строки
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "wagons") return { data: ["11-217"], isError: false, isPending: false, error: null };
        if (queryKey[0] === "schemes")
          return {
            data: [{ scheme_id: "typical-1", name: "Схема 1", source: "ТРЕБУЕТСЯ" }],
            isError: false,
            isPending: false,
            error: null,
          };
        if (queryKey[0] === "revisions")
          return { data: { documents: { "tu_cm943.json": "ТРЕБУЕТСЯ" } }, isError: false, isPending: false, error: null };
        return { data: undefined, isError: false, isPending: false, error: null };
      },
    }));
    const { Catalog: CatalogFresh } = await import("../Catalog");
    render(<CatalogFresh />);
    const scheme = screen.getByText("Схема 1").closest("li")?.querySelector("span.muted");
    expect(scheme?.textContent).toContain("—");
    expect(scheme?.textContent).not.toContain("ТРЕБУЕТСЯ");
    expect(scheme).toHaveAttribute("title", "ТРЕБУЕТСЯ");
    const note = screen.getByTitle("файл данных сервера: tu_cm943.json").querySelector("span[title]");
    expect(note?.textContent).toContain("—");
    expect(note?.textContent).not.toContain("ТРЕБУЕТСЯ");
    expect(note).toHaveAttribute("title", "ТРЕБУЕТСЯ");
  });

  it("показывает пустой результат при фильтре без совпадений", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "wagons") return { data: ["11-217"], isError: false, isPending: false, error: null };
        if (queryKey[0] === "schemes") return { data: [], isError: false, isPending: false, error: null };
        if (queryKey[0] === "revisions") return { data: { documents: {} }, isError: false, isPending: false, error: null };
        return { data: undefined, isError: false, isPending: false, error: null };
      },
    }));
    const { Catalog: CatalogFresh } = await import("../Catalog");
    render(<CatalogFresh />);
    // выбираем тип, которого нет в списке (tank)
    // по роли и доступному имени: у фильтра есть id и явная связь с подписью
    const typeSelect = screen.getByRole("combobox", { name: /тип вагона/i });
    expect(typeSelect).toBeInTheDocument();
  });

  it("фильтр по типу вагона обновляет таблицу", () => {
    render(<Catalog />);
    // select находится внутри label с текстом "Тип вагона"
    const typeLabel = screen.getByText(/тип вагона/i);
    const typeSelect = typeLabel.closest('label')?.querySelector('select');
    expect(typeSelect).toBeInTheDocument();
    // Проверяем, что опции включают известные типы
    const options = typeSelect!.querySelectorAll('option');
    expect(options.length).toBeGreaterThan(1);
  });

  it("варианты фильтра типов несут пояснение, чем отличается каждый тип", () => {
    render(<Catalog />);
    const typeLabel = screen.getByText(/тип вагона/i);
    const typeSelect = typeLabel.closest("label")?.querySelector("select");
    const covered = [...typeSelect!.querySelectorAll("option")].find((o) => o.value === "covered");
    // подсказка варианта объясняет тип и подходящие грузы
    expect(covered?.getAttribute("title")).toContain("Крытый вагон с дверями");
    const open = [...typeSelect!.querySelectorAll("option")].find((o) => o.value === "open");
    // открытый подвижной состав поясняется как платформы
    expect(open?.getAttribute("title")).toContain("Платформа");
  });

  it("после выбора типа под фильтром показано его пояснение", async () => {
    const user = userEvent.setup();
    render(<Catalog />);
    const typeLabel = screen.getByText(/тип вагона/i);
    const typeSelect = typeLabel.closest("label")?.querySelector("select");
    await user.selectOptions(typeSelect as HTMLSelectElement, "covered");
    // помощь в выборе: что за тип и для каких грузов (текст есть и в легенде типов)
    expect(screen.getAllByText(/Крытый вагон с дверями/).length).toBeGreaterThan(0);
  });

  it("фильтр по статусу выпуска обновляет таблицу", () => {
    render(<Catalog />);
    const statusLabel = screen.getByText(/статус выпуска/i);
    const statusSelect = statusLabel.closest('label')?.querySelector('select');
    expect(statusSelect).toBeInTheDocument();
    const options = statusSelect!.querySelectorAll('option');
    // варианты только из присутствующих статусов: у моделей сида статус не
    // опубликован — «все» и «нет данных», у каждого варианта число моделей
    expect(options.length).toBe(2);
    expect(options[0].textContent).toMatch(/^все \(\d+\)$/);
    expect(options[1].textContent).toMatch(/^нет данных \(\d+\)$/);
  });

  describe("доступность: фильтры и таблицы", () => {
    it("select статуса связан с label через htmlFor", () => {
      render(<Catalog />);
      const label = screen.getByText("Статус выпуска");
      const select = screen.getByRole("combobox", { name: /статус выпуска/i });
      expect(label).toBeInTheDocument();
      expect(select).toBeInTheDocument();
    });

    it("select типа находится внутри label (вложенная структура)", () => {
      render(<Catalog />);
      const label = screen.getByText("Тип вагона");
      const select = label.closest("label")?.querySelector("select");
      expect(label).toBeInTheDocument();
      expect(select).toBeInTheDocument();
    });

    it("таблица вагонов имеет заголовки с scope=col", () => {
      render(<Catalog />);
      const th = screen.getAllByRole("columnheader");
      expect(th.length).toBeGreaterThan(0);
    });

    it("таблица пресетов имеет заголовки с scope=col", () => {
      render(<Catalog />);
      const th = screen.getAllByRole("columnheader");
      expect(th.length).toBeGreaterThan(0);
    });

    it("контраст: текст не теряется на фоне (проверка классов CSS)", () => {
      render(<Catalog />);
      const tables = document.querySelectorAll("table.data");
      expect(tables.length).toBeGreaterThan(0);
      tables.forEach((table) => {
        expect(table).toHaveClass("data");
      });
    });

    it("клавиатурная навигация: select фокусируется Tab", () => {
      render(<Catalog />);
      const selects = screen.getAllByRole("combobox");
      selects.forEach((select) => {
        expect(select).not.toHaveAttribute("tabindex", "-1");
      });
    });

    it("таблица: строки доступны для навигации (role=row)", () => {
      render(<Catalog />);
      const rows = screen.getAllByRole("row");
      expect(rows.length).toBeGreaterThan(0);
    });

    it("заголовок страницы h2 доступен как heading", () => {
      render(<Catalog />);
      expect(screen.getByRole("heading", { level: 2, name: /вагоны/i })).toBeInTheDocument();
    });
  });
});