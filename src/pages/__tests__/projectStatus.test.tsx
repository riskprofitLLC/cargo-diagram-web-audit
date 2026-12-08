// Страница состояния проекта: живые цифры из API — модели, расхождения редакций,
// остаток меток и факт последнего прогона гейтов (по последнему плану аудита).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ProjectStatus } from "../ProjectStatus";
import type { Plan } from "../../api/types";

interface QState {
  data?: unknown;
  isPending: boolean;
  isError: boolean;
  refetch: () => void;
}

// состояния запросов по ключу — переключаются между тестами
const queries: Record<string, QState> = {};

function setQuery(key: string, state: Partial<QState>) {
  queries[key] = { isPending: false, isError: false, refetch: vi.fn(), ...state };
}

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) =>
    queries[String(queryKey[0])] ?? { data: undefined, isPending: true, isError: false, refetch: vi.fn() },
}));

vi.mock("../../api/client", () => ({
  api: {
    catalogState: vi.fn(),
    revisions: vi.fn(),
    passportGaps: vi.fn(),
    audit: vi.fn(),
    planById: vi.fn(),
  },
}));

const stateData = {
  total: 694,
  by_type: { tank: 366, open: 206, covered: 50, hopper: 72 },
  // раскладка открытого парка по родам — машинный отчёт её несёт
  by_open_kind: { platform: 87, gondola: 94, dumpcar: 25 },
  second_source_covered: 607,
  second_source_total: 694,
  years_known: 626,
  production_status: { discontinued: 115, unknown: 509, in_production: 70 },
  gaps_total: 648,
};

const revisionsData = {
  report: {
    ok: true,
    date: "2026-11-28",
    items: [
      { file: "tu_cm943.json", ok: true, note: "текстовая база КонсультантПлюс, изм. 23.10.2017" },
      { file: "open_ps_sources.json", ok: false, note: "реестр первоисточников волны v2" },
    ],
  },
  documents: { "tu_cm943.json": "база с отметками ВС РФ" },
};

const gapsData = { total: 648, by_field: { tare_ct_mm: 300, axles: 200 }, gaps: [], filtered: false };

const auditData = [
  { plan_id: "p-9", wagon_id: "11-217", created: "2026-11-10T12:00:00Z", result_status: "SUCCESS" },
  { plan_id: "p-8", wagon_id: "13-401", created: "2026-11-09T12:00:00Z", result_status: "FAILED" },
];

function makePlan(): Plan {
  return {
    plan_id: "p-9",
    wagon_id: "11-217",
    placed: [],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
    result_status: "SUCCESS",
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "PASSED",
    failure_reason: [],
    versions: {},
  };
}

function setAllData() {
  setQuery("catalog-state", { data: stateData });
  setQuery("revisions", { data: revisionsData });
  setQuery("passport-gaps", { data: gapsData });
  setQuery("audit", { data: auditData });
  setQuery("plan", { data: makePlan() });
}

beforeEach(() => {
  for (const k of Object.keys(queries)) delete queries[k];
  setAllData();
});

