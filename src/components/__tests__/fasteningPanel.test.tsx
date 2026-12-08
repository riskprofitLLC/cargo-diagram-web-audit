// Ведомость крепления: список средств с деталями, «Не вошло» с human-readable причинами.
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FasteningPanel, emptyMeansText, placesGroupTitle } from "../FasteningPanel";
import { api } from "../../api/client";

vi.mock("../../api/client", () => ({
  api: {
    // по умолчанию ведомость не приходит никогда — панель остаётся в загрузке
    manifest: vi.fn(() => new Promise(() => {})),
    calc: vi.fn(),
    calcMulti: vi.fn(),
    recommend: vi.fn(),
    compare: vi.fn(),
    downloadFile: vi.fn(),
  },
  downloadFile: vi.fn(),
}));
import type { Plan, ManifestResponse, NormsStatus, ComplianceStatus, ResultStatus, SolverStatus, PlanSource, GateStatus } from "../../api/types";

const BASE_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED" as NormsStatus, compliance_status: "NON_TYPICAL" as ComplianceStatus, checks: [] },
  result_status: "SUCCESS" as ResultStatus,
  solver_status: "OPTIMAL" as SolverStatus,
  plan_source: "L1" as PlanSource,
  gate1_status: "PASSED" as GateStatus,
  gate2_status: "PASSED" as GateStatus,
  failure_reason: [],
  warnings: [],
  versions: {},
};

const MOCK_MANIFEST: ManifestResponse = {
  plan_id: "p1",
  wagon_id: "11-217",
  result_status: "SUCCESS",
  gate1: "PASSED",
  gate2: "PASSED",
  norms: "PASSED",
  hardware_mass_kg: 1500,
  means: [
    { "средство": "распорная рама", "сечение_мм": "50×50", "длина_мм": 3000, "количество": 2, "усилие_тс": 0.15, "гвозди": "—", "проволока_мм": null, "места": "1-10", "нормпункт": "гл. 11 п. 3.2" },
    // сервер называет средство вместе с пунктом правил («схема шпал (гл. 2 §3.1.1)») —
    // сокращение расшифровываем, точное значение остаётся в подсказке строки
    { "средство": "схема шпал (гл. 2 §3.1.1)", "сечение_мм": null, "длина_мм": null, "количество": null, "усилие_тс": null, "гвозди": null, "проволока_мм": null, "места": "1-10", "нормпункт": "" },
    { "средство": "упорный брусок", "сечение_мм": "100×100", "длина_мм": 2000, "количество": 4, "усилие_тс": 0.1, "гвозди": "40×4", "проволока_мм": null, "места": "1-10", "нормпункт": "гл. 11 п. 3.4" },
  ],
  sequence: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
};

const EMPTY_MANIFEST: ManifestResponse = {
  plan_id: "p1",
  wagon_id: "11-217",
  result_status: "SUCCESS",
  gate1: "PASSED",
  gate2: "PASSED",
  norms: "PASSED",
  hardware_mass_kg: 0,
  means: [],
  sequence: [],
};

