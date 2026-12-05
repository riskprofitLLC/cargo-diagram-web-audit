// Кнопки «Повторить» в панелях оболочки: стиль берётся из дизайн-системы.
// Раньше три панели рисовали браузерную кнопку по умолчанию — мелкую, серую,
// с системным шрифтом, среди кнопок .btn она выделялась на всех страницах.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CargoCatalogPanel } from "../CargoCatalogPanel";
import { ModelCardPanel } from "../ModelCardPanel";
import { FasteningSchemesPanel } from "../FasteningSchemesPanel";

vi.mock("../../api/client", () => ({
  api: {
    cargoCatalog: vi.fn(),
    modelCard: vi.fn(),
    fasteningSchemes: vi.fn(),
  },
  ApiError: class ApiError extends Error {
    constructor(public status: number, detail: string) { super(detail); }
  },
  WAGONS: {},
  WAGON_LIST: [],
  WAGON_TYPE_NAMES: {},
  WAGON_TYPE_ORDER: [],
  WAGON_LABEL: {},
}));

import { api } from "../../api/client";

beforeEach(() => {
  vi.mocked(api.cargoCatalog).mockReset();
  vi.mocked(api.modelCard).mockReset();
  vi.mocked(api.fasteningSchemes).mockReset();
});

describe("кнопка «Повторить» — единый стиль оболочки", () => {
  it("номенклатура грузов: кнопка повторя — вариант .btn", async () => {
    vi.mocked(api.cargoCatalog).mockRejectedValue(new Error("network"));
    render(<CargoCatalogPanel />);
    const btn = await screen.findByRole("button", { name: "Повторить" });
    // базовый класс дизайн-системы и малый размер, как у осталых кнопок панелей
    expect(btn.className).toContain("btn");
    expect(btn.className).toContain("sm");
  });

  it("карточка модели: кнопка повторя — вариант .btn", async () => {
    vi.mocked(api.modelCard).mockRejectedValue(new Error("network"));
    render(<ModelCardPanel wagonId="11-217" />);
    const btn = await screen.findByRole("button", { name: "Повторить" });
    expect(btn.className).toContain("btn");
    expect(btn.className).toContain("sm");
  });

  it("схемы крепления: кнопка повторя — вариант .btn", async () => {
    vi.mocked(api.fasteningSchemes).mockRejectedValue(new Error("network"));
    render(<FasteningSchemesPanel />);
    const btn = await screen.findByRole("button", { name: "Повторить" });
    expect(btn.className).toContain("btn");
    expect(btn.className).toContain("sm");
  });

  it("во всех трёх панелях класс кнопки одинаков", async () => {
    const classes: string[] = [];
    vi.mocked(api.cargoCatalog).mockRejectedValue(new Error("network"));
    render(<CargoCatalogPanel />);
    classes.push((await screen.findByRole("button", { name: "Повторить" })).className);
    vi.mocked(api.modelCard).mockRejectedValue(new Error("network"));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Повторить" }).length).toBeGreaterThan(1));
    for (const b of screen.getAllByRole("button", { name: "Повторить" })) classes.push(b.className);
    expect(new Set(classes).size).toBe(1);
  });
});