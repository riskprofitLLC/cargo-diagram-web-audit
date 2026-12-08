// Catalog: типы ПС и паспортные поля из единого каталога сервера (v70).
// До правки модели вне клиентского сида попадали в группу «Другие» и
// выводились нулями в колонках вместо своих характеристик.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { OTHER_WAGONS } from "../../components/labels";

const CATALOG = {
  wagons: [
    {
      wagon_id: "11-217",
      type: "covered",
      payload_t: 68,
      inner_mm: { length: 13844, width: 2764, height: 2737 },
      service_life_years: 32,
      production_status: "in_production",
      cargo_categories: [],
    },
    {
      wagon_id: "15-1001",
      type: "tank",
      payload_t: 66,
      inner_mm: { length: 11200, width: 3200, height: 3200 },
      service_life_years: 28,
      production_status: "discontinued",
      cargo_categories: [],
    },
    {
      wagon_id: "19-752",
      type: "hopper",
      payload_t: 70,
      inner_mm: { length: 10700, width: 3240, height: 4565 },
      hopper_volume_m3: 94,
      service_life_years: 25,
      production_status: "unknown",
      cargo_categories: [],
    },
    {
      wagon_id: "31-673",
      type: "open",
      open_kind: "dumpcar",
      payload_t: 180,
      inner_mm: { length: 12000, width: 3200 },
    },
    {
      // думпкар с опубликованным объёмом кузова
      wagon_id: "31-945-01",
      type: "open",
      open_kind: "dumpcar",
      payload_t: 180,
      inner_mm: { length: 12000, width: 3200 },
      hopper_volume_m3: 45,
    },
    {
      // модель без размеченных габаритов и без сида — только грузоподъёмность
      wagon_id: "40-0001",
      type: "tank",
      payload_t: 60,
      service_life_years: 30,
      production_status: "unknown",
      cargo_categories: [],
    },
    {
      // грузоподъёмность не опубликована — в колонке останется прочерк
      wagon_id: "40-0002",
      type: "tank",
    },
    {
      // статус вне словаря панели: сервер мог добавить свой — вариант показывает как пришёл
      wagon_id: "40-0003",
      type: "tank",
      payload_t: 60,
      production_status: "retired",
    },
  ],
};

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    isPending: false,
    error: null,
    isError: false,
    data:
      queryKey[0] === "wagons"
        ? ["11-217", "15-1001", "19-752", "31-673", "31-945-01", "40-0001", "40-0002", "40-0003", "13-401", "99-999"]
        : queryKey[0] === "catalog"
          ? CATALOG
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
      name: "Крытый вагон 11-217",
      inner: { length: 13844, width: 2764, height: 2737 },
      payload_t: 68,
      tare_t: 24,
      bogie_wheelbase_mm: 10000,
    },
    {
      wagon_id: "13-401",
      type: "open",
      open_kind: "platform",
      name: "Платформа модели 13-401",
      inner: { length: 13300, width: 2770 },
      payload_t: 70,
      tare_t: 21,
      bogie_wheelbase_mm: 9720,
      board_height_mm: 500,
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

function row(id: string): HTMLElement {
  // номер модели и подпись вагона совпадают у модели без названия — берём строку по первому совпадению
  return screen.getAllByText(id)[0].closest("tr") as HTMLElement;
}

describe("Catalog — каталог сервера как источник типов и паспорта", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("цистерна и думпкар из каталога получают свои группы, а не «Другие»", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const typeSelect = screen.getAllByRole("combobox").at(-1) as HTMLSelectElement;
    const labels = Array.from(typeSelect.options).map((o) => o.textContent ?? "");
    expect(labels.some((l) => l.includes("Цистерны"))).toBe(true);
    expect(labels.some((l) => l.includes("Думпкары"))).toBe(true);
    // «Прочие вагоны» остаются только для модели без типа в каталоге и сиде
    const others = labels.find((l) => l.includes(OTHER_WAGONS));
    expect(others).toContain("(1)");
    // в таблице тип показан по каталогу, а не «other»
    expect(row("15-1001").textContent).toContain("Цистерны");
    expect(row("31-673").textContent).toContain("Думпкары");
  });

  it("характеристики из каталога видны, а не опубликованное — прочерк", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    // грузоподъёмность и габариты пришли из каталога
    expect(row("15-1001").textContent).toContain("66");
    expect(row("15-1001").textContent).toContain("11200×3200×3200");
    // тара и база тележек цистерне не опубликованы — прочерк, а не 0
    const cells = Array.from(row("15-1001").querySelectorAll("td")).map((c) => c.textContent);
    expect(cells).toContain("—");
    expect(cells).not.toContain("0");
  });

  it("думпкар и хоппер показывают объём кузова из каталога", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(row("31-673").textContent).toContain("откидные борта");
    // у хоппера нет ни двери, ни борта — объём бункеров вместо прочерка
    expect(row("19-752").textContent).toContain("бункеры 94 м³");
    expect(row("19-752").textContent).toContain("Вагоны-хопперы");
  });

  it("модель без источников — прочерки, а не нули", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const cells = Array.from(row("99-999").querySelectorAll("td")).map((c) => c.textContent);
    expect(cells.slice(1)).not.toContain("0");
    expect(cells).toContain("—");
  });

  it("модель из сида, которой нет в каталоге, сохраняет паспорт клиента", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    // платформа есть только в сиде — тип и борт берём оттуда
    expect(row("13-401").textContent).toContain("борт 500");
    expect(row("13-401").textContent).toContain("13300×2770 (пол)");
  });

  it("думпкар: габариты названы кузовом, а не полом — пола у думпкара нет", async () => {
    // приёмочная проверка зоны «думпкар»: колонка габаритов звала размеры
    // думпкара «полом», хотя характеристики той же модели и подписи плана
    // называют их кузовом (у думпкара пола нет вовсе)
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(row("31-673").textContent).toContain("12000×3200 (кузов)");
    expect(row("31-673").textContent).not.toContain("(пол)");
  });

  it("думпкар с объёмом кузова и модель без габаритов — прочерки там, где нет данных", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    expect(row("31-945-01").textContent).toContain("45 м³");
    // габариты не размечены — прочерк в колонке кузова, а не «0×0»
    expect(row("40-0001").textContent).toContain("—");
    expect(row("40-0001").textContent).not.toContain("0×");
    expect(row("40-0001").textContent).toContain("60");
  });

  it("неопубликованная грузоподъёмность — прочерк, а не ноль", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const cells = Array.from(row("40-0002").querySelectorAll("td")).map((c) => c.textContent);
    expect(cells).toContain("—");
    expect(cells).not.toContain("0");
  });

  it("сводка каталога называет группы по-русски, без служебных типов", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const summary = document.querySelector(".catalog-section-models > p.muted")?.textContent ?? "";
    // платформы из каталога приходят типом open — в сводке должно быть «платформы»
    expect(summary).toContain("платформы:");
    expect(summary).not.toMatch(/\bopen:/);
    expect(summary).toContain("цистерны:");
    expect(summary).toContain("думпкары:");
  });
});