describe("заголовок группы ведомости словами (v83)", () => {
  it("список номеров — с числом мест, без склейки «1,2,3»", () => {
    expect(placesGroupTitle("1,2,3")).toBe("Места 1, 2, 3 — всего 3");
  });

  it("диапазон номеров раскрывается — иначе в шапке остаётся «Место 1-5»", () => {
    expect(placesGroupTitle("1-5")).toBe("Места 1, 2, 3, 4, 5 — всего 5");
    // список и диапазон вместе
    expect(placesGroupTitle("7,9-11")).toBe("Места 7, 9, 10, 11 — всего 4");
  });

  it("номера мест идут по возрастанию, даже если сервер отдал их в порядке плана (v85)", () => {
    // живой прогон думпкара: заголовок группы читался как «Места 2,3,4,5,1»
    expect(placesGroupTitle("2,3,4,5,1")).toBe("Места 1, 2, 3, 4, 5 — всего 5");
    // диапазоны тоже выстраиваются по порядку
    expect(placesGroupTitle("9-11,7")).toBe("Места 7, 9, 10, 11 — всего 4");
    // нечисловой мусор не переставляем — только сортируем настоящие номера
    expect(placesGroupTitle("—")).toBe("Крепление вагона целиком (не по отдельным местам)");
  });

  it("одно место называется в единственном числе", () => {
    expect(placesGroupTitle("12")).toBe("Место 12");
    expect(placesGroupTitle(",12,")).toBe("Место 12");
  });

  it("средства вагона целиком названы отдельно от мест", () => {
    // сервер присылает прочерк для крепления, которое держит весь вагон
    expect(placesGroupTitle("—")).toContain("Крепление вагона целиком");
    expect(placesGroupTitle(undefined)).toContain("Крепление вагона целиком");
    expect(placesGroupTitle(null)).toContain("Крепление вагона целиком");
    // пустая строка и один разделитель — тот же смысл
    expect(placesGroupTitle("")).toContain("Крепление вагона целиком");
    expect(placesGroupTitle(",")).toContain("Крепление вагона целиком");
    expect(placesGroupTitle(",")).not.toContain("Место");
  });

  it("несуразный диапазон не раскрываем — показываем как пришло", () => {
    // сервер мог отдать «9-2» или диапазон на тысячи номеров: раскрытие дало бы
    // мусор вместо заголовка, поэтому оставляем часть как есть
    // один номер без раскрытия — форма единственного числа
    expect(placesGroupTitle("9-2")).toBe("Место 9-2");
    expect(placesGroupTitle("1-900")).toBe("Место 1-900");
  });
});

