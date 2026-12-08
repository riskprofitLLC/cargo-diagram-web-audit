// Catalog: фильтры, офлайн-фолбэк списка моделей, неизвестные типы/статусы, повторы запросов.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { OTHER_WAGONS } from "../../components/labels";

// дочерние панели каталога не относятся к этой группе тестов
vi.mock("../../components/CatalogPanel", () => ({
  CatalogPanel: () => <div data-testid="catalog-panel" />,
}));
vi.mock("../../components/FasteningSchemesPanel", () => ({
  FasteningSchemesPanel: () => <div />,
}));
vi.mock("../../components/CargoCatalogPanel", () => ({
  CargoCatalogPanel: () => <div />,
}));
vi.mock("../../components/RecommendItemPanel", () => ({
  RecommendItemPanel: () => <div />,
}));
vi.mock("../../components/WagonsForPanel", () => ({
  WagonsForPanel: () => <div />,
}));
vi.mock("../../components/ModelCardPanel", () => ({
  ModelCardPanel: () => <div />,
}));
vi.mock("../../components/RecommendPanel", () => ({
  RecommendPanel: () => <div />,
}));

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function mockQuery(wagons: unknown, schemes: unknown, revisions: unknown) {
  vi.resetModules();
  vi.doMock("@tanstack/react-query", () => ({
    useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
      const base = { isPending: false, error: null };
      if (queryKey[0] === "wagons") return { ...base, data: wagons, isError: false };
      if (queryKey[0] === "schemes") return { ...base, data: schemes, isError: false };
      if (queryKey[0] === "revisions") return { ...base, data: revisions, isError: false };
      return { ...base, data: undefined, isError: false };
    },
  }));
}

describe("Catalog — фильтры", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("выбор типа фильтрует таблицу моделей", async () => {
    mockQuery(["11-217", "13-401"], [], { documents: {} });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    // до фильтра — обе модели
    expect(screen.getByText("11-217")).toBeInTheDocument();
    expect(screen.getByText("13-401")).toBeInTheDocument();
    const typeSelect = screen.getByText(/тип вагона/i).closest("label")!.querySelector("select")!;
    await userEvent.selectOptions(typeSelect, "open");
    expect(screen.queryByText("11-217")).toBeNull();
    expect(screen.getByText("13-401")).toBeInTheDocument();
   // приёмка блока ввода: заголовок называет число показанных моделей — иначе
   // при фильтре он обещает весь каталог, а в таблице остаётся одна строка
   expect(screen.getByText(/Вагоны \(/)).toHaveTextContent("Вагоны (1 моделей)");
  });

  it("выбор статуса выпуска фильтрует таблицу моделей", async () => {
    mockQuery(["11-217", "13-401"], [], { documents: {} });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const statusSelect = screen.getByRole("combobox", { name: /статус выпуска/i });
    // варианты только из присутствующих статусов: в сид-справочнике
    // production_status не задан → «все» и «нет данных», «в производстве» нет
    const values = Array.from(statusSelect.querySelectorAll("option")).map((o) => o.value);
    expect(values).toEqual(["all", "unknown"]);
    // выбор оставшегося статуса оставляет обе модели сида: их статус не опубликован
    await userEvent.selectOptions(statusSelect, "unknown");
    expect(screen.getByText("11-217")).toBeInTheDocument();
    expect(screen.getByText("13-401")).toBeInTheDocument();
  });

    it("над таблицей — легенда: чем отличается каждый тип и для каких грузов", async () => {
    mockQuery(["11-217"], [], { documents: {} });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    for (const name of ["крытый", "платформа", "полувагон", "думпкар", "цистерна", "хоппер"]) {
      expect(screen.getByText((_, el) => el?.tagName === "B" && el?.textContent === name)).toBeInTheDocument();
    }
    // пояснение каждого типа выведено полностью, а не общими словами
    expect(screen.getByText(/Платформа без крыши и стенок/)).toBeInTheDocument();
    expect(screen.getByText(/Цистерна — для наливных грузов/)).toBeInTheDocument();
  });

  it("неизвестный id из /v1/wagons получает заглушку типа other", async () => {
    mockQuery(["99-999"], [], { documents: {} });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getAllByText("99-999").length).toBeGreaterThan(0);
    // неизвестный тип — общим названием из словаря, сырой код в текст не идёт
    expect(screen.getByText(OTHER_WAGONS)).toBeInTheDocument();
    expect(screen.queryByText("other")).not.toBeInTheDocument();
  });
});