describe("Catalog — фильтр по статусу выпуска", () => {
  it("варианты фильтра называют число моделей и оставляют только свой статус", async () => {
    const { Catalog: C } = await import("../Catalog");
    render(<C />);
    const select = screen.getByRole("combobox", { name: /статус выпуска/i });
    const options = Array.from(select.querySelectorAll("option"));
    // «все» + статусы из данных каталога, включая статус вне словаря панели;
    // у каждого варианта число моделей
    expect(options.length).toBe(5);
    expect(options.map((o) => o.value)).toEqual(["all", "in_production", "discontinued", "unknown", "retired"]);
    for (const o of options) {
      expect(o.textContent).toMatch(/\(\d+\)$/);
    }
    // выбор варианта оставляет ровно столько строк, сколько он назвал
    for (const o of options) {
      const want = Number(/\((\d+)\)$/.exec(o.textContent ?? "")?.[1] ?? "-1");
      fireEvent.change(select, { target: { value: o.value } });
      // первая таблица каталога — модели; вторая — пресеты грузов
      const rows = document.querySelectorAll(".catalog table.data")[0].querySelectorAll("tbody tr");
      expect(rows.length).toBe(want);
      if (o.value === "discontinued") {
        // снятая с производства модель остаётся в таблице со своим статусом
        expect(document.body.textContent).toContain("15-1001");
      }
    }
  });
});
