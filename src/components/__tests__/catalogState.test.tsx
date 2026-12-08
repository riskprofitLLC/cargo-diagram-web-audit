import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@testing-library/jest-dom";
import { CatalogStatePanel } from "../CatalogStatePanel";
import { api } from "../../api/client";
import type { CatalogState } from "../../api/types";

vi.mock("../../api/client", () => ({ api: { catalogState: vi.fn() } }));

const STATE: CatalogState = {
  total: 694,
  by_type: { tank: 366, open: 206, hopper: 72, covered: 50 },
  by_open_kind: { platform: 87, gondola: 94, dumpcar: 25 },
  second_source_covered: 607,
  second_source_total: 694,
  years_known: 626,
  production_status: { discontinued: 115, unknown: 509, in_production: 70 },
  gaps_total: 648,
};

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CatalogStatePanel /></QueryClientProvider>);
}

describe("CatalogStatePanel (v174)", () => {
  it("показывает сводку состояния каталога", async () => {
    vi.mocked(api.catalogState).mockResolvedValue(STATE);
    renderPanel();
    expect(await screen.findByText(/Моделей:/)).toBeInTheDocument();
    expect(screen.getByText(/второй источник: 607\/694/)).toBeInTheDocument();
    expect(screen.getByText(/остаток реестра: 648/)).toBeInTheDocument();
    // род парка и статусы выпуска — словами общего словаря, не кодами сервера
    const line = screen.getByText(/Моделей:/);
    expect(line).toHaveTextContent("цистерна: 366");
    expect(line).toHaveTextContent("крытый: 50");
    expect(line).not.toHaveTextContent("tank: 366");
    expect(line).toHaveTextContent("в производстве: 70");
    expect(line).not.toHaveTextContent("in_production: 70");
    // открытый парк раскрыт по родам — иначе «открытый: 206» не различает платформы
    expect(line).toHaveTextContent("платформы: 87");
    expect(line).toHaveTextContent("полувагоны: 94");
    expect(line).toHaveTextContent("думпкары: 25");
    expect(line).not.toHaveTextContent("platform:");
  });
  it("новый род открытого ПС у сервера — код как пришёл, число не теряется", async () => {
    // словарь панели отстал от каталога: подпись не выдумываем, но и число не
    // должно пропадать из сводки
    vi.mocked(api.catalogState).mockResolvedValue({
      ...STATE,
      by_open_kind: { ...STATE.by_open_kind, thermo: 4 },
    });
    renderPanel();
    const line = await screen.findByText(/Моделей:/);
    expect(line).toHaveTextContent("thermo: 4");
  });

  it("отчёт без раскладки открытого парка — строка не выдумывается", async () => {
    const { by_open_kind, ...rest } = STATE;
    void by_open_kind;
    vi.mocked(api.catalogState).mockResolvedValue(rest);
    renderPanel();
    const line = await screen.findByText(/Моделей:/);
    expect(line).not.toHaveTextContent("платформы:");
    expect(line).toHaveTextContent("открытый: 206");
  });

  it("новый род парка или статус выпуска сервера — сырой код, а не пусто", async () => {
    // словарь панели отстал от каталога: подпись не выдумываем, но и пустым
    // число оставаться не должно — иначе строка читается как «нет данных»
    vi.mocked(api.catalogState).mockResolvedValue({
      ...STATE,
      by_type: { ...STATE.by_type, thermo: 3 },
      production_status: { ...STATE.production_status, withdrawn: 2 },
    });
    renderPanel();
    const line = await screen.findByText(/Моделей:/);
    expect(line).toHaveTextContent("thermo: 3");
    expect(line).toHaveTextContent("withdrawn: 2");
  });

  it("ошибка API", async () => {
    vi.mocked(api.catalogState).mockRejectedValue(new Error("x"));
    renderPanel();
    expect(await screen.findByText(/Состояние каталога недоступно/)).toBeInTheDocument();
  });
});
