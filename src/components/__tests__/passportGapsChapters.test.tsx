// v95: разбивка остатка по главам ТУ в панели паспортных данных — по клику на главу
// раскрывается список её моделей с метками, цитата нормы (документ + редакция + пункт)
// и ссылки на первоисточники, где искались метки.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@testing-library/jest-dom";
import { PassportGapsPanel } from "../PassportGapsPanel";
import { api } from "../../api/client";
import type { CatalogState, PassportGapsResponse, RevisionsResponse } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: { passportGaps: vi.fn(), revisions: vi.fn(), catalogState: vi.fn() },
}));

const EDITION = "изм. 23.10.2017";

// глава 1: две модели (одна с двумя известными источниками, одна с одним);
// глава 11: модель без даты и без известных источников; прочее: неизвестное поле
const DATA: PassportGapsResponse = {
  total: 4,
  by_field: { "axle_load_t/wheels": 1, tie_down_devices: 1, door: 1, weird_field: 1 },
  filtered: false,
  gaps: [
    { model: "15-1620", fields: ["axle_load_t/wheels"], requirement: "паспорт ПС", searched: "vagon.by, agonta", task: "1.4", checked: "2026-11-01" },
    { model: "11-217", fields: ["tie_down_devices"], requirement: "паспорт ПС", searched: "myrailway.ru", task: "1.4" },
    { model: "12-345", fields: ["door"], requirement: "паспорт ПС", searched: "", task: "1.4" },
    { model: "99-999", fields: ["weird_field"], requirement: "паспорт", searched: "неизвестный источник", task: "1.4" },
  ],
};

const STATE: CatalogState = {
  total: 694,
  by_type: { covered: 8 },
  second_source_covered: 0,
  second_source_total: 0,
  years_known: 0,
  production_status: {},
  gaps_total: 4,
};

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PassportGapsPanel /></QueryClientProvider>);
}