describe("Catalog — состояния запросов", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("ошибка схем → сообщение и кнопка повтора", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
        isPending: false, error: null,
        data: queryKey[0] === "wagons" ? ["11-217"] : undefined,
        isError: queryKey[0] === "schemes",
      }),
    }));
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByText(/Схемы недоступны/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /повторить запрос схем/i })).toBeInTheDocument();
  });

  it("ошибка редакций → сообщение и кнопка повтора", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
        isPending: false, error: null,
        data: queryKey[0] === "wagons" ? ["11-217"] : undefined,
        isError: queryKey[0] === "revisions",
      }),
    }));
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByText(/Редакции нормативов недоступны/)).toBeInTheDocument();
  });

  it("ревизии без данных — список редакций не рендерится", async () => {
    mockQuery(["11-217"], [], undefined);
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.queryByText(/^ТУ ЦМ-943$/)).toBeNull();
  });

  it("v82: редакции названы документами, имена файлов данных остаются в подсказке", async () => {
    // сервер отдаёт имена файлов хранилища («tu_cm943.json») — для пользователя
    // это внутренний идентификатор, на виду называем документ
    mockQuery(["11-217"], [], {
      documents: {
        "tu_cm943.json": "текстовая база КонсультантПлюс; изм. 23.10.2017",
        "open_ps_sources.json": "реестр первоисточников волны v2",
      },
    });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    await waitFor(() =>
      expect(screen.getByText(/ТУ ЦМ-943 — правила размещения и крепления грузов/)).toBeInTheDocument(),
    );
    expect(screen.getByText((t) => t.includes("Реестр первоисточников по открытому"))).toBeInTheDocument();
    // точные имена файлов остаются в подсказке строки для сверки с сервером
    expect(screen.getByTitle("файл данных сервера: tu_cm943.json")).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).not.toContain("tu_cm943.json");
    expect(text).not.toContain("open_ps_sources.json");
  });

  it("сокращение «ПС» в заметке редакции раскрыто при показе", async () => {
    // заметки приходят с сервера и могут нести жаргон: на экране — слова
    mockQuery(["11-217"], [], {
      documents: { "open_ps_sources.json": "реестр первоисточников (открытый ПС и контейнеры)" },
    });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    // «открытый ПС» называем родом вагона: жаргон на экран не уходит
    expect(screen.getByText(/открытый вагон и контейнеры/)).toBeInTheDocument();
    expect(screen.queryByText(/\bПС\b/)).not.toBeInTheDocument();
  });

  it("сокращения «гл.» и «п.» в заметке редакции раскрыты при показе", async () => {
    // заметка редакции — нормативная ссылка: сокращения глав и пунктов
    // раскрываем общим словарём панели, на экране остаются слова
    mockQuery(["11-217"], [], {
      documents: { "tu_cm943.json": "ТУ ЦМ-943 гл. 11 п. 3.1 (укладка пакетов), изм. 2017" },
    });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByText(/ТУ ЦМ-943 глава 11 пункт 3.1 \(укладка пакетов\), изм. 2017/)).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/гл\./);
    expect(text).not.toMatch(/(^|[^А-ЯЁа-яё])п\. \d/);
  });

  it("пустой список схем — заголовок есть, списка нет", async () => {
    mockQuery(["11-217"], [], { documents: {} });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByText(/Типовые схемы/)).toBeInTheDocument();
  });

  it("источник типовой схемы показан словами, без сокращений «гл.» и «п.»", async () => {
    // сервер отдаёт источник схемой нормативной ссылки с сокращениями —
    // на экране остаются расшифрованные слова, как в панели схем крепления
    mockQuery(["11-217"], [{ scheme_id: "typical-1", name: "Схема 1", source: "ЦМ-943 гл. 11 п. 3.1 (укладка)" }], {
      documents: {},
    });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByText(/\(ЦМ-943 глава 11 пункт 3.1 \(укладка\)\)/)).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/гл\./);
  });

  it("пустой источник схемы и заметка редакции названы прочерком", async () => {
    // сервер мог не заполнить поле — на экране причина («—»), не пустое место
    mockQuery(["11-217"], [{ scheme_id: "typical-2", name: "Схема 2", source: "" }], {
      documents: { "tu_cm943.json": "" },
    });
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByText(/\(—\)/)).toBeInTheDocument();
    expect(screen.getByTitle("файл данных сервера: tu_cm943.json")).toBeInTheDocument();
  });
});

