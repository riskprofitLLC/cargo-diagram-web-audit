// v93: покрытие веток фильтров/экспорта панели остатка и клиента passport-gaps
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@testing-library/jest-dom";
import { PassportGapsPanel } from "../PassportGapsPanel";
import { api } from "../../api/client";
import type { PassportGapsResponse } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: { passportGaps: vi.fn() },
}));

const DATA: PassportGapsResponse = {
  total: 2,
  by_field: { tie_down_devices: 2, "weird_field": 1 },
  filtered: false,
  gaps: [
    { model: "15-1620", fields: ["axle_load_t/wheels", "weird_field"], requirement: "паспорт ПС", searched: "vagon.by", task: "1.4" },
    { model: "11-217", fields: ["tie_down_devices"], requirement: "паспорт ПС", searched: "myrailway.ru", task: "1.4" },
  ],
};

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PassportGapsPanel /></QueryClientProvider>);
}

describe("PassportGapsPanel: фильтры и fallback-подписи (v93)", () => {
  beforeEach(() => vi.mocked(api.passportGaps).mockResolvedValue(DATA));

  it("фильтр по полю передаёт field в запрос", async () => {
    renderPanel();
    await screen.findByText("15-1620");
    fireEvent.change(screen.getByLabelText("Фильтр по полю остатка"), { target: { value: "tie_down_devices" } });
    await waitFor(() => expect(api.passportGaps).toHaveBeenCalledWith("tie_down_devices", undefined));
  });

  it("фильтр по модели передаёт model в запрос", async () => {
    renderPanel();
    await screen.findByText("15-1620");
    fireEvent.change(screen.getByLabelText("Фильтр по модели"), { target: { value: "15-1620" } });
    await waitFor(() => expect(api.passportGaps).toHaveBeenCalledWith(undefined, "15-1620"));
  });

  it("неизвестное поле в by_field рендерится своим именем (fallback ?? f)", async () => {
    renderPanel();
    await screen.findByText("15-1620");
    expect(screen.getAllByText(/weird_field/).length).toBeGreaterThan(0);
  });
});


describe("PassportGapsPanel: пустая агрегация (v93)", () => {
  it("by_field пустой → прочерк вместо списка", async () => {
    vi.mocked(api.passportGaps).mockResolvedValue({ total: 0, by_field: {}, filtered: false, gaps: [] });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><PassportGapsPanel /></QueryClientProvider>);
    expect(await screen.findByText(/Закрывать выгоднее всего:/)).toHaveTextContent("—");
  });
});
