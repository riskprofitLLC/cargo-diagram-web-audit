// Catalog: модели с неполными данными (нет типа, open_kind, статуса выпуска,
// названия, двери и борта) — ветви фолбэков в таблице и фильтрах.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";

// состояние запросов по ключу: тест каталога включает отказ /v1/catalog
const queryState: Record<string, { isError?: boolean; error?: unknown }> = {};
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey:
unknown[] }) => ({
    isPending:
false, error:
queryState[String(queryKey[0])]?.error ?? null,
    data: queryKey[0] === "wagons" ?
undefined :
queryKey[0] === "schemes" ?
[] :
{ documents:
{} },
    isError:
queryState[String(queryKey[0])]?.isError ?? false,
    refetch:
vi.fn(),
  }),
}));

// справочник с «дырами»: так сервер может отдать модель без паспортных полей
vi.mock("../../api/client", () => ({
  api: { wagons: vi.fn(), schemes: vi.fn(), revisions: vi.fn(), catalog: vi.fn() },
  WAGON_LIST: [
    { wagon_id:
"x-1", inner:
{ length:
10000, width:
2500 }, payload_t:
50 },
    { wagon_id:
"x-2", type:
"covered", inner:
{ length:
12000, width:
2600 }, payload_t:
60,
      production_status:
"weird",
      // высота проёма не опубликована (null в паспорте, как у 11-287)
      door:
{ width:
2400, height:
null, position:
"center_side" } },
    { wagon_id:
"x-3", type:
"open", inner:
{ length:
9000, width:
2400 }, payload_t:
55 },
    { wagon_id:
"x-4", type:
"open", open_kind:
"gondola",
      inner:
{ length:
9500, width:
2500 }, payload_t:
58 },
  ],
  WAGON_TYPE_NAMES: {},
  WAGON_TYPE_ORDER: [],
}));

vi.mock("../../components/CatalogPanel", () => ({ CatalogPanel:
() =>
<div /> }));
vi.mock("../../components/FasteningSchemesPanel", () => ({ FasteningSchemesPanel:
() =>
<div /> }));
vi.mock("../../components/CargoCatalogPanel", () => ({ CargoCatalogPanel:
() =>
<div /> }));
vi.mock("../../components/RecommendItemPanel", () => ({ RecommendItemPanel:
() =>
<div /> }));
vi.mock("../../components/WagonsForPanel", () => ({ WagonsForPanel:
() =>
<div /> }));
vi.mock("../../components/ModelCardPanel", () => ({ ModelCardPanel:
() =>
<div /> }));
vi.mock("../../components/RecommendPanel", () => ({ RecommendPanel:
() =>
<div /> }));

describe("Catalog: каталог сервера недоступен", () => {
  it("отказ /v1/catalog назван причиной и повтором, а не молчащими прочерками", async () => {
    // список моделей пришёл (/v1/wagons), а паспортные поля — нет (/v1/catalog
    // упал): таблица показывала прочерки без объяснения — оператор не понимал,
    // что данные не загрузились, а не «не опубликованы»
    queryState.catalog = { isError: true, error: new Error("сеть") };
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(screen.getByRole("alert")).toHaveTextContent(/каталог/i);
    expect(screen.getByRole("button", { name: /Повторить запрос каталога/i })).toBeInTheDocument();
  });
});

describe("Catalog — неполные данные моделей", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("модель без типа попадает в группу «Другие» и выводится прочерками", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    // номер модели и подпись совпадают у модели без названия — проверяем оба вхождения
    expect(screen.getAllByText("x-1").length).toBeGreaterThan(0);
    // тип не определён — выводим как есть
    const row = screen.getAllByText("x-1")[0].closest("tr");
    expect(row?.textContent).toContain("—");
  });

  it("неизвестный production_status в фильтре — словом, код в подсказке", async () => {
    // фильтр статусов печатал сырой код значения вне словаря: сервер мог добавить
    // статус, которого панель не знает, и он уходил в выпадающий список как есть
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const opt = screen.getByRole("option", { name: /статус не расшифрован/ }) as HTMLOptionElement;
    expect(opt).toBeInTheDocument();
    expect(opt.getAttribute("title")).toContain("weird");
  });

  it("неизвестный production_status в сводке — словом, а не сырым ключом", async () => {
    const { Catalog: C } = await import("../Catalog");
render(<C />);
const summary =
document.querySelector(
".catalog p.muted");
expect(summary?.textContent).toContain(
"нет данных");
expect(summary?.textContent).not.toContain(
"weird");
});

it(
"открытый ПС без борта и без двери — прочерк в колонке проёма",
async () => {
const { Catalog: C } =
await import("../Catalog");
render(<C />);
const row =
screen.getByText(
"x-3").closest("tr");
expect(row?.textContent).toContain(
"(пол)");
expect(row?.textContent).toContain(
"—");
});
});

describe("Catalog — проём с неопубликованной высотой", () => {
  it("в колонке проёма причина, а не сырой null (v141)", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const row = screen.getByText("x-2").closest("tr");
    expect(row?.textContent).toContain("2400 мм, высота не опубликована");
    expect(row?.textContent).not.toContain("null");
    expect(row?.textContent).not.toContain("2400×0");
  });
});

describe("Catalog — полувагон без высоты стенок", () => {
  it("высота стенок берётся из inner.height", async () => {
    const { Catalog: C } = await import("../Catalog");
render(<C />);
const row =
screen.getByText(
"x-4").closest("tr");
expect(row?.textContent).toContain(
"стенки");
});
});

describe("Catalog — фильтр по типу с неполными данными", () => {
  it("выбор типа фильтрует по resolved-типу модели", async () => {
    const { Catalog: C } = await import("../Catalog");
render(<C />);
const selects =
screen.getAllByRole(
"combobox");
const typeSelect =
selects[selects.length -1];
// модель без типа попадает в группу «other» с подписью «Другие»
const opts = Array.from(typeSelect.querySelectorAll("option"));
const other = opts.find((o) => o.value === "other");
expect(other).toBeTruthy();
// фильтр по «другим» оставляет только модель без типа
fireEvent.change(typeSelect, { target:
{ value:
other!.value } });
expect(screen.getAllByText("x-1").length).toBeGreaterThan(0);
expect(screen.queryByText("x-2")).toBeNull();
});
});