describe("FasteningPanel", () => {
  it("показывает полную ведомость из manifest", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MOCK_MANIFEST} />);
    expect(screen.getByText((c) => c.includes("№ плана: p1"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("вес крепёжных материалов: 1500 кг"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("распорная рама"))).toBeInTheDocument();
    // средство крепления названо словами: пункт правил расшифрован, сырой код — в подсказке
    const mean = screen.getByText((c) => c.includes("схема шпал"));
    // символ § — то же сокращение пункта: расшифровываем вместе с «гл.» (v84)
    expect(mean.textContent).toContain("глава 2 пункт 3.1.1");
    expect(mean.textContent).not.toMatch(/(?:^|[^А-ЯЁа-яё])гл\./);
    expect(mean).toHaveAttribute("title", "схема шпал (гл. 2 §3.1.1)");
    expect(screen.getByText((c) => c === "50×50")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "3000")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "2")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "0.15")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "глава 11 пункт 3.2")).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("упорный брусок"))).toBeInTheDocument();
    expect(screen.getByText((c) => c === "100×100")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "2000")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "4")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "0.1")).toBeInTheDocument();
    expect(screen.getByText((c) => c === "глава 11 пункт 3.4")).toBeInTheDocument();
  });

  it("имя средства с пометкой ссылки — словами, сырое значение в подсказке (v84)", () => {
    // сервер отдаёт имена средств с нормативной пометкой: «схема шпал
    // (гл. 2 §3.1.1)». Раньше такая строка попадала в ячейку как есть.
    const manifest: ManifestResponse = {
      ...MOCK_MANIFEST,
      means: [
        {
          "средство": "схема шпал (гл. 2 §3.1.1)",
          "сечение_мм": "",
          "длина_мм": null,
          "количество": null,
          "усилие_тс": null,
          "гвозди": "",
          "проволока_мм": null,
          "места": "",
          "нормпункт": "ЦМ-943 гл. 2 п. 3.1.1",
        },
      ],
    };
    render(<FasteningPanel plan={BASE_PLAN} manifest={manifest} />);
    expect(screen.getByText("схема шпал (глава 2 пункт 3.1.1)")).toBeInTheDocument();
    // точное значение сервера остаётся в подсказке строки
    expect(screen.getByTitle("схема шпал (гл. 2 §3.1.1)")).toBeInTheDocument();
    const cell = screen.getByText("схема шпал (глава 2 пункт 3.1.1)");
    expect(cell.textContent).not.toMatch(/§/);
    expect(cell.textContent).not.toMatch(/гл\./);
  });

  it("объясняет колонки ведомости и группировку по местам", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MOCK_MANIFEST} />);
    // группировка: одна группа — крепление одного места
    expect(screen.getByText(/Строки сгруппированы по местам груза/)).toBeInTheDocument();
    // каждая колонка названа словами
    expect(screen.getByText(/средство крепления — чем держим груз/)).toBeInTheDocument();
    expect(screen.getByText(/количество — сколько штук взять на место/)).toBeInTheDocument();
    expect(screen.getByText(/пункт правил — по какому пункту правил применено средство/)).toBeInTheDocument();
  });

  it("объясняет, зачем нужна масса крепёжных материалов", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MOCK_MANIFEST} />);
    expect(screen.getByText(/вес крепёжных материалов: 1500 кг/)).toBeInTheDocument();
    // смысл массы: входит в общую массу груза
    expect(screen.getByText(/Вес крепёжных материалов входит в общую массу груза в вагоне/)).toBeInTheDocument();
  });

  it("неизвестную массу крепежа называем причиной, а не молчанием", () => {
    // значения нет вовсе (null) — это молчание сервера, его и называем
    render(<FasteningPanel plan={BASE_PLAN} manifest={{ ...MOCK_MANIFEST, hardware_mass_kg: null as unknown as number }} />);
    expect(screen.getByText(/вес крепёжных материалов: сервер не передал/)).toBeInTheDocument();
    // выдуманного числа нет
    expect(screen.queryByText(/вес крепёжных материалов: \d+/)).toBeNull();
  });

  it("нулевая масса крепежа — переданный факт, а не молчание сервера (v103)", () => {
    // у цистерны и хоппера средств крепления не требуется, и сервер честно присылает
    // ноль. Панель заявляла «сервер не передал», хотя значение пришло — на двух типах
    // вагонов из шести в приёмке
    render(<FasteningPanel plan={BASE_PLAN} manifest={{ ...MOCK_MANIFEST, hardware_mass_kg:  0 }} />);
    expect(screen.getByText(/вес крепёжных материалов: 0 кг/)).toBeInTheDocument();
    expect(screen.queryByText(/сервер не передал/)).not.toBeInTheDocument();
  });

  it("объясняет, что такое ведомость и как ей пользоваться", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MOCK_MANIFEST} />);
    // что это такое
    expect(screen.getByText(/Ведомость крепления — что именно удерживает груз/)).toBeInTheDocument();
    // как пользоваться на практике: по номеру места найти, чем его крепить
    expect(screen.getByText(/Как пользоваться: найдите номер нужного места/)).toBeInTheDocument();
    expect(screen.getByText(/чем именно его крепить/)).toBeInTheDocument();
  });

  it("у цистерны подсказка не советует бруски и гвозди: крепления не требуется", () => {
    // подсказка объясняла ведомость перечнем средств («бруски, рамы, гвозди,
    // проволока») на вагоне, где средств крепления нет вовсе — пользователь
    // искал в панели то, чего в ней не будет
    render(<FasteningPanel plan={BASE_PLAN} wagonType="tank" manifest={{ ...MOCK_MANIFEST, means: [] }} />);
    const hint = document.querySelector(".panel.fast .hint-pop");
    const text = hint?.textContent ?? "";
    expect(text).toMatch(/средств крепления не требуется/i);
    expect(text).not.toMatch(/бруски|гвозди|проволока/);
  });

  it("группирует средства по местам", () => {
    const manifestWithPlaces: ManifestResponse = {
      ...MOCK_MANIFEST,
      means: [
        { "средство": "рама 1", "сечение_мм": "50×50", "длина_мм": 3000, "количество": 2, "усилие_тс": 0.15, "гвозди": "—", "проволока_мм": null, "места": "1-5", "нормпункт": "гл. 11 п. 3.2" },
        { "средство": "рама 2", "сечение_мм": "50×50", "длина_мм": 3000, "количество": 2, "усилие_тс": 0.15, "гвозди": "—", "проволока_мм": null, "места": "6-10", "нормпункт": "гл. 11 п. 3.2" },
      ],
    };
    render(<FasteningPanel plan={BASE_PLAN} manifest={manifestWithPlaces} />);
    // заголовок группы словами: число мест названо, точный список — в подсказке
    expect(screen.getByText(/^Места 1, 2, 3, 4, 5 — всего 5$/)).toBeInTheDocument();
    expect(screen.getByText(/^Места 6, 7, 8, 9, 10 — всего 5$/)).toBeInTheDocument();
  });

  it("средство без размера и количества названо прочерком, а не молчанием", () => {
    // сервер оставляет поля пустыми, когда средство крепления не размечено —
    // в строке должен быть прочерк, а не «undefined» и не пустая ячейка
    const sparse: ManifestResponse = {
      ...MOCK_MANIFEST,
      means: [
        { "средство" : "схема шпал (гл. 2 §3.1.1)" , "сечение_мм" : null , "длина_мм" : null ,
          "количество" : null , "усилие_тс" : null , "гвозди" : null , "проволока_мм" : null ,
          "места" : "1-10" , "нормпункт" : "" },
        // средство без названия: строка не молчит и не показывает «undefined»
        { "средство" : "" , "сечение_мм" : null , "длина_мм" : null ,
          "количество" : null , "усилие_тс" : null , "гвозди" : null , "проволока_мм" : null ,
          "места" : "" , "нормпункт" : "" },
      ],
    };
    render(<FasteningPanel plan={BASE_PLAN} manifest={sparse} />);
    const rows = screen.getAllByRole("row");
    const row = rows[1];
    // безымянное средство попадает в свою группу («места» пусты) — это последняя строка
    const nameless = rows[rows.length -  1];
    // название средства с пунктом правил — словами, точное значение в подсказке
    expect(row.querySelector("td")?.getAttribute("title")).toBe("схема шпал (гл. 2 §3.1.1)");
    expect(row.textContent).toContain("глава 2");
    // все неизмеренные поля — прочерк
    const cells = [...row.querySelectorAll("td")].map((td) => td.textContent?.trim() ?? "");
    expect(cells.slice(1 ,  6)).toEqual(["—", "—", "—", "—", "—"]);
    // безымянное средство — тоже прочерк в первой ячейке, подсказки нет
    const namelessCells = [...nameless.querySelectorAll("td")].map((td) => td.textContent?.trim() ?? "");
    expect(namelessCells[0]).toBe("—");
    expect(nameless.querySelector("td")?.hasAttribute("title")).toBe(false);
  });

  it("рендерит список средств с зазором, усилием, сечением (fallback на план)", () => {
    const plan = {
      ...BASE_PLAN,
      fastening: {
        means: [
          { type: "распорная рама", gap_mm: 250, required_force_t: 0.15, section_mm: [50, 50] },
          { type: "упорный брусок", gap_mm: 180, required_force_t: 0.1, section_mm: [100, 100] },
        ],
        sequence_ok: true,
        tie_points_ok: true,
      },
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    expect(screen.getByText("распорная рама")).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("зазор 250 мм"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("усилие 0.15 тс"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("50×50 мм"))).toBeInTheDocument();
    expect(screen.getByText("упорный брусок")).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("100×100 мм"))).toBeInTheDocument();
  });

  it("в списке средств плана имя с ссылкой тоже словами (v84)", () => {
    // план отдаёт те же имена с пометкой, что и ведомость — оба списка
    // подписаны одинаково
    const plan = {
      ...BASE_PLAN,
      fastening: {
        means: [{ type: "схема шпал (гл. 2 §3.1.1)", gap_mm: 0, required_force_t: 0, section_mm: [50, 50] }],
        sequence_ok: true,
        tie_points_ok: true,
      },
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    expect(screen.getByText("схема шпал (глава 2 пункт 3.1.1)")).toBeInTheDocument();
    expect(screen.queryByText(/§/)).not.toBeInTheDocument();
  });

  it("средство без имени названо родом, а не пустотой (v84)", () => {
    const plan = {
      ...BASE_PLAN,
      fastening: {
        means: [{ gap_mm: 100, required_force_t: 0.1, section_mm: [50, 50] }],
        sequence_ok: true,
        tie_points_ok: true,
      },
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    expect(screen.getByText("средство крепления")).toBeInTheDocument();
  });

  it("пропускает null/undefined в section_mm", () => {
    const plan = {
      ...BASE_PLAN,
      fastening: {
        means: [{ type: "растяжка", gap_mm: 300, required_force_t: 0.2, section_mm: [null, 20] }],
        sequence_ok: true,
        tie_points_ok: true,
      },
    };
    // пустой manifest — проверяем fallback на план
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    expect(screen.getByText("растяжка")).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("20 мм"))).toBeInTheDocument();
  });

  it("отказ ведомости не прячет средства из самого плана (мультивагон, v85)", async () => {
    // мультивагонный расчёт приходит с номером «local»: сервер не хранит его
    // ведомость, запрос падает с «план не найден» — но в самом плане средства
    // крепления есть, и панель обязана показать их, а не голый отказ
    const plan = {
      ...BASE_PLAN,
      plan_id: "local",
      fastening: {
        means: [{ type: "распорная рама", gap_mm: 2168, required_force_t: 12.389, section_mm: [50, 50] }],
        sequence_ok: true,
        tie_points_ok: true,
      },
    };
    vi.mocked(api.manifest).mockRejectedValueOnce(new Error("план не найден"));
    render(<FasteningPanel plan={plan} />);
    await waitFor(() => expect(screen.getByText("распорная рама")).toBeInTheDocument());
    // причина названа: почему показан план, а не ведомость сервера
    expect(screen.getByText(/Сервер не хранит ведомость этого расчёта/)).toBeInTheDocument();
    expect(screen.getByText(/12\.389 тс/)).toBeInTheDocument();
  });

  it("ведомость без данных при наличии средств в плане — показываем план без пояснения об отказе", async () => {
    // сервер ответил null (не отказ): средств в плане достаточно, но ссылаться на
    // отказ запроса нечего — пояснение об ошибке не показываем
    const plan = {
      ...BASE_PLAN,
      fastening: {
        means: [{ type: "упорный брусок", gap_mm: 120 }],
        sequence_ok: true,
        tie_points_ok: true,
      },
    };
    vi.mocked(api.manifest).mockResolvedValueOnce(null as unknown as ManifestResponse);
    render(<FasteningPanel plan={plan} />);
    await waitFor(() => expect(screen.getByText("упорный брусок")).toBeInTheDocument());
    expect(screen.queryByText(/Сервер не хранит ведомость/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Не загружена/)).not.toBeInTheDocument();
  });

  it("план без блока крепления не ломает панель в ожидании ведомости", async () => {
    // сервер мог отдать план без раздела fastening, а ведомость ещё не пришла:
    // панель остаётся в загрузке и не падает на необязанном поле
    const plan = { ...BASE_PLAN, fastening: undefined } as unknown as Plan;
    render(<FasteningPanel plan={plan} />);
    expect(screen.getByText("Загрузка ведомости…")).toBeInTheDocument();
  });

  it("отказ ведомости без средств в плане остаётся отказом", async () => {
    vi.mocked(api.manifest).mockRejectedValueOnce(new Error("план не найден"));
    render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => expect(screen.getByText(/Не загружена: план не найден/)).toBeInTheDocument());
    expect(screen.queryByText(/Сервер не хранит ведомость/)).not.toBeInTheDocument();
  });

  it("план без блока крепления не роняет панель", async () => {
    // сервер мог не отдать fastening: средств в плане нет — называем это причиной
    const plan = { ...BASE_PLAN, fastening: undefined } as unknown as Plan;
    vi.mocked(api.manifest).mockResolvedValueOnce({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(<FasteningPanel plan={plan} />);
    await waitFor(() => expect(screen.getByText(/Средств крепления сервер не назначил/)).toBeInTheDocument());
  });

  it("план с испорченным fastening.means не роняет панель (v85)", () => {
    // офлайн-кэш или чужой план может прийти без массива средств: панель
    // обязана показать ведомость сервера, а не упасть на поле плана
    const plan = {
      ...BASE_PLAN,
      fastening: { means: null as unknown as Record<string, unknown>[], sequence_ok: true, tie_points_ok: true },
    };
    render(<FasteningPanel plan={plan} manifest={MOCK_MANIFEST} />);
    expect(screen.getByText((c) => c.includes("распорная рама"))).toBeInTheDocument();
  });

  it("отказ ведомости при плане без блока крепления остаётся отказом (v85)", async () => {
    // тот же битый план, но ведомость сервера недоступна: защита на доступе
    // к means выдерживает и показывает отказ, а не падение и не выдуманные средства
    const plan = { ...BASE_PLAN, fastening: undefined } as unknown as Plan;
    vi.mocked(api.manifest).mockRejectedValueOnce(new Error("план не найден"));
    render(<FasteningPanel plan={plan} />);
    await waitFor(() => expect(screen.getByText(/Не загружена: план не найден/)).toBeInTheDocument());
    expect(screen.queryByText(/Сервер не хранит ведомость/)).not.toBeInTheDocument();
  });

  it("показывает статус нормативного гейта", () => {
    const plan = {
      ...BASE_PLAN,
      norms: { norms_status: "VIOLATION" as NormsStatus, compliance_status: "NON_TYPICAL" as ComplianceStatus, checks: [] },
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    // статус гейта читаемый, сырой VIOLATION не показываем
    expect(screen.getByText((c) => c.includes("не пройдена — есть нарушения правил"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("VIOLATION"))).not.toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("нетиповая схема"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("NON_TYPICAL"))).not.toBeInTheDocument();
  });

  it("неизвестный код статуса гейта — фразой на виду, код в подсказке", () => {
    const plan = {
      ...BASE_PLAN,
      norms: { norms_status: "WEIRD_NORMS" as NormsStatus, compliance_status: "WEIRD_COMPLIANCE" as ComplianceStatus, checks: [] },
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    // сырые коды не показываем в тексте — только человеческая фраза
    expect(screen.queryByText((c) => c.includes("WEIRD_NORMS"))).not.toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("WEIRD_COMPLIANCE"))).not.toBeInTheDocument();
    // коды остаются в подсказке абзаца для трассировки
    expect(screen.getByTitle("WEIRD_NORMS · WEIRD_COMPLIANCE")).toBeInTheDocument();
  });

  it("блок «Не вошло» с human-readable причинами", () => {
    const plan = {
      ...BASE_PLAN,
      unplaced: [
        { type_id: "box", quantity: 5, reason: "does_not_fit" },
        { type_id: "box2", quantity: 2, reason: "no_support" },
        { type_id: "box3", quantity: 1, reason: "unknown_reason" },
      ],
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    expect(screen.getByText("Не вошло (не поместилось)")).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("box: 5 шт — не влезает по габаритам"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("box2: 2 шт — нет опоры снизу"))).toBeInTheDocument();
    // неизвестная причина — человеческой фразой, сырой код в подсказке строки
    expect(screen.getByTitle("unknown_reason")).toHaveTextContent("причина не расшифрована");
  });

  it("невошедшее место без причины (мультивагон) — честный факт, подсказка пустая", () => {
    // /v1/calc/multi отдаёт unplaced без reason: «причина не расшифрована» врала бы
    const plan = {
      ...BASE_PLAN,
      unplaced: [{ type_id: "box", quantity: 5 }],
    };
    render(<FasteningPanel plan={plan} manifest={EMPTY_MANIFEST} />);
    expect(screen.getByText((c) => c.includes("причина не названа сервером"))).toBeInTheDocument();
    expect(screen.queryByTitle("undefined")).not.toBeInTheDocument();
  });

  it("показывает загрузку, когда manifest не передан", () => {
    render(<FasteningPanel plan={BASE_PLAN} />);
    expect(screen.getByText("Загрузка ведомости…")).toBeInTheDocument();
  });

  it("смена плана снимает ведомость прошлого: номер и масса чужого плана не остаются рядом с ошибкой", async () => {
    // живой прогон: после расчёта, чья ведомость не нашлась, панель показывала
    // «№ плана: <прошлый>» и массу крепежа прошлого плана рядом с «Не загружена» —
    // пользователь видел номер одного плана и отказ по другому
    vi.mocked(api.manifest).mockResolvedValueOnce(MOCK_MANIFEST);
    const { rerender } = render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => expect(screen.getByText(/№ плана: p1/)).toBeInTheDocument());

    // новый план: его ведомость не найдена — панель обязана говорить только о нём
    vi.mocked(api.manifest).mockRejectedValueOnce(new Error("план не найден"));
    rerender(<FasteningPanel plan={{ ...BASE_PLAN, plan_id: "p2" }} />);
    await waitFor(() => expect(screen.getByText(/Не загружена/)).toBeInTheDocument());
    expect(screen.queryByText(/№ плана: p1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/вес крепёжных материалов: 1500/)).not.toBeInTheDocument();
  });

  it("ведомость без данных — предупреждение человеческой фразой, а не пустым абзацем", async () => {
    // сервер вернул null вместо ведомости: состояние панели не определено — честная фраза
    vi.mocked(api.manifest).mockResolvedValueOnce(null as unknown as ManifestResponse);
    render(<FasteningPanel plan={BASE_PLAN} />);
    await waitFor(() => {
      expect(screen.getByText(/Крепление требует внимания/)).toBeInTheDocument();
    });
  });
});
describe("ведомость без средств крепления — пояснение по устройству вагона (v85/v90)", () => {
  it("у цистерны груз держит котло, а не стенки", async () => {
    vi.mocked(api.manifest).mockResolvedValue({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(<FasteningPanel plan={BASE_PLAN} wagonType="tank" />);
    await waitFor(() =>
      expect(screen.getByText(/Наливной груз удерживается котлом цистерны/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/удержание стенками/)).not.toBeInTheDocument();
  });

  it("у хоппера груз держит кузов с бункерами", async () => {
    vi.mocked(api.manifest).mockResolvedValue({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(<FasteningPanel plan={BASE_PLAN} wagonType="hopper" />);
    await waitFor(() =>
      expect(screen.getByText(/Насыпной груз удерживается бункерами кузова хоппера/)).toBeInTheDocument(),
    );
  });

  it("у думпкара названы откидные борта", async () => {
    vi.mocked(api.manifest).mockResolvedValue({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(<FasteningPanel plan={BASE_PLAN} wagonType="open" openKind="dumpcar" />);
    await waitFor(() =>
      expect(screen.getByText(/конструкцией кузова думпкара/)).toBeInTheDocument(),
    );
  });

  it("у крытого вагона остаётся плотная укладка со ссылкой на главу", async () => {
    vi.mocked(api.manifest).mockResolvedValue({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(<FasteningPanel plan={BASE_PLAN} wagonType="covered" />);
    await waitFor(() =>
      expect(screen.getByText(/Плотная укладка — удержание стенками вагона \(глава\s+11 ТУ ЦМ-943, пункт\s+2\.1\)/)).toBeInTheDocument(),
    );
  });

  it("у платформы о стенках ничего не утверждаем — средств крепления сервер не назначил", async () => {
    // v90: у платформы стенок нет, прежняя подпись называла их на любом вагоне
    vi.mocked(api.manifest).mockResolvedValue({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(<FasteningPanel plan={BASE_PLAN} wagonType="open" openKind="platform" />);
    await waitFor(() =>
      expect(screen.getByText(/Средств крепления сервер не назначил для этого плана/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/удержание стенками/)).not.toBeInTheDocument();
  });

  it("отказ ведомости у думпкара называет причину отсутствия средств, а не молчит", async () => {
    // приёмка зоны «думпкар», второй круг: план из офлайн-кэша открывается после
    // устаревания плана на сервере — ведомость не грузится («план не найден»), и
    // экран оставался одним «Не загружена»: причина по устройству вагона (у
    // думпкара средств крепления не требуется вовсе) при этом известна из плана
    vi.mocked(api.manifest).mockRejectedValueOnce(new Error("план не найден"));
    render(<FasteningPanel plan={BASE_PLAN} wagonType="open" openKind="dumpcar" />);
    await waitFor(() => expect(screen.getByText(/Не загружена: план не найден/)).toBeInTheDocument());
    expect(screen.getByText(/конструкцией кузова думпкара/)).toBeInTheDocument();
  });

  it("невошедшее место думпкара названо родом из кода, а не сырым идентификатором", async () => {
    // приёмка зоны «думпкар», третий круг: ведомость повторяет список «Не вошло»,
    // и тип места номенклатуры сервера («dump-ore») уходил туда сырым
    vi.mocked(api.manifest).mockResolvedValue({ plan_id: "p1", means: [] } as unknown as ManifestResponse);
    render(
      <FasteningPanel
        plan={{ ...BASE_PLAN, unplaced: [{ type_id: "dump-ore", quantity: 2, reason: "does_not_fit" }] }}
        wagonType="open"
        openKind="dumpcar"
      />,
    );
    await waitFor(() => expect(screen.getByText(/груз думпкара/)).toBeInTheDocument());
    expect(screen.queryByText(/dump-ore/)).not.toBeInTheDocument();
  });

  it("emptyMeansText без типа вагона не падает и не выдумывает стены", () => {
    expect(emptyMeansText()).toMatch(/не назначил/);
    expect(emptyMeansText()).not.toMatch(/стенками/);
  });
});

describe("FasteningPanel — дружелюбные подписи (v76)", () => {
  it("пояснение, что такое ведомость крепления, и human-заголовки колонок", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MOCK_MANIFEST} />);
    expect(screen.getByText(/что именно удерживает груз в вагоне/)).toBeInTheDocument();
    expect(screen.getByText("Средство крепления")).toBeInTheDocument();
    expect(screen.getByText("Сечение, мм (толщина × ширина)")).toBeInTheDocument();
    expect(screen.getByText("Количество, шт")).toBeInTheDocument();
    expect(screen.getByText("Усилие, тс (тонна-сила)")).toBeInTheDocument();
    expect(screen.getByText("Гвозди (длина × диаметр), мм")).toBeInTheDocument();
    expect(screen.getByText("Проволока (диаметр), мм")).toBeInTheDocument();
    expect(screen.getByText("Пункт правил")).toBeInTheDocument();
    // жаргон «нормпункт» не показываем
    expect(screen.queryByText("Нормпункт")).not.toBeInTheDocument();
  });

  it("блок норм подписан человеческим языком", () => {
    render(<FasteningPanel plan={BASE_PLAN} manifest={MOCK_MANIFEST} />);
    expect(screen.getByText("Проверка по правилам перевозки")).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("статус: пройдена"))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("схема размещения: нетиповая схема"))).toBeInTheDocument();
  });
});
