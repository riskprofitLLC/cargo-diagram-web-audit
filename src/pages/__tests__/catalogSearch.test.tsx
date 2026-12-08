// Каталог: поиск модели, выбор модели в расчёт и сводка по типам ПС (v73).
// Каталог из сотен моделей листали глазами — строка поиска и кнопка
// «в расчёт» закрывают путь «нашёл модель → считает ею».
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";

const CATALOG = {
  wagons: [
    { wagon_id: "11-217", type: "covered", payload_t: 68,
      inner_mm: { length: 13844, width: 2764, height: 2737 },
      production_status: "in_production", cargo_categories: [] },
    { wagon_id: "15-1001", type: "tank", payload_t: 66,
      inner_mm: { length: 11200, width: 3200, height: 3200 },
      production_status: "discontinued", cargo_categories: [] },
    { wagon_id: "19-752", type: "hopper", payload_t: 70,
      inner_mm: { length: 10700, width: 3240, height: 4565 },
      hopper_volume_m3: 94, production_status: "unknown", cargo_categories: [] },
    { wagon_id: "12-132", type: "open", open_kind: "gondola", payload_t: 69,
      inner_mm: { length: 12750, width: 2911 },
      production_status: "in_production", cargo_categories: [] },
    { wagon_id: "13-401", type: "open", open_kind: "platform", payload_t: 71,
      inner_mm: { length: 13300, width: 2770 },
      production_status: "in_production", cargo_categories: [] },
    { wagon_id: "31-673", type: "open", open_kind: "dumpcar", payload_t: 180,
      inner_mm: { length: 12000, width: 3200 }, cargo_categories: [] },
  ],
};

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey?: unknown[] }) => ({
    isPending: false,
    error: null,
    isError: false,
    data:
      queryKey?.[0] === "wagons"
        ? ["11-217", "15-1001", "19-752", "12-132", "13-401", "31-673"]
        : queryKey?.[0] === "catalog"
          ? CATALOG
          : queryKey?.[0] === "schemes"
            ? []
            : { documents: {} },
  }),
}));

vi.mock("../../api/client", () => ({
  api: { wagons: vi.fn(), schemes: vi.fn(), revisions: vi.fn(), catalog: vi.fn() },
  WAGON_LIST: [
    { wagon_id: "11-217", type: "covered", name: "Крытый вагон модели 11-217",
      inner: { length: 13844, width: 2764, height: 2737 }, payload_t: 68, tare_t: 24 },
    { wagon_id: "13-401", type: "open", open_kind: "platform", name: "Платформа модели 13-401",
      inner: { length: 13300, width: 2770 }, payload_t: 71, tare_t: 21 },
  ],
  WAGON_TYPE_NAMES: {
    covered: "Крытые вагоны",
    open: "Открытый подвижной состав",
    gondola: "Полувагоны",
    dumpcar: "Думпкары",
    tank: "Цистерны",
    hopper: "Хопперы",
  },
  WAGON_TYPE_ORDER: ["covered", "open", "gondola", "dumpcar", "tank", "hopper"],
}));
vi.mock("../../components/CatalogPanel", () => ({ CatalogPanel: () => <div /> }));
vi.mock("../../components/FasteningSchemesPanel", () => ({ FasteningSchemesPanel: () => <div /> }));
vi.mock("../../components/CargoCatalogPanel", () => ({ CargoCatalogPanel: () => <div /> }));
vi.mock("../../components/RecommendItemPanel", () => ({ RecommendItemPanel: () => <div /> }));
vi.mock("../../components/WagonsForPanel", () => ({ WagonsForPanel: () => <div /> }));
vi.mock("../../components/ModelCardPanel", () => ({ ModelCardPanel: () => <div /> }));
vi.mock("../../components/RecommendPanel", () => ({ RecommendPanel: () => <div /> }));

function rows(): string[] {
  // первая таблица каталога — модели вагона; вторая — пресеты грузов
  const table = document.querySelector(".catalog table.data");
  return [...(table?.querySelectorAll("tbody tr") ?? [])].map((tr) =>
    (tr.querySelectorAll("td")[0]?.textContent ?? "").trim(),
  );
}

describe("Catalog — поиск, выбор модели и сводка типов", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("поиск по номеру модели оставляет только совпадающие строки", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    expect(rows().length).toBe(6);
    await userEvent.type(screen.getByRole("searchbox", { name: /поиск модели/i }), "11-217");
    expect(rows()).toEqual(["11-217"]);
  });

  it("поиск по названию не зависит от регистра", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    await userEvent.type(screen.getByRole("searchbox", { name: /поиск модели/i }), "ПЛАТФОРМА");
    expect(rows()).toEqual(["13-401"]);
  });

  it("пустой результат поиска назван причиной, а не показан пустой таблицей", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    await userEvent.type(screen.getByRole("searchbox", { name: /поиск модели/i }), "нет-такой-модели");
    expect(rows()).toEqual([]);
    expect(screen.getByText(/Ни одна модель не подходит/i)).toBeInTheDocument();
  });

  it("фильтр по типу и поиск работают вместе", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /тип вагона/i }), "tank");
    expect(rows()).toEqual(["15-1001"]);
    await userEvent.type(screen.getByRole("searchbox", { name: /поиск модели/i }), "19-752");
    expect(rows()).toEqual([]);
  });

  it("кнопка «в расчёт» отдаёт выбранную модель наружу", async () => {
    const { Catalog } = await import("../Catalog");
    const onSelectWagon = vi.fn();
    render(<Catalog onSelectWagon={onSelectWagon} />);
    await userEvent.click(screen.getByRole("button", { name: "Рассчитать модель 19-752 (зерно)" }));
    expect(onSelectWagon).toHaveBeenCalledWith("19-752");
  });

  it("без обработчика выбора кнопка модели не роняет страницу", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    await userEvent.click(screen.getByRole("button", { name: "Рассчитать модель 11-217 (ящики, мешки, паллеты)" }));
    expect(rows()).toContain("11-217");
  });

  it("сводка каталога называет полувагоны словом, а не «полувалоны»", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    const summary = document.querySelector(".catalog p.muted");
    expect(summary?.textContent ?? "").toContain("полувагоны: 1");
    expect(summary?.textContent ?? "").not.toContain("полувалоны");
  });
});