describe("Catalog — настоящие запросы (queryFn) и повторы", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("wagons/schemes/revisions грузятся с сервера и попадают на страницу", async () => {
    vi.doUnmock("@tanstack/react-query");
    vi.resetModules();
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(String(url));
      if (String(url).endsWith("/v1/wagons")) return json(200,
["11-217"]);
      if (String(url).endsWith("/v1/schemes")) return json(200,
[{ scheme_id:
"typical-1", name:
"Схема 1", source:
"ТУ" }]);
      // ключи документов — имена файлов, как отдаёт сервер
      return json(200,
{ documents:
{ "tu_cm943.json":
"текстовая база с отметками, изм. 2017" } });
    }));
    const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
    const { Catalog: C } = await import("../Catalog");
    render(<QueryClientProvider client={new QueryClient()}><C /></QueryClientProvider>);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    console.log("DBG calls:", JSON.stringify(calls));
    await waitFor(() => expect(screen.getByText(/Типовые схемы/)).toBeInTheDocument());
    // название документа словами на экране; имя файла данных — в подсказке
    await waitFor(() => expect(screen.getByText(/текстовая база с отметками/)).toBeInTheDocument());
    expect(screen.getByText(/текстовая база с отметками/).closest("li")).toHaveAttribute(
      "title",
      "файл данных сервера: tu_cm943.json",
    );
    expect(calls.some((u) => u.endsWith("/v1/wagons"))).toBe(true);
    expect(calls.some((u) => u.endsWith("/v1/schemes"))).toBe(true);
    expect(calls.some((u) => u.endsWith("/v1/norms/revisions"))).toBe(true);
  });

  it("кнопка «Повторить» у схем вызывает refetch", async () => {
    const refetch = vi.fn();
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => ({
        isPending:
false, error:
null,
        data: queryKey[0] === "wagons" ?
["11-217"] :
undefined,
        isError: queryKey[0] === "schemes",
        refetch,
      }),
    }));
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    await userEvent.click(screen.getByRole("button", { name:
/повторить запрос схем/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it("кнопка «Повторить» у редакций вызывает refetch", async () => {
    const refetch = vi.fn();
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => ({
        isPending:
false, error:
null,
        data: queryKey[0] === "wagons" ?
["11-217"] :
undefined,
        isError: queryKey[0] === "revisions",
        refetch,
      }),
    }));
    const { Catalog: C } = await import("../Catalog");
render(<C />);
await userEvent.click(
screen.getByRole(
"button",
{ name:/повторить запрос редакций/i
}));
expect(refetch).toHaveBeenCalled();
});
});

describe("Catalog — повтор запроса вагонов", () => {
  it("кнопка «Повторить» у вагонов вызывает refetch", async () => {
    const refetch = vi.fn();
    vi.resetModules();
vi.doMock(
"@tanstack/react-query",
() =>
({
useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
isPending: false,
error: null,
data: queryKey[0] === "wagons" ? undefined : undefined,
isError: queryKey[0] === "wagons",
refetch,
}),
}));
const { Catalog: C } =
await import("../Catalog");
render(<C />);
await userEvent.click(
screen.getByRole(
"button",
{ name:/повторить запрос вагонов/i
}));
expect(refetch).toHaveBeenCalled();
});
});

describe("Catalog — полный встроенный справочник (офлайн)", () => {
  beforeEach(() => { vi.resetModules(); });

  it("без /v1/wagons показываем все модели клиента: цистерны, хопперы, полувагоны", async () => {
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => ({
        isPending:
false, error:
null,
        data: queryKey[0] === "wagons" ?
undefined :
queryKey[0] === "schemes" ?
[] :
{ documents:
{} },
        isError:
false,
      }),
    }));
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    // цистерна и хоппер из сид-справочника
    expect(screen.getByText("15-1755")).toBeInTheDocument();
    expect(screen.getByText("19-752")).toBeInTheDocument();
    // полувагон со стенками
    expect(screen.getByText(/стенки 2365/)).toBeInTheDocument();
    // тип «другие» в фильтре и группировка по типам в сводке
    const selects = screen.getAllByRole("combobox");
    const options = Array.from(selects[1].querySelectorAll("option")).map((o) => o.value);
    expect(options).toContain("tank");
    expect(options).toContain("hopper");
  });

  it("сводка по родам и статусам выпуска строится по всем моделям", async () => {
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => ({
        isPending:
false, error:
null,
        data: queryKey[0] === "wagons" ?
undefined :
queryKey[0] === "schemes" ?
[] :
{ documents:
{} },
        isError:
false,
      }),
    }));
    const { Catalog: C } = await import("../Catalog");
render(<C />);
const summary =
document.querySelector(
".catalog p.muted");
expect(summary?.textContent).toContain(
"крытые");
expect(summary?.textContent).toContain(
"хопперы");
});
});
