// Пустые состояния истории: причина и следующий шаг словами, без технического мусора.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** История без планов: сервер отдал пустой аудит, кэш пуст. */
async function renderEmpty() {
  vi.resetModules();
  vi.doUnmock("@tanstack/react-query");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => json(200, [])),
  );
  vi.doMock("../../api/offline", () => ({ loadOfflinePlans: () => [] }));
  const { History: H } = await import("../History");
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <H onOpenPlan={() => {}} />
    </QueryClientProvider>,
  );
  await screen.findByText(/История пуста/);
}

describe("History — пустые состояния называют причину и действие", () => {
  it("пустая история объясняет, что делать дальше", async () => {
    await renderEmpty();
    const text = document.body.textContent ?? "";
    // причина
    expect(text).toMatch(/История пуста — рассчитанные планы появятся здесь/);
    // действие словами: куда идти и что нажать
    expect(text).toMatch(/откройте раздел «Расчёт»/i);
    expect(text).toMatch(/нажмите «Рассчитать»/i);
  });

  it("пустой кэш объясняет, когда план сохранится локально", async () => {
    await renderEmpty();
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/Кэш пуст — рассчитанные планы сохраняются локально \(до 50\) и доступны без сети/);
    expect(text).toMatch(/После первого расчёта план сохранится в этом браузере/);
    // без технических терминов
    expect(text).not.toMatch(/localStorage|IndexedDB|undefined|null/i);
  });
});
