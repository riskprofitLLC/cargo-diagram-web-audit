// История при обрыве связи на уровне браузера: браузер объявляет себя офлайн, и
// react-query по умолчанию заморозил бы запрос аудита в вечной «Загрузке…» —
// панель обязана назвать причину обрыва и показать планы из офлайн-кэша.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { History } from "../History";

vi.mock("../../api/offline", () => ({
  loadOfflinePlans: () => [
    { plan_id: "off-net", wagon_id: "11-217", result_status: "SUCCESS", plan_source: "L1" },
  ],
}));

describe("история при обрыве связи браузера", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
    vi.unstubAllGlobals();
  });

  it("офлайн: причина названа и кэш показан, а не бесконечная загрузка", async () => {
    // клиент панели при обрыве бросает ApiError(0, «Сервер недоступен…»)
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    onlineManager.setOnline(false);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <History onOpenPlan={() => {}} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText(/Нет связи с сервером/)).toBeInTheDocument());
    // кэшированный план доступен без сети
    expect(screen.getByText("off-net")).toBeInTheDocument();
    expect(screen.queryByText(/Загрузка истории/)).not.toBeInTheDocument();
  });
});