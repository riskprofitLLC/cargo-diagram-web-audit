// v101: фильтр глав ТУ по наличию кодов отказа сервера — поиск по коду или подписи
// отказа оставляет только главы, где такой отказ возможен; пустой запрос — все главы.
// v102: под фильтром — счётчик глав, оставшихся после отсечения (из общего числа).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@testing-library/jest-dom";
import { PassportGapsPanel } from "../PassportGapsPanel";
import { api } from "../../api/client";
import type { CatalogState, PassportGapsResponse } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: { passportGaps: vi.fn(), revisions: vi.fn(), catalogState: vi.fn() },
}));

const EDITION = "изм. 23.10.2017";

// остаток есть в главе 1 (осевая нагрузка), главе 11 (дверной проём) и «общие (прочее)»
const DATA: PassportGapsResponse = {
  total: 3,
  by_field: { "axle_load_t/wheels": 1, door: 1, weird_field: 1 },
  filtered: false,
  gaps: [
    { model: "15-1620", fields: ["axle_load_t/wheels"], requirement: "паспорт ПС", searched: "vagon.by", task: "1.4" },
    { model: "12-345", fields: ["door"], requirement: "паспорт ПС", searched: "", task: "1.4" },
    { model: "99-999", fields: ["weird_field"], requirement: "паспорт", searched: "", task: "1.4" },
  ],
};

const STATE: CatalogState = {
  total: 694,
  by_type: { covered: 8 },
  second_source_covered: 0,
  second_source_total: 0,
  years_known: 0,
  production_status: {},
  gaps_total: 3,
};

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PassportGapsPanel /></QueryClientProvider>);
}

/** Все строки глав сводки на экране (12 глав ТУ + два доп. бакета). */
function chapterButtons(): HTMLElement[] {
  return [
    ...screen.queryAllByRole("button", { name: /^глава \d+ \(/ }),
    ...screen.queryAllByRole("button", { name: /^вне TU \(/ }),
    ...screen.queryAllByRole("button", { name: /^общие \(прочее\)/ }),
  ];
}

describe("PassportGapsPanel: фильтр глав по отказам сервера (v101)", () => {
  beforeEach(() => {
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    vi.mocked(api.revisions).mockResolvedValue({ report: { ok: true }, documents: { "tu_cm943.json": EDITION } });
    vi.mocked(api.catalogState).mockResolvedValue(STATE);
  });

  it("без запроса показаны все главы сводки, подписи фильтра нет", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    // фильтр в исходном состоянии — пустой
    expect(filter).toHaveValue("");
    // все ключи сводки на экране
    expect(chapterButtons()).toHaveLength(14);
    expect(screen.queryByText(/Показаны только главы/)).toBeNull();
  });

  it("запрос по коду отказа оставляет только главу, где этот отказ возможен", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    fireEvent.change(filter, { target: { value: "МЕСТО_ЗАБЛОКИРОВАНО" } });
    // дверной проём проверяется только нормой гл. 11 — остальные главы скрыты
    const shown = chapterButtons();
    expect(shown).toHaveLength(1);
    expect(shown[0]).toHaveTextContent(/^глава 11 \(/);
    // под фильтром видно, какой отказ оставил эту главу и сколько глав осталось
    expect(screen.getByText(/Показаны только главы, где возможен отказ «МЕСТО_ЗАБЛОКИРОВАНО» — осталось 1 из 14\./)).toBeInTheDocument();
    // раскрытая отфильтрованная глава показывает свои коды отказа с подписями
    fireEvent.click(shown[0]);
    expect(screen.getByText(/^Отказы сервера по главе:/)).toBeInTheDocument();
    expect(screen.getByText("МЕСТО_ЗАБЛОКИРОВАНО")).toBeInTheDocument();
    expect(screen.queryByText("ЗАЗОР_МЕЖДУ_ШТАБЕЛЯМИ")).toBeNull();
  });

  it("запрос по подписи отказа собирает все главы с таким отказом", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    // подпись из словаря панели: наветренная поверхность — гл. 6, 7, 8 и предрасчёт
    fireEvent.change(filter, { target: { value: "наветренная поверхность" } });
    const shown = chapterButtons();
    expect(shown.length).toBeGreaterThan(1);
    expect(shown.map((b) => b.textContent ?? "")).toEqual(
      expect.arrayContaining([expect.stringMatching(/^глава 6 \(/), expect.stringMatching(/^глава 7 \(/)]),
    );
    // главы без такого отказа скрыты
    expect(screen.queryByRole("button", { name: /^глава 2 \(/ })).toBeNull();
  });

  it("отказ вне глав ЦМ-943 оставляет свой бакет сводки", async () => {
    renderPanel();
    fireEvent.change(await screen.findByLabelText("Фильтр глав по отказу сервера"), {
      target: { value: "ПЕРЕЛИВ_ЦИСТЕРНЫ" },
    });
    // наливные грузы главой не покрыты — остаётся только бакет «общие (прочее)»
    const shown = chapterButtons();
    expect(shown).toHaveLength(1);
    expect(shown[0]).toHaveTextContent(/^общие \(прочее\)/);
  });

  it("пустой запрос (в том числе из пробелов) возвращает все главы сводки", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    fireEvent.change(filter, { target: { value: "МЕСТО_ЗАБЛОКИРОВАНО" } });
    expect(chapterButtons()).toHaveLength(1);
    // пробелы запросом не считаются — сводка раскрыта целиком
    fireEvent.change(filter, { target: { value: "   " } });
    expect(chapterButtons()).toHaveLength(14);
    expect(screen.queryByText(/Показаны только главы/)).toBeNull();
  });

  it("запрос вне словаря отказов не оставляет ни одной главы", async () => {
    renderPanel();
    fireEvent.change(await screen.findByLabelText("Фильтр глав по отказу сервера"), {
      target: { value: "такого отказа нет" },
    });
    // ни одной строки главы, но заголовок разбивки и подпись фильтра остались
    expect(chapterButtons()).toHaveLength(0);
    expect(screen.getByText(/Остаток по главам ТУ ЦМ-943/)).toBeInTheDocument();
    // счётчик оставшихся глав нулевой при живом общем числе ключей сводки
    expect(screen.getByText(/— осталось 0 из 14\./)).toBeInTheDocument();
  });

  it("v102: счётчик оставшихся глав совпадает с числом строк на экране", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    // код отказа одной главы — из всех ключей сводки остаётся один
    fireEvent.change(filter, { target: { value: "МЕСТО_ЗАБЛОКИРОВАНО" } });
    expect(screen.getByText(/— осталось 1 из 14\./)).toBeInTheDocument();
    // подпись, общая для нескольких глав, оставляет их все — счётчик равен числу строк
    fireEvent.change(filter, { target: { value: "наветренная поверхность" } });
    const caption = screen.getByText(/Показаны только главы, где возможен отказ «наветренная поверхность»/);
    const m = /— осталось (\d+) из (\d+)\./.exec(caption.textContent ?? "");
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(chapterButtons().length);
    expect(Number(m![2])).toBe(14);
    // без запроса счётчика нет — фильтр не активен
    fireEvent.change(filter, { target: { value: "" } });
    expect(screen.queryByText(/— осталось/)).toBeNull();
  });
});
