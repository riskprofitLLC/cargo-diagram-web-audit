// Каталог по разделам (этап 4): внутренняя навигация, якоря и порядок разделов.
// Раньше экран был одной лентой из восьми несвязанных блоков — теперь четыре
// именованных раздела с закреплённым меню и переходами к нужному месту.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    isPending: false,
    error: null,
    isError: false,
    data:
      queryKey[0] === "wagons"
        ? ["11-217"]
        : queryKey[0] === "schemes"
          ? []
          : { documents: {} },
  }),
}));

vi.mock("../../api/client", () => ({
  api: { wagons: vi.fn(), schemes: vi.fn(), revisions: vi.fn(), catalog: vi.fn() },
  WAGON_LIST: [
    {
      wagon_id: "11-217",
      type: "covered",
      name: "Крытый вагон модели 11-217",
      inner: { length: 13844, width: 2764, height: 2737 },
      payload_t: 68,
      tare_t: 24,
    },
  ],
}));
vi.mock("../../components/CatalogPanel", () => ({ CatalogPanel: () => <div /> }));
vi.mock("../../components/FasteningSchemesPanel", () => ({ FasteningSchemesPanel: () => <div /> }));
vi.mock("../../components/CargoCatalogPanel", () => ({ CargoCatalogPanel: () => <div /> }));
vi.mock("../../components/RecommendItemPanel", () => ({ RecommendItemPanel: () => <div /> }));
vi.mock("../../components/WagonsForPanel", () => ({ WagonsForPanel: () => <div /> }));
vi.mock("../../components/ModelCardPanel", () => ({ ModelCardPanel: () => <div /> }));
vi.mock("../../components/RecommendPanel", () => ({ RecommendPanel: () => <div /> }));

describe("Каталог — разделы и навигация", () => {

  it("меню разделов названо и содержит пять разделов", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    expect(screen.getByRole("navigation", { name:"Разделы каталога" })).toBeInTheDocument();
    for (const label of ["Модели","Грузы","Комплекты","Схемы крепления","Редакции"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  });

  it("разделы имеют якоря и заголовки второго уровня", async () => {
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    for (const id of ["catalog-models","catalog-cargo","catalog-presets","catalog-schemes","catalog-revisions"]) {
      expect(document.getElementById(id)).toBeInTheDocument();
    }
    // типовые комплекты стоят рядом с номенклатурой грузов, а не в конце экрана
    const cargo = document.getElementById("catalog-cargo")!;
    const presets = document.getElementById("catalog-presets")!;
    expect(presets.compareDocumentPosition(cargo) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: /Вагоны/ })).toBeInTheDocument();
  });

  it("активный раздел помечен aria-current", async () => {
    const user = userEvent.setup();
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    const models = screen.getByRole("button", { name:"Модели" });
    expect(models).toHaveAttribute("aria-current", "true");
    const cargo = screen.getByRole("button", { name:"Грузы" });
    await user.click(cargo);
    expect(cargo).toHaveAttribute("aria-current", "true");
    expect(models).not.toHaveAttribute("aria-current", "true");
  });

  it("переход к разделу прокручивает к его якорю", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const user = userEvent.setup();
    const { Catalog } = await import("../Catalog");
    render(<Catalog />);
    await user.click(screen.getByRole("button", { name:"Редакции" }));
    expect(scrollIntoView).toHaveBeenCalled();
  });
});