describe("ProjectStatus", () => {
  it("все блоки с живыми цифрами из API", () => {
    render(<ProjectStatus />);
    // модели
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("694");
    // род парка и статусы выпуска — словами, как в остальной панели: сырые коды
    // сервера («tank: 366», «in_production: 70») владельцу ничего не говорят
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("цистерна: 366");
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("крытый: 50");
    expect(screen.getByText(/Всего моделей:/)).not.toHaveTextContent("tank: 366");
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("в производстве: 70");
    expect(screen.getByText(/Всего моделей:/)).not.toHaveTextContent("in_production: 70");
    // открытый парк раскрыт по родам — «open: 206» не отвечало, что в нём
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("платформы: 87");
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("полувагоны: 94");
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("думпкары: 25");
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("607/694");
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("626");
    // расхождения редакций: документ назван словами, имя файла — только в подсказке
    expect(screen.getByText(/расхождений нет|есть расхождения/)).toHaveTextContent("расхождений нет");
    expect(screen.getByText(/дата прогона: 2026-11-28/)).toBeInTheDocument();
    const revRow = screen.getByText("Реестр первоисточников по открытому подвижном составе и контейнерам").closest("tr");
    expect(revRow).toHaveTextContent("РАСХОЖДЕНИЕ");
    expect(revRow).toHaveTextContent("реестр первоисточников волны v2");
    // действующие редакции — тоже названиями документов, не именами файлов
    expect(document.body.textContent).toContain("ТУ ЦМ-943 — правила размещения и крепления грузов");
    // имя файла данных остаётся только в подсказке строки, в тексте его нет
    expect(document.body.textContent).not.toContain("tu_cm943.json");
    // остаток меток: поля названы словами словаря панели «Паспортные данные»
    expect(screen.getByText(/Осталось меток:/)).toHaveTextContent("648");
    expect(screen.getByText(/Осталось меток:/)).toHaveTextContent("высота центра тяжести тары: 300");
    expect(screen.queryByText(/tare_ct_mm/)).not.toBeInTheDocument();
    // последний прогон гейтов — по первому (последнему) плану аудита
    expect(screen.getByText("p-9")).toBeInTheDocument();
    expect(screen.getByText(/10 ноября 2026, 12:00 UTC/)).toBeInTheDocument();
    // гейты — строками таблицы: проверка названа, результат словами
    const gateRow = screen.getByText("Гейт 1 — размещение и опора груза").closest("tr");
    expect(gateRow).toHaveTextContent("пройдена");
  });

  it("новый род парка или статус выпуска сервера — сырой код, а не пусто", () => {
    // словарь панели отстал от каталога: подпись не выдумываем, но число с
    // неизвестным родом остаётся на экране
    setQuery("catalog-state", {
      data: {
        ...stateData,
        by_type: { ...stateData.by_type, thermo: 3 },
        production_status: { ...stateData.production_status, withdrawn: 2 },
      },
    });
    render(<ProjectStatus />);
    const line = screen.getByText(/Всего моделей:/);
    expect(line).toHaveTextContent("thermo: 3");
    expect(line).toHaveTextContent("withdrawn: 2");
  });

  it("новый род открытого ПС у сервера — код как пришёл, число не теряется", () => {
    setQuery("catalog-state", {
      data: { ...stateData, by_open_kind: { ...stateData.by_open_kind, thermo: 4 } },
    });
    render(<ProjectStatus />);
    expect(screen.getByText(/Всего моделей:/)).toHaveTextContent("thermo: 4");
  });

  it("отчёт без раскладки открытого парка — строка не выдумывается", () => {
    // старый отчёт каталога поля не несёт — сводка остаётся прежней
    const { by_open_kind, ...rest } = stateData;
    void by_open_kind;
    setQuery("catalog-state", { data: rest });
    render(<ProjectStatus />);
    const line = screen.getByText(/Всего моделей:/);
    expect(line).not.toHaveTextContent("платформы:");
    expect(line).toHaveTextContent("открытый: 206");
  });

  it("все запросы в загрузке — везде «Загрузка…»", () => {
    for (const k of Object.keys(queries)) setQuery(k, { isPending: true, data: undefined });
    render(<ProjectStatus />);
    expect(screen.getAllByText("Загрузка…").length).toBe(4);
  });

  it("отказ запроса — сообщение и кнопка «Повторить» зовёт refetch", () => {
    setQuery("catalog-state", { isError: true, data: undefined });
    render(<ProjectStatus />);
    const retry = screen.getByRole("button", { name: "Повторить запрос: Модели вагонов в каталоге" });
    fireEvent.click(retry);
    expect(queries["catalog-state"].refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Данные недоступны")).toBeInTheDocument();
  });

  it("аудит пуст — гейты ещё не прогонялись", () => {
    setQuery("audit", { data: [] });
    setQuery("plan", { data: undefined });
    render(<ProjectStatus />);
    expect(screen.getByText(/Планов в аудит-трейле пока нет/)).toBeInTheDocument();
  });

  it("аудит не массив (смена контракта) — пустое состояние вместо падения", () => {
    setQuery("audit", { data: "мусор" });
    setQuery("plan", { data: undefined });
    render(<ProjectStatus />);
    expect(screen.getByText(/Планов в аудит-трейле пока нет/)).toBeInTheDocument();
  });

  it("последний план грузится — пометка о загрузке статусов гейтов", () => {
    setQuery("plan", { isPending: true, data: undefined });
    render(<ProjectStatus />);
    expect(screen.getByText("Загрузка статусов гейтов…")).toBeInTheDocument();
  });

  it("план последнего аудита упал — алерт, но остальные блоки на месте", () => {
    setQuery("plan", { isError: true, data: undefined });
    render(<ProjectStatus />);
    expect(screen.getByText("Статусы гейтов плана недоступны")).toBeInTheDocument();
    expect(screen.getByText(/Всего моделей:/)).toBeInTheDocument();
  });

  it("расхождения есть и даты нет — честные формулировки", () => {
    setQuery("revisions", {
      data: { report: { ok: false, items: [] }, documents: {} },
    });
    render(<ProjectStatus />);
    expect(screen.getByText(/есть расхождения/)).toBeInTheDocument();
    expect(screen.queryByText(/дата прогона/)).not.toBeInTheDocument();
  });

  it("отчёт сверки без списка items — рендерится без падения", () => {
    setQuery("revisions", { data: { report: { ok: true }, documents: {} } });
    render(<ProjectStatus />);
    expect(screen.getByText(/расхождений нет/)).toBeInTheDocument();
  });

  it("остаток меток без разбивки по полям — без пустых скобок", () => {
    setQuery("passport-gaps", { data: { total: 5, by_field: {}, gaps: [], filtered: false } });
    render(<ProjectStatus />);
    const el = screen.getByText(/Осталось меток:/);
    expect(el).toHaveTextContent("5");
    expect(el.textContent).not.toContain("()");
  });
});
