// K4 приёмки: подпись фильтра «Отказ сервера» стояла непосредственно над списком
// групп глав и выглядела его заголовком. Фильтр и список глав должны быть разными
// частями разметки: своя группа полей у фильтра, свой именованный блок у списка.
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

const DATA: PassportGapsResponse = {
  total: 2,
  by_field: { "axle_load_t/wheels": 1, door: 1 },
  filtered: false,
  gaps: [
    { model: "15-1620", fields: ["axle_load_t/wheels"], requirement: "паспорт ПС", searched: "vagon.by", task: "1.4" },
    { model: "12-345", fields: ["door"], requirement: "паспорт ПС", searched: "", task: "1.4" },
  ],
};

const STATE: CatalogState = {
  total: 694,
  by_type: { covered: 8 },
  second_source_covered: 0,
  second_source_total: 0,
  years_known: 0,
  production_status: {},
  gaps_total: 2,
};

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PassportGapsPanel />
    </QueryClientProvider>,
  );
}

/** Все строки глав сводки на экране (12 глав ТУ + два доп. бакета). */
function chapterButtons(): HTMLElement[] {
  return [
    ...screen.queryAllByRole("button", { name: /^глава \d+ \(/ }),
    ...screen.queryAllByRole("button", { name: /^вне TU \(/ }),
    ...screen.queryAllByRole("button", { name: /^общие \(прочее\)/ }),
  ];
}

describe("Паспортные данные — фильтр глав отделён от списка глав (K4)", () => {
  beforeEach(() => {
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    vi.mocked(api.revisions).mockResolvedValue({ report: { ok: true }, documents: { "tu_cm943.json": EDITION } });
    vi.mocked(api.catalogState).mockResolvedValue(STATE);
  });

  it("фильтр — своя группа полей с подписью «Отказ сервера»", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    // подпись группы называется словом, а не выглядит заголовком списка глав
    const group = screen.getByRole("group", { name: "Отказ сервера" });
    expect(group).toContainElement(filter);
    // группы глав внутри группы фильтра нет — это разные части разметки
    expect(group.querySelectorAll(".catalog-group")).toHaveLength(0);
  });

  it("список глав — отдельный именованный блок, а не продолжение фильтра", async () => {
    renderPanel();
    await screen.findByLabelText("Фильтр глав по отказу сервера");
    const list = document.querySelector(".chapter-gaps-list");
    expect(list).not.toBeNull();
    // блок списка назван заголовком разбивки, а не подписью фильтра
    expect(list).toHaveAttribute("aria-labelledby", "chapter-gaps-title");
    const title = document.getElementById("chapter-gaps-title");
    expect(title?.textContent).toBe("Остаток по главам ТУ ЦМ-943");
    // строки глав лежат в блоке списка, а не в группе фильтра
    expect(list?.querySelectorAll(".catalog-group").length).toBe(chapterButtons().length);
  });

  it("фильтр по-прежнему оставляет только главы с таким отказом", async () => {
    renderPanel();
    const filter = await screen.findByLabelText("Фильтр глав по отказу сервера");
    fireEvent.change(filter, { target: { value: "МЕСТО_ЗАБЛОКИРОВАНО" } });
    // дверной проём проверяется только нормой гл. 11 — остальные главы скрыты
    const shown = chapterButtons();
    expect(shown).toHaveLength(1);
    expect(shown[0]).toHaveTextContent(/^глава 11 \(/);
    // счётчик оставшихся глав остался внутри группы фильтра
    const group = screen.getByRole("group", { name: "Отказ сервера" });
    expect(group.textContent).toContain("осталось 1 из 14");
  });

  it("без запроса фильтр не активен, а список глав назван своим заголовком", async () => {
    renderPanel();
    await screen.findByLabelText("Фильтр глав по отказу сервера");
    expect(chapterButtons()).toHaveLength(14);
    expect(screen.queryByText(/Показаны только главы/)).toBeNull();
  });
});
