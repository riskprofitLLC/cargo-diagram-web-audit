import { describe, it, expect, vi } from "vitest";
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
  by_field: { tie_down_devices: 2, inner: 1 },
  filtered: false,
  gaps: [
    { model: "15-1620", fields: ["axle_load_t/wheels"], requirement: "паспорт ПС", searched: "vagon.by, agonta", task: "1.4" },
    { model: "11-217", fields: ["tie_down_devices"], requirement: "паспорт ПС", searched: "myrailway.ru", task: "1.4" },
  ],
};

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PassportGapsPanel /></QueryClientProvider>);
}

describe("PassportGapsPanel (v159)", () => {
  it("показывает агрегацию и строки остатка", async () => {
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    renderPanel();
    expect(await screen.findByText(/Всего моделей в остатке: 2/)).toBeInTheDocument();
    expect(screen.getByText("15-1620")).toBeInTheDocument();
    expect(screen.getByText(/увязочные устройства — 2/)).toBeInTheDocument();
  });
  it("пустое состояние при фильтре без совпадений", async () => {
    vi.mocked(api.passportGaps).mockResolvedValue({ ...DATA, gaps: [], filtered: true });
    renderPanel();
    expect(await screen.findByText(/остаток пуст/)).toBeInTheDocument();
  });
  it("пробел по объёму котла назван словом, а не кодом поля", async () => {
    // приёмка зоны «цистерна»: модели без опубликованного объёма котла — в
    // фильтре и в строках остатка поле выходило сырым «tank_volume_m3»
    vi.mocked(api.passportGaps).mockResolvedValue({
      total:  1,
      by_field: { tank_volume_m3:  1 },
      filtered: false,
      gaps: [
        { model: "13-1163", fields: ["tank_volume_m3"], requirement: "паспорт ПС", searched: "wiki.nashtransport.ru", task: "1.4" },
      ],
    });
    renderPanel();
    expect(await screen.findByText(/Всего моделей в остатке: 1/)).toBeInTheDocument();
    // слово в агрегации, в фильтре и в строке — сырого кода нет нигде
    expect(screen.getByText(/объём котла — 1/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "объём котла" })).toBeInTheDocument();
    const row = screen.getByText("13-1163").closest("tr");
    expect(row?.textContent).toContain("объём котла");
    expect(screen.queryByText(/tank_volume_m3/)).not.toBeInTheDocument();
  });

  it("v137: фильтры по полю и модели уходят в запрос api.passportGaps", async () => {
    // ветки onChange фильтров (строки 41-42, 57-58, 65, 90 панели)
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    renderPanel();
    await screen.findByText(/Всего моделей в остатке: 2/);
    const fieldSel = screen.getByRole("combobox", { name: /полю остатка/ }) as HTMLSelectElement;
    fireEvent.change(fieldSel, { target: { value: "inner" } });
    await waitFor(() => expect(api.passportGaps).toHaveBeenCalledWith("inner", undefined));
    // после смены фильтра панель перерендерилась: берём input из нового DOM
    await screen.findByText(/Всего моделей в остатке: 2/);
    const input = document.querySelector("input") as HTMLInputElement;
    expect(input).toBeTruthy();
    fireEvent.change(input, { target: { value: "15-1620" } });
    await waitFor(() => expect(api.passportGaps).toHaveBeenCalledWith("inner", "15-1620"));
    // сброс поля на «все» → оба параметра undefined в запросе
    fireEvent.change(fieldSel, { target: { value: "all" } });
    await waitFor(() => expect(api.passportGaps).toHaveBeenCalledWith(undefined, undefined));
  });

  it("v137: фильтр по модели уходит в запрос, экспорт CSV/JSON кликаются", async () => {
    // ветки onChange input модели и onClick кнопок экспорта (57-58, 65, 90)
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    const clicks: string[] = [];
    const origCreate = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock");
    URL.revokeObjectURL = vi.fn();
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { clicks.push(this.download); };
    renderPanel();
    await screen.findByText(/Всего моделей в остатке: 2/);
    const input = document.querySelector("input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "15-1620" } });
    await waitFor(() => expect(api.passportGaps).toHaveBeenCalledWith(undefined, "15-1620"));
    const csvBtn = await screen.findByRole("button", { name: "Скачать остаток в CSV" });
    const jsonBtn = document.querySelector('button[aria-label*="JSON"]') as HTMLButtonElement;
    fireEvent.click(csvBtn);
    fireEvent.click(jsonBtn);
    expect(clicks).toContain("passport-gaps.csv");
    expect(clicks).toContain("passport-gaps.json");
    HTMLAnchorElement.prototype.click = origClick;
    URL.createObjectURL = origCreate;
  });

  it("v137: остаток с неизвестным полем и пустой агрегацией — запасные ветки подписей", async () => {
    // FIELD_LABEL[f] ?? f для поля вне словаря и «—» при пустом by_field
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 1,
      by_field: { unknown_field_xyz: 1 },
      filtered: false,
      gaps: [{ model: "99-999", fields: ["unknown_field_xyz"], requirement: "паспорт", searched: "источник", task: "1.4" }],
    });
    renderPanel();
    expect(await screen.findByText(/Всего моделей в остатке: 1/)).toBeInTheDocument();
    // подпись поля вне словаря — самим кодом (ветка ?? f в агрегации и таблице)
    expect(screen.getByText(/unknown_field_xyz — 1/)).toBeInTheDocument();
    expect(screen.getAllByText("unknown_field_xyz").length).toBeGreaterThan(0);
    // агрегация с известным полем из словаря (ветка FIELD_LABEL[f] без ??)
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 1,
      by_field: { inner: 1 },
      filtered: false,
      gaps: [{ model: "99-999", fields: ["inner"], requirement: "паспорт", searched: "источник", task: "1.4" }],
    });
    renderPanel();
    expect(await screen.findByText(/внутренние размеры — 1/)).toBeInTheDocument();
    // option с полем из словаря (ветка FIELD_LABEL[f] в списке фильтров)
    const fieldSel = screen.getAllByRole("combobox", { name: /полю остатка/ }).pop() as HTMLSelectElement;
    const opt = [...fieldSel.options].find((o) => o.value === "inner");
    expect(opt?.textContent).toBe("внутренние размеры");
  });

  it("v137: пустая агрегация by_field даёт прочерк «—» в сводке", async () => {
    // ветка || "—» (строка 58): by_field пустой, но gaps есть
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 1,
      by_field: {},
      filtered: false,
      gaps: [{ model: "99-999", fields: ["inner"], requirement: "паспорт", searched: "источник", task: "1.4" }],
    });
    renderPanel();
    expect(await screen.findByText(/Всего моделей в остатке: 1/)).toBeInTheDocument();
    expect(screen.getByText(/Закрывать выгоднее всего:\s*—/)).toBeInTheDocument();
  });

  it("ошибка API — понятное сообщение", async () => {
    vi.mocked(api.passportGaps).mockRejectedValue(new Error("boom"));
    renderPanel();
    expect(await screen.findByText(/Реестр остатка недоступен/)).toBeInTheDocument();
  });
  it("v161: экспорт CSV/JSON доступен с клавиатуры и имеет aria-подписи", async () => {
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    const create = vi.fn(() => "blob:mock");
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
    renderPanel();
    const csv = await screen.findByRole("button", { name: "Скачать остаток в CSV" });
    const json = document.querySelector('button[aria-label*="JSON"]') as HTMLButtonElement;
    csv.click();
    json.click();
    expect(create).toHaveBeenCalledTimes(2);
    expect(revoke).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });
});