describe("PassportGapsPanel: остаток по главам ТУ (v95)", () => {
  beforeEach(() => {
    vi.mocked(api.passportGaps).mockResolvedValue(DATA);
    vi.mocked(api.revisions).mockResolvedValue({ report: { ok: true }, documents: { "tu_cm943.json": EDITION } });
    vi.mocked(api.catalogState).mockResolvedValue(STATE);
  });

  it("по клику на главу — её модели с метками, цитата нормы с редакцией и ссылки на источники; повторный клик сворачивает", async () => {
    renderPanel();
    const chapterBtn = await screen.findByRole("button", { name: /^глава 1 \(/ });
    // до клика блок главы скрыт: ни цитаты нормы, ни ссылок на источники
    expect(screen.queryByText(/^Норма:/)).toBeNull();
    expect(screen.queryByRole("link", { name: "vagon.by" })).toBeNull();
    fireEvent.click(chapterBtn);
    // цитата нормы сразу в раскрытой главе: документ + редакция + пункт
    expect(screen.getByText(new RegExp(`Норма: ТУ ЦМ-943 — правила размещения и крепления грузов, ${EDITION} — гл\\. 1`))).toBeInTheDocument();
    // обе модели главы с их метками (видны и в таблице реестра, и в списке главы)
    expect(screen.getAllByText("15-1620").length).toBe(2);
    expect(screen.getAllByText("11-217").length).toBe(2);
    expect(screen.getAllByText(/осность\/осевая нагрузка/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/увязочные устройства/).length).toBeGreaterThan(0);
    // ссылки на первоисточники меток: известные источники из строки searched
    expect(screen.getByRole("link", { name: "vagon.by" })).toHaveAttribute("href", "https://vagon.by");
    expect(screen.getByRole("link", { name: "agonta.com" })).toHaveAttribute("href", "https://agonta.com");
    expect(screen.getByRole("link", { name: "myrailway.ru" })).toHaveAttribute("href", "https://myrailway.ru");
    // повторный клик по той же главе сворачивает блок
    fireEvent.click(chapterBtn);
    expect(screen.queryByText(/^Норма:/)).toBeNull();
    expect(screen.queryByRole("link", { name: "vagon.by" })).toBeNull();
  });

  it("закрытая полностью глава: по клику — сообщение об отсутствии остатка", async () => {
    renderPanel();
    const btn = await screen.findByRole("button", { name: /^глава 2 \(/ });
    fireEvent.click(btn);
    expect(screen.getByText(/Остатка по главе нет — глава закрыта полностью/)).toBeInTheDocument();
    // цитата нормы показана и у закрытой главы
    expect(screen.getByText(new RegExp(`Норма: ТУ ЦМ-943 — правила размещения и крепления грузов, ${EDITION} — гл\\. 2`))).toBeInTheDocument();
  });

  it("модель без известных источников — метки есть, ссылок нет; неизвестное поле — своим именем", async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 11 \(/ }));
    // модель главы видна и в таблице реестра, и в раскрытом списке главы
    expect(screen.getAllByText("12-345").length).toBe(2);
    expect(screen.getAllByText(/дверной проём/).length).toBeGreaterThan(0);
    // searched пустой — блок ссылок не рендерится (ветка sources.length === 0)
    expect(screen.queryByRole("link")).toBeNull();
    // «общие (прочее)»: поле вне словаря подписывается кодом (ветка FIELD_LABEL ?? f)
    fireEvent.click(screen.getByRole("button", { name: /общие \(прочее\)/ }));
    expect(screen.getAllByText("99-999").length).toBe(2);
    expect(screen.getAllByText(/weird_field/).length).toBeGreaterThan(0);
  });

  it("revisions без documents — цитата нормы без редакции", async () => {
    vi.mocked(api.revisions).mockResolvedValue({ report: { ok: true } } as unknown as RevisionsResponse);
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 1 \(/ }));
    // без редакции цитата — сам пункт нормы: документ + пункт без «ред.»
    expect(screen.getByText(/^Норма: ТУ ЦМ-943, гл\. 1/)).toBeInTheDocument();
  });

  it("бакет вне ТУ (срок службы): цитата нормы — РД 32 ЦВ-202 с пометкой редакции", async () => {
    renderPanel();
    // годы выпуска проверяются не главой размещения, а документом о сроке службы
    fireEvent.click(await screen.findByRole("button", { name: /^вне TU \(/ }));
    expect(screen.getByText(/Остатка по главе нет — глава закрыта полностью/)).toBeInTheDocument();
    // пункт вне ТУ цитуется с пометкой редакции, а не как пункт главы ЦМ-943
    expect(
      screen.getByText(new RegExp(`Норма: РД 32 ЦВ-202 \\(срок службы вагона по годам выпуска\\), ред\\. ${EDITION}`)),
    ).toBeInTheDocument();
  });

  it("v96: в раскрытой главе модели идут по числу незаполненных полей — сначала самые незакрытые", async () => {
    // глава 1: у 20-001 три не закрытых поля, у остальных — по одному
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 3,
      by_field: {},
      filtered: false,
      gaps: [
        { model: "20-002", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4" },
        { model: "20-001", fields: ["inner", "tie_down_devices", "bogie_wheelbase_mm"], requirement: "паспорт", searched: "", task: "1.4" },
        { model: "20-003", fields: ["axle_load_t/wheels"], requirement: "паспорт", searched: "", task: "1.4" },
      ],
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 1 \(/ }));
    const items = screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
    // самая незакрытая модель — первой, при равном числе полей — по имени
    expect(items).toHaveLength(3);
    expect(items[0]).toContain("20-001");
    expect(items[0]).toContain("увязочные устройства");
    expect(items[1]).toContain("20-002");
    expect(items[2]).toContain("20-003");
  });

  it("v97: в раскрытой главе модели сгруппированы по числу незаполненных полей с количеством в группе", async () => {
    // все поля — глава 1: у 30-002 три не закрытых поля, у 30-001 два, у 30-003 одно
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 3,
      by_field: {},
      filtered: false,
      gaps: [
        { model: "30-001", fields: ["inner", "tie_down_devices"], requirement: "паспорт", searched: "", task: "1.4" },
        { model: "30-002", fields: ["inner", "tie_down_devices", "bogie_wheelbase_mm"], requirement: "паспорт", searched: "", task: "1.4" },
        { model: "30-003", fields: ["axle_load_t/wheels"], requirement: "паспорт", searched: "", task: "1.4" },
      ],
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 1 \(/ }));
    // группы от самых незакрытых к однопольным, в каждой — число моделей
    const heads = screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent ?? "");
    expect(heads).toHaveLength(3);
    expect(heads[0]).toMatch(/^3\+ поля/);
    expect(heads[0]).toMatch(/моделей:\s*1$/);
    expect(heads[1]).toMatch(/^2 поля/);
    expect(heads[1]).toMatch(/моделей:\s*1$/);
    expect(heads[2]).toMatch(/^1 поле/);
    expect(heads[2]).toMatch(/моделей:\s*1$/);
    // порядок моделей сохранён: группы идут по убыванию числа незаполненных полей
    const items = screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(items).toHaveLength(3);
    expect(items[0]).toContain("30-002");
    expect(items[1]).toContain("30-001");
    expect(items[2]).toContain("30-003");
  });

  it("v97: группа из нескольких моделей — счётчик считает все, пустых групп нет", async () => {
    // две однопольные модели главы 11 — одна группа «1 поле» на две модели
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 2,
      by_field: {},
      filtered: false,
      gaps: [
        { model: "40-001", fields: ["door"], requirement: "паспорт", searched: "vagon.by", task: "1.4" },
        { model: "40-002", fields: ["door"], requirement: "паспорт", searched: "agonta.com", task: "1.4" },
      ],
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 11 \(/ }));
    const heads = screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent ?? "");
    // единственная непустая группа — «1 поле» на две модели; групп «2 поля» и «3+» нет
    expect(heads).toHaveLength(1);
    expect(heads[0]).toMatch(/^1 поле/);
    expect(heads[0]).toMatch(/моделей:\s*2$/);
  });

  it("v98: в раскрытой главе — итог по всем группам: счётчик моделей с метками и общий процент закрытия", async () => {
    // все поля — глава 1; каталог из десяти моделей → закрыто 7 из 10 = 70%
    vi.mocked(api.catalogState).mockResolvedValue({ ...STATE, total: 10 });
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 3,
      by_field: {},
      filtered: false,
      gaps: [
        { model: "50-001", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4" },
        { model: "50-002", fields: ["inner", "tie_down_devices"], requirement: "паспорт", searched: "", task: "1.4" },
        { model: "50-003", fields: ["axle_load_t/wheels", "bogie_wheelbase_mm", "boiler_diameter/length"], requirement: "паспорт", searched: "", task: "1.4" },
      ],
    });
    renderPanel();
    const btn = await screen.findByRole("button", { name: /^глава 1 \(/ });
    // до клика итога главы нет — блок раскрыт только по клику
    expect(screen.queryByText(/Итого моделей с метками:/)).toBeNull();
    fireEvent.click(btn);
    // итог считает модели всех групп (3+ / 2 / 1 поля) и процент закрытия главы
    expect(screen.getByText(/Итого моделей с метками:\s*3 · закрыто\s*70%/)).toBeInTheDocument();
    // группы на месте — итог добавлен под ними, а вместо них
    expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(3);
  });

  it("v98: глава, закрытая полностью — итог с нулём моделей и 100% закрытия", async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 2 \(/ }));
    // итог есть и у закрытой главы: меток нет, глава закрыта полностью
    expect(screen.getByText(/Итого моделей с метками:\s*0 · закрыто\s*100%/)).toBeInTheDocument();
  });

  it("v99: строки глав идут по проценту закрытия — сначала самые незакрытые", async () => {
    // глава 1: одна модель с тремя полями (закрыто 2 из 3 = 66,7%);
    // глава 11: две модели по одному полю (закрыто 1 из 3 = 33,3%) — её место выше
    vi.mocked(api.catalogState).mockResolvedValue({ ...STATE, total: 3 });
    vi.mocked(api.passportGaps).mockResolvedValue({
      total: 3,
      by_field: {},
      filtered: false,
      gaps: [
        { model: "80-001", fields: ["inner", "tie_down_devices", "bogie_wheelbase_mm"], requirement: "паспорт", searched: "", task: "v99" },
        { model: "80-002", fields: ["door"], requirement: "паспорт", searched: "", task: "v99" },
        { model: "80-003", fields: ["door"], requirement: "паспорт", searched: "", task: "v99" },
      ],
    });
    renderPanel();
    await screen.findByRole("button", { name: /^глава 1 \(/ });
    // порядок строк глав — из сводки by_chapter (compareByChapterClosure): незакрытая глава 11 первой
    const heads = screen.getAllByRole("button", { name: /^глава \d+ \(/ }).map((b) => b.textContent ?? "");
    expect(heads[0]).toMatch(/^глава 11 \(/);
    expect(heads[0]).toContain("закрыто 33.3%");
    expect(heads[1]).toMatch(/^глава 1 \(/);
    expect(heads[1]).toContain("закрыто 66.7%");
    // закрытые главы (100%) — после глав с остатком
    expect(heads.slice(2).every((h) => h.includes("закрыто 100%"))).toBe(true);
  });

  it("revisions и catalog-state ещё грузятся — панель работает, цитата без редакции и процентов каталога", async () => {
    // запросы висят: data undefined у обоих — ветки ?. в панели
    vi.mocked(api.revisions).mockReturnValue(new Promise(() => {}));
    vi.mocked(api.catalogState).mockReturnValue(new Promise(() => {}));
    renderPanel();
    const btn = await screen.findByRole("button", { name: /^глава 1 \(/ });
    // без total каталога знаменатель — 4 модели реестра остатка: закрыто 2 из 4 → 50%
    expect(btn).toHaveTextContent("закрыто 50%");
    fireEvent.click(btn);
    expect(screen.getByText(/^Норма: ТУ ЦМ-943, гл\. 1/)).toBeInTheDocument();
    expect(screen.getAllByText("15-1620").length).toBe(2);
  });

  it("v100: в раскрытой главе — коды отказа сервера по её норме с подписями", async () => {
    renderPanel();
    // до клика блока отказов нет
    expect(screen.queryByText(/^Отказы сервера по главе:/)).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /^глава 2 \(/ }));
    // лесоматериалы гл. 2: свои коды отказа с человекочитаемыми подписями
    expect(screen.getByText(/^Отказы сервера по главе:/)).toBeInTheDocument();
    expect(screen.getByText("ЗАЗОР_МЕЖДУ_ШТАБЕЛЯМИ")).toBeInTheDocument();
    expect(screen.getByText(/Зазор между штабелями пиломатериалов превышает норму/)).toBeInTheDocument();
    expect(screen.getByText("ПОРЯДОК_ШТАБЕЛЕЙ_НЕ_ПО_ГЛ_2")).toBeInTheDocument();
    // код другой главы в список гл. 2 не попадает
    expect(screen.queryByText("МАССЫ_КОНТЕЙНЕРОВ_РАЗЛИЧАЮТСЯ")).toBeNull();
    // повторный клик сворачивает и блок отказов
    fireEvent.click(screen.getByRole("button", { name: /^глава 2 \(/ }));
    expect(screen.queryByText(/^Отказы сервера по главе:/)).toBeNull();
  });
});
