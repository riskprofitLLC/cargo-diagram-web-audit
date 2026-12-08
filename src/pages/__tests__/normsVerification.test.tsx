// Экран сверки с нормативом: пустое состояние, таблица факт/порог/результат/цитата,
// выгрузка протокола (JSON + печать), блок нарушений, сравнение протоколов двух планов.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NormsVerification, loadComparePlan } from "../NormsVerification";
import type { Plan } from "../../api/types";

// состояния запросов по ключу — переключаются между тестами
const queries: Record<string, { data?: unknown; isPending?: boolean; isError?: boolean }> = {};
function setQuery(key: string, data: unknown) {
  queries[key] = { data };
}

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) =>
    queries[String(queryKey[0])] ?? { data: undefined, isPending: false, isError: false },
}));

vi.mock("../../api/client", () => ({
  api: {
    revisions: vi.fn(),
    audit: vi.fn(),
    planById: vi.fn(),
    wagon: vi.fn(),
    catalogState: vi.fn(),
    passportGaps: vi.fn(),
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
  },
}));

import { api } from "../../api/client";

vi.mock("../../api/offline", () => ({
  loadOfflinePlans: () => offlinePlans,
}));

let offlinePlans: Plan[] = [];

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p-42",
    wagon_id: "11-217",
    placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: {
      norms_status: "PASSED",
      compliance_status: "NON_TYPICAL",
      checks: [
        { name: "gate1", status: "PASSED", applicable_rules: ["CT_LONG"] },
        {
          name: "ct_height_above_rail",
          status: "ПРОВЕРЕНО",
          value_mm: 2100,
          norm_point: "ЦМ-943 гл. 10 п. 10.4.1",
          edition: "ЦМ-943 изм. 23.10.2017",
        },
        {
          formula: "l_c = интерполяция табл. 10",
          inputs: { масса_груза_т: 43.4 },
          result_mm: 1790,
          norm_point: "ЦМ-943 табл. 10, п. 6.3.1",
        },
        { name: "GAP", status: "NOT_CHECKED", reason: "вне области применимости" },
      ],
    },
    result_status: "SUCCESS",
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "PASSED",
    failure_reason: [],
    versions: {},
    ...overrides,
  };
}

function otherPlan(): Plan {
  const p = makePlan({ plan_id: "p-7" });
  p.norms.checks = [
    { name: "gate1", status: "FAILED", applicable_rules: ["CT_LONG"] },
    {
      name: "ct_height_above_rail",
      status: "ПРОВЕРЕНО",
      value_mm: 2400,
      norm_point: "ЦМ-943 гл. 10 п. 10.4.1",
      edition: "ЦМ-943 изм. 23.10.2017",
    },
  ];
  return p;
}

beforeEach(() => {
  for (const k of Object.keys(queries)) delete queries[k];
  offlinePlans = [];
  localStorage.clear();
  setQuery("revisions", {
    report: { ok: true },
    documents: { "tu_cm943.json": "текстовая база КонсультантПлюс, изм. 23.10.2017" },
  });
  setQuery("audit", [
    { plan_id: "p-42", wagon_id: "11-217", created: "2026-11-10T12:00:00Z", result_status: "SUCCESS" },
    { plan_id: "p-7", wagon_id: "11-217", created: "2026-11-09T12:00:00Z", result_status: "FAILED" },
  ]);
  setQuery("compare-plan", otherPlan());
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:mock"),
      revokeObjectURL: vi.fn(),
    }),
  );
});

describe("NormsVerification", () => {
  it("без плана — пустое состояние и кнопка перехода к расчёту", () => {
    const onOpenCalc = vi.fn();
    render(<NormsVerification plan={null} onOpenCalc={onOpenCalc} />);
    expect(screen.getByText(/План ещё не рассчитан/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "К расчёту" }));
    expect(onOpenCalc).toHaveBeenCalledTimes(1);
  });

  it("с планом — шапка, чипы гейтов словами, заголовок для печати", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText("p-42")).toBeInTheDocument();
    expect(screen.getByText("11-217")).toBeInTheDocument();
    expect(screen.getAllByText("пройдена").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("нетиповая схема")).toBeInTheDocument();
    expect(screen.getByText(/Проверено пунктов: 4/)).toBeInTheDocument();
    expect(screen.getByText(/Протокол сверки схемы погрузки с нормативом/)).toBeInTheDocument();
  });

  it("таблица: факт, порог, результат и цитата с редакцией в каждой строке", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    for (const col of ["Проверка", "Пункт норматива (цитата)", "Факт", "Порог (допуск)", "Результат", "Примечание"]) {
      expect(screen.getByRole("columnheader", { name: col })).toBeInTheDocument();
    }
    const titleCell = screen.getByText("высота центра тяжести вагона с грузом над уровнем головки рельса");
    expect(titleCell).toHaveAttribute("title", "ct_height_above_rail");
    expect(screen.getByText("2100 мм")).toBeInTheDocument();
    expect(screen.getByText("проверена")).toBeInTheDocument();
    // цитата: документ + своя редакция + пункт — в одной строке ячейки
    expect(
      screen.getByText(
        /ТУ ЦМ-943 — правила размещения и крепления грузов, ЦМ-943 изм\. 23\.10\.2017 — ЦМ-943 глава 10 пункт 10\.4\.1/,
      ),
    ).toBeInTheDocument();
    // у трассировки нет своей редакции — цитата с редакцией из /v1/norms/revisions
    expect(
      screen.getByText(/КонсультантПлюс, изм\. 23\.10\.2017 — ЦМ-943 таблица 10, пункт 6\.3\.1/),
    ).toBeInTheDocument();
    expect(screen.getByText("1790 мм")).toBeInTheDocument();
    expect(screen.getByText(/входные: масса_груза_т: 43\.4/)).toBeInTheDocument();
    expect(screen.getByText("трассировка формулы")).toBeInTheDocument();
    expect(screen.getByText("не проводилась")).toBeInTheDocument();
    expect(screen.getByText("вне области применимости")).toBeInTheDocument();
  });

  it("нарушения плана выводятся списком со значением; нарушение без значения — без него", () => {
    const plan = makePlan({ failure_reason: [{ code: "ЦТ_ПРОДОЛЬНОЕ", objects: [], value: 2100 }] });
    render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Нарушения \(блокируют выдачу плана\)/)).toBeInTheDocument();
    expect(screen.getByText(/Продольное смещение центра тяжести/)).toBeInTheDocument();
    expect(screen.getByText(/значение: 2100/)).toBeInTheDocument();

    const plan2 = makePlan({ failure_reason: [{ code: "ПЕРЕГРУЗ_МАССА", objects: ["box-1"] }] });
    render(<NormsVerification plan={plan2} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Превышена грузоподъёмность/)).toBeInTheDocument();
  });

  it("невошедшие места названы на экране сверки с причиной и шагом (v133)", () => {
    // протокол и пакет несут остаток списком, но подписывать протокол, не видя
    // что не поместилось, нельзя: вердикт «с замечаниями» один не говорит
    const plan = makePlan({
      unplaced: [
        { type_id: "box-600x400x400", quantity: 5, reason: "does_not_fit" },
        { type_id: "box-1200x800x600", quantity: 2 },
      ],
    });
    render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Не вошло \(не поместилось\)/)).toBeInTheDocument();
    // причина словами и шаг рядом; у мультивагона причины нет — честный факт
    // строка остатка: название из справочника, причина словами, шаг рядом
    const row = screen.getByTitle("does_not_fit");
    expect(row).toHaveTextContent("Ящик 600×400×400");
    expect(row).toHaveTextContent("не влезает по габаритам");
    expect(row).toHaveTextContent("Что сделать:");
    expect(screen.getByText((c) => c.includes("причина не названа сервером"))).toBeInTheDocument();
  });

  it("невошедшее место думпкара названо родом из кода, а не сырым идентификатором", () => {
    // приёмка зоны «думпкар», третий круг: остаток номенклатуры сервера
    // («dump-ore») уходил в протокол и на экран сверки сырым кодом
    const plan = makePlan({
      unplaced: [{ type_id: "dump-ore", quantity: 2, reason: "does_not_fit" }],
    });
    render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    const row = screen.getByTitle("does_not_fit");
    expect(row).toHaveTextContent("груз думпкара");
    expect(row).not.toHaveTextContent("dump-ore");
  });

  it("полное размещение — раздела «Не вошло» на экране сверки нет", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.queryByText(/Не вошло \(не поместилось\)/)).not.toBeInTheDocument();
  });

  it("причина отказа словами (v298): reason сервера виден в списке нарушений", () => {
    const plan = makePlan({
      failure_reason: [
        {
          code: "МЕСТО_ЗАБЛОКИРОВАНО",
          objects: [],
          reason: "высота дверного проёма модели не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА)",
        },
      ],
    });
    render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Причина: высота дверного проёма модели не размечена/)).toBeInTheDocument();
    expect(screen.queryByText(/ТРЕБУЕТСЯ/)).not.toBeInTheDocument();
  });

  it("план без поштучных проверок — честное сообщение; checks не массивом — то же", () => {
    const plan = makePlan();
    plan.norms.checks = [];
    const { unmount } = render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Сервер не передал поштучных проверок/)).toBeInTheDocument();
    unmount();
    const plan2 = makePlan();
    (plan2.norms as { checks: unknown }).checks = "мусор";
    render(<NormsVerification plan={plan2} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Сервер не передал поштучных проверок/)).toBeInTheDocument();
  });

  it("кнопка протокола скачивает JSON: цитаты с фолбэком редакции внутри", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Скачать протокол (JSON)" }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    expect(blob.type).toBe("application/json");
    return blob.text().then((text) => {
      const proto = JSON.parse(text);
      expect(proto.protocol).toBe("norms-verification");
      expect(proto.plan_id).toBe("p-42");
      expect(proto.checks).toHaveLength(4);
      expect(proto.checks[1].fact).toBe("2100 мм");
      expect(proto.checks[1].citation).toContain("ЦМ-943 изм. 23.10.2017");
      // трассировка получила редакцию из revisions
      expect(proto.checks[2].edition).toBe("текстовая база КонсультантПлюс, изм. 23.10.2017");
      expect(proto.checks[2].citation).toContain("таблица 10");
      expect(proto.checks[2].limit).toBe("1790 мм");
      expect(clickSpy).toHaveBeenCalledTimes(1);
      clickSpy.mockRestore();
    });
  });

  it("кнопка печати вызывает window.print", () => {
    const printSpy = vi.fn();
    vi.stubGlobal("print", printSpy);
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Печать протокола" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("других планов нет — сравнение недоступно", () => {
    setQuery("audit", []);
    offlinePlans = [];
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Других планов пока нет/)).toBeInTheDocument();
    expect(screen.queryByLabelText("План для сравнения протоколов")).not.toBeInTheDocument();
  });

  it("выбор второго плана — таблица изменений: статус и факт было/стало", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    // текущий план исключён из списка
    const select = screen.getByLabelText("План для сравнения протоколов");
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options.some((t) => t?.includes("p-42"))).toBe(false);
    expect(options.some((t) => t?.includes("p-7 · 11-217 (сервер)"))).toBe(true);
    fireEvent.change(select, { target: { value: "server:p-7" } });
    // сводка diff: «было» — выбранный план p-7, «стало» — текущий p-42
    expect(screen.getByText(/изменено проверок: 2/)).toBeInTheDocument();
    // gate1: PASSED → FAILED (в diff «было» = p-7)
    expect(screen.getByText("не пройдена")).toBeInTheDocument();
    // факт высоты ЦТ изменился 2400 → 2100 (2100 мм есть и в основной таблице, и в diff)
    expect(screen.getByText("2400 мм")).toBeInTheDocument();
    expect(screen.getAllByText("2100 мм").length).toBeGreaterThanOrEqual(2);
  });

  it("один план в кэше и на сервере — варианты различимы и берут свой источник", () => {
    // список показывает план дважды: «(сервер)» и «(офлайн)». Выбор варианта
    // обязан что-то значить — значение option несёт источник, и запрос уходит
    // по нему (данные кэша не выдаются за серверные)
    offlinePlans = [otherPlan()];
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const select = screen.getByLabelText("План для сравнения протоколов") as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toContain("server:p-7");
    expect(values).toContain("offline:p-7");
    fireEvent.change(select, { target: { value: "offline:p-7" } });
    expect(screen.getByText(/изменено проверок: 2/)).toBeInTheDocument();
  });

  it("офлайн-планы тоже в списке сравнения и помечены", () => {
    setQuery("audit", []);
    offlinePlans = [otherPlan()];
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const select = screen.getByLabelText("План для сравнения протоколов");
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options.some((t) => t?.includes("p-7 · 11-217 (офлайн)"))).toBe(true);
  });

  it("второй план грузится / упал — свои состояния", () => {
    queries["compare-plan"] = { data: undefined, isPending: true };
    const { unmount } = render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText("Загрузка второго плана…")).toBeInTheDocument();
    unmount();
    queries["compare-plan"] = { data: undefined, isError: true };
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Второй план недоступен");
  });

  it("протоколы идентичны — «Проверки не изменились»", () => {
    const same = makePlan({ plan_id: "p-7" });
    queries["compare-plan"] = { data: same };
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText(/изменено проверок: 0/)).toBeInTheDocument();
    expect(screen.getByText("Проверки не изменились.")).toBeInTheDocument();
  });

  it("план есть и в кэше, и на сервере — выбор варианта «сервер» отдаёт серверную версию", async () => {
    // список сравнения показывает один план двумя вариантами — «(сервер)» и
    // «(офлайн)». loadComparePlan всегда брал кэш, поэтому выбор СЕРВЕРНОГО
    // варианта молча подставлял сохранённую копию: данные кэша выдавались за
    // серверные, и сравнение шло против устаревшего плана
    offlinePlans = [otherPlan()];
    const serverCopy = makePlan({ plan_id: "p-7", result_status: "FAILED" });
    vi.mocked(api.planById).mockResolvedValueOnce(serverCopy);
    const fromServer = await loadComparePlan("p-7", "server");
    expect(fromServer.result_status).toBe("FAILED");
    expect(api.planById).toHaveBeenCalledWith("p-7");
    // вариант «офлайн» по-прежнему берёт кэш и не трогает сервер
    vi.mocked(api.planById).mockClear();
    const fromCache = await loadComparePlan("p-7", "offline");
    expect(fromCache.result_status).toBe("SUCCESS");
    expect(api.planById).not.toHaveBeenCalled();
  });

  it("loadComparePlan: сначала офлайн-кэш, иначе сервер", async () => {
    offlinePlans = [otherPlan()];
    await expect(loadComparePlan("p-7")).resolves.toMatchObject({ plan_id: "p-7" });
    expect(api.planById).not.toHaveBeenCalled();
    offlinePlans = [];
    vi.mocked(api.planById).mockResolvedValueOnce(makePlan({ plan_id: "p-9" }));
    await expect(loadComparePlan("p-9")).resolves.toMatchObject({ plan_id: "p-9" });
    expect(api.planById).toHaveBeenCalledWith("p-9");
  });

  it("аудит не массивом — список сравнения пуст, без падения", () => {
    setQuery("audit", "мусор");
    offlinePlans = [];
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Других планов пока нет/)).toBeInTheDocument();
  });

  it("сброс выбора плана («— не выбран —») прячет diff", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const select = screen.getByLabelText("План для сравнения протоколов");
    fireEvent.change(select, { target: { value: "server:p-7" } });
    expect(screen.getByText(/изменено проверок:/)).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "" } });
    expect(screen.queryByText(/изменено проверок:/)).not.toBeInTheDocument();
  });

  it("поле исчезло в новом плане — в diff «стало» прочерк", () => {
    const before = makePlan({ plan_id: "p-7" });
    before.norms.checks = [{ name: "GAP", status: "PASSED", reason: "было примечание" }];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [{ name: "GAP", status: "PASSED", value_mm: 50 }];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    // строка diff: примечание было, стало — прочерк
    const row = screen.getByText("было примечание").closest("tr")!;
    expect(row).toHaveTextContent("примечание");
    expect(row).toHaveTextContent("—");
    // факт появился только в новом плане: в «было» прочерк (50 мм есть и в таблице протокола).
    // Сравнение идёт выше пошаговой лентой экрана, поэтому строка diff — первая из найденных
    const factRow = screen.getAllByText("50 мм")[0].closest("tr")!;
    expect(factRow).toHaveTextContent("факт");
    expect(factRow).toHaveTextContent("—");
  });

  it("подпись эксперта: поля на экране, дата по умолчанию сегодня, сохранение в localStorage", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const expert = screen.getByLabelText("ФИО эксперта");
    const date = screen.getByLabelText("Дата подписи") as HTMLInputElement;
    expect(date.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    fireEvent.change(expert, { target: { value: "Иванов И.И." } });
    fireEvent.change(date, { target: { value: "2026-11-30" } });
    expect(localStorage.getItem("norms-expert-signature")).toBe(
      JSON.stringify({ expert: "Иванов И.И.", date: "2026-11-30" }),
    );
    // подпись видна в заголовке для печати
    expect(screen.getByText(/эксперт: Иванов И\.И\. · дата подписи: 2026-11-30/)).toBeInTheDocument();
  });

  it("подпись из localStorage подхватывается при открытии экрана", () => {
    localStorage.setItem("norms-expert-signature", JSON.stringify({ expert: "Петров П.П.", date: "2026-11-01" }));
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect((screen.getByLabelText("ФИО эксперта") as HTMLInputElement).value).toBe("Петров П.П.");
    expect((screen.getByLabelText("Дата подписи") as HTMLInputElement).value).toBe("2026-11-01");
  });

  it("подписанный протокол в JSON несёт signature", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("ФИО эксперта"), { target: { value: "Иванов И.И." } });
    fireEvent.click(screen.getByRole("button", { name: "Скачать протокол (JSON)" }));
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    return blob.text().then((text) => {
      const proto = JSON.parse(text);
      expect(proto.signature).toEqual({ expert: "Иванов И.И.", date: proto.signature.date });
      expect(proto.signature.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      clickSpy.mockRestore();
    });
  });

  it("diff показывает «почему»: причины метаданных и колонка «Почему» в таблице", () => {
    const before = otherPlan();
    before.versions = { seed: 1, input_hash: "aaa" };
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.versions = { seed: 2, input_hash: "bbb" };
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText(/Почему изменилось:/)).toBeInTheDocument();
    expect(screen.getByText("другой сид расчёта")).toBeInTheDocument();
    expect(screen.getByText("изменён вход расчёта (груз/параметры, хэш)")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Почему" })).toBeInTheDocument();
    // строка изменения статуса gate1 — причина «другой сид расчёта; изменён вход расчёта..."
    expect(screen.getAllByText(/другой сид расчёта; изменён вход расчёта/).length).toBeGreaterThan(0);
  });

  it("метаданные планов совпадают — «Входные параметры совпадают», причина строки — пересчёт", () => {
    const before = otherPlan();
    before.versions = { seed: 1 };
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.versions = { seed: 1 };
    // столько же проверок, сколько в «было», иначе сработает причина checks_count
    current.norms.checks = [
      { name: "gate1", status: "PASSED" },
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2400 },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText(/Входные параметры планов совпадают/)).toBeInTheDocument();
    expect(screen.getAllByText("пересчёт плана без смены входных параметров").length).toBeGreaterThan(0);
  });

  it("поле только в «было» — в причине «стало: —»", () => {
    const before = otherPlan();
    before.versions = { seed: 1, input_hash: "aaa" };
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.versions = {};
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    const li = screen.getByText("другой сид расчёта").closest("li")!;
    expect(li).toHaveTextContent("было: 1 → стало: —");
  });

  it("поле только в «стало» — в причине «было: —»", () => {
    const before = otherPlan();
    before.versions = {};
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.versions = { seed: 3 };
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    const li = screen.getByText("другой сид расчёта").closest("li")!;
    expect(li).toHaveTextContent("было: — → стало: 3");
  });

  it("вывод по главам ТУ: какие главы изменили вердикт между протоколами", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText("Какие главы ТУ изменили вердикт")).toBeInTheDocument();
    // оба протокола приняты — вердикт не двигался, но главы с изменившимися пунктами видны.
    // Рубрика вердикта названа заголовком карточки сводки (единственное место,
    // не дублем строкой): «было» → «стало» и направление сдвига
    expect(
      screen.getByRole("heading", {
        name: /Сводка сравнения протоколов: принята → принята \(без изменений\)/,
      }),
    ).toBeInTheDocument();
    // у каждой проверки главы указан её пункт нормы
    expect(
      screen.getByText("глава 10: ct_height_above_rail — ЦМ-943 гл. 10 п. 10.4.1"),
    ).toBeInTheDocument();
    // проверка без пункта норматива — в «общие», без пункта в строке
    expect(screen.getByText("общие: gate1")).toBeInTheDocument();
    // сводка по главам ТУ с числом изменившихся проверок в каждой и итоговым
    // счётчиком затронутых глав
    expect(screen.getByText(/Изменилось проверок: 2 · затронуто глав ТУ: 2/)).toBeInTheDocument();
    expect(screen.getByText(/по главам ТУ: глава 10 — 1; общие — 1/)).toBeInTheDocument();
    // честная сноска: правки вердикт не сдвинули
    expect(screen.getByText(/Вердикт при этом не изменился/)).toBeInTheDocument();
    // пункт чек-листа «эталонная сверка» называет план сравнения — тем же текстом,
    // что уйдёт в пакет экспертизы
    const note = screen.getByText(/diff и вывод по главам ТУ построены на экране/);
    expect(note).toHaveTextContent("(с планом p-7)");
    // масштаб правки числом — по чек-листу видно, сколько проверок сдвинулось
    expect(note).toHaveTextContent("изменилось проверок: 2");
    // и сколько глав ТУ затронуто — охват правки по нормам
    expect(note).toHaveTextContent("затронуто глав ТУ: 2");
    // общий охват сверки одной строкой — тем же текстом, что уйдёт в пакет
    expect(note).toHaveTextContent("общий охват сверки:");
    // охват назван для обоих протоколов: без стороны «было» непонятно, вырос он
    // после правки или упал. В этом сценарии оба протокола закрыты на половину
    expect(note).toHaveTextContent(/общий охват сверки: было\s+50\s*%\s*→\s*стало\s+50\s*%/);
    // затронутые проверки, а не только главы: по пакету видно, сколько пунктов
    // норм двигалось в целом, включая появившиеся и исчезнувшие
    expect(note).toHaveTextContent(/всего затронутых проверок с учётом новых и исчезнувших пунктов:\s+\d+/);
    // три категории названы числами, а не одним итогом: без разделения на
    // появившиеся и исчезнувшие аудитор вычитает «стало» из «было» вручную
    expect(note).toHaveTextContent(/появилось пунктов:\s+\d+/);
    expect(note).toHaveTextContent(/исчезло пунктов:\s+\d+/);
    // затронутые проверки названы словами, а не машинными ключами: пакет читает
    // человек, а «ct_height_above_rail» в списке пунктов норм — жаргон
    expect(note).toHaveTextContent(
      "высота центра тяжести вагона с грузом",
    );
    expect(note).not.toHaveTextContent("ct_height_above_rail");
    // и сами затронутые проверки — пункт называет, какие пункты норм двигались,
    // подписями для человека, а не машинными ключами
    expect(note).toHaveTextContent(
      /затронутые проверки: изменились — высота центра тяжести вагона с грузом над уровнем головки рельса/,
    );
    // та же строка на экране сверки, а не только в пакете: у каждой затронутой
    // проверки назван её пункт нормы — видно, какое место документа изменилось
    expect(
      screen.getAllByText(
        /затронутые проверки: изменились — высота центра тяжести вагона с грузом над уровнем головки рельса \(ЦМ-943 гл\. 10 п\. 10\.4\.1\)/,
      ).length,
    ).toBeGreaterThan(0);
    // и та же раскладка по направлению изменения каждой проверки — на экране
    // сверки, а не только в пакете: что правка улучшила, что ухудшила и что
    // поменялось без последствий для результата
    expect(
      screen.getAllByText(/затронутые проверки по итогу правки:/).length,
    ).toBeGreaterThan(0);
    // рубрика сравнения — вердикт сверки и его направление — названа и в пакете
    // §11 тем же текстом, что на экране (единый источник подписей). Здесь оба
    // протокола приняты — направление «без изменений»
    expect(note).toHaveTextContent("вердикт сверки: принята → принята (без изменений)");
    // сводка сравнения показана одной карточкой — тем же составом, что уходит в
    // пакет §11 полем compare_summary
    const card = screen.getByLabelText("Сводка сравнения протоколов");
    expect(card).toBeInTheDocument();
    // рубрика по вердикту сверки названа заголовком карточки: «было» → «стало»
    // и направление сдвига
    expect(
      within(card).getByRole("heading", {
        name: /Сводка сравнения протоколов: принята → принята \(без изменений\)/,
      }),
    ).toBeInTheDocument();
    // итог правки по нормам одной строкой: числа появившихся и исчезнувших
    // пунктов, счётчик затронутых глав и общий охват сверки для обоих протоколов
    expect(card).toHaveTextContent(
      /Появилось пунктов норм: \d+ · исчезло пунктов норм: \d+ · затронуто глав ТУ: \d+ · общий охват сверки: было \d+(?:,\d+)?% → стало \d+(?:,\d+)?%/,
    );
    // планы сравнения по id и число изменившихся проверок — сводка читается без
    // экрана и без поиска планов по полям вывода сравнения
    expect(card).toHaveTextContent(/Планы сравнения: p-7 → .+ · изменилось проверок: 2/);
    // числа появившихся и исчезнувших пунктов и счётчик затронутых глав
    expect(card).toHaveTextContent(/Появилось пунктов норм: \d+ · исчезло пунктов норм: \d+ · затронуто глав ТУ: \d+/);
    // общий охват сверки обеих сторон назван в той же строке итога (см. выше)
    // печатный вид затронутых проверок — таблицей, сгруппированной по
    // направлению изменения каждой: у рубрики свой подзаголовок с числом проверок
    expect(within(card).getByText(/улучшение — проверок: 1/)).toBeInTheDocument();
    expect(within(card).getByText(/без смены результата — проверок: \d+/)).toBeInTheDocument();
    // у проверки — подпись для человека и пункт нормы отдельными колонками
    const row = within(card)
      .getAllByRole("row")
      .find((r) => r.textContent?.includes("высота центра тяжести вагона с грузом"));
    expect(row).toBeDefined();
    expect(row).toHaveTextContent("без смены результата");
    expect(row).toHaveTextContent("ЦМ-943 гл. 10 п. 10.4.1");
    expect(card).not.toHaveTextContent("ct_height_above_rail");
  });

  it("сводка сравнения называет охват стороны «стало» без проверок, а не молчит", () => {
    // протокол «стало» без проверок: охвата нет, но сводка обязана назвать это
    // словом — иначе строку «Общий охват сверки: … → » читают как обрыв
    const before = otherPlan();
    before.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
    ];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    const card = screen.getByLabelText("Сводка сравнения протоколов");
    expect(card).toHaveTextContent(
      /общий охват сверки: было \d+(?:,\d+)?% → «стало» без проверок/,
    );
  });

  it("сводка сравнения называет охват стороны «было» без проверок, а не молчит", () => {
    // обратная сторона: в «было» проверок нет, в «стало» есть — строка итога
    // называет это словом, а не пропускает охват
    const before = otherPlan();
    before.norms.checks = [];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByLabelText("Сводка сравнения протоколов")).toHaveTextContent(
      /общий охват сверки: «было» без проверок → стало \d+(?:,\d+)?%/,
    );
  });

  it("оба протокола без проверок — строка итога называет это словом", () => {
    // ни одной проверки ни в одном протоколе: пропускать охват нельзя, иначе
    // строка итога читается как потерянное значение
    const before = otherPlan();
    before.norms.checks = [];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByLabelText("Сводка сравнения протоколов")).toHaveTextContent(
      "общий охват сверки: оба протокола без проверок",
    );
  });

  it("вывод по главам ТУ при смене вердикта между протоколами", () => {
    const before = otherPlan();
    before.norms.checks = [{ name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" }];
    queries["compare-plan"] = { data: before };
    const current = makePlan({ result_status: "FAILED", gate1_status: "FAILED" });
    current.failure_reason = [{ code: "ЦТ_ПРОДОЛЬНОЕ", objects: [] }];
    current.norms.norms_status = "VIOLATION";
    current.norms.checks = [{ name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" }];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    // «было» — чистый план p-7, «стало» — отклонённый текущий; рубрика вердикта —
    // в карточке сводки сравнения
    expect(
      within(screen.getByLabelText("Сводка сравнения протоколов")).getByRole("heading", {
        name: /Сводка сравнения протоколов: принята → отклонена \(стало хуже\)/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("глава 11: gate1 — ЦМ-943 гл. 11 п. 11.2")).toBeInTheDocument();
    // карточка сводки называет рубрику по вердикту сверки и направление сдвига.
    // Вердикт стал хуже (в текущем плане продольное ЦТ), а сама проверка главы
    // улучшилась — рубрики независимы, и это видно по карточке
    const card = screen.getByLabelText("Сводка сравнения протоколов");
    expect(
      within(card).getByRole("heading", {
        name: /Сводка сравнения протоколов: принята → отклонена \(стало хуже\)/,
      }),
    ).toBeInTheDocument();
    const row = within(card)
      .getAllByRole("row")
      .find((r) => r.textContent?.includes("размещение и нагрузки"));
    expect(row).toBeDefined();
    expect(row).toHaveTextContent("улучшение");
    expect(row).toHaveTextContent("ЦМ-943 гл. 11 п. 11.2");
    // сноска «вердикт не изменился» здесь не нужна — вердикт сдвинулся
    expect(screen.queryByText(/Вердикт при этом не изменился/)).not.toBeInTheDocument();
  });

  it("охват главы назван с обеих сторон сравнения — было и стало", () => {
    // сравнение двух протоколов показывает охват главы и в «стало», и в «было»:
    // без стороны «было» непонятно, выросла покрытая доля после правки или упала
    const before = otherPlan();
    before.norms.checks = [
      { name: "A", status: "FAILED", norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      { name: "B", status: "FAILED", norm_point: "ЦМ-943 гл. 10 п. 10.4.2" },
      { name: "C", status: "PASSED", norm_point: "ЦМ-943 гл. 5 п. 5.9" },
    ];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "A", status: "PASSED", norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      { name: "B", status: "FAILED", norm_point: "ЦМ-943 гл. 10 п. 10.4.2" },
      { name: "D", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    // глава  10 была закрыта на  0 %, стала на  50 % — рост назван на экране
    expect(screen.getByText(/глава\s+10:\s+проверок\s+2,\s+закрыто\s+1\s+—\s+охват\s+50%\s+\(было\s+0%\)/)).toBeInTheDocument();
    // главы  11 не было в «было» — это сказано прямо, а не молчанием
    expect(screen.getByText(/глава\s+11:\s+проверок\s+1,\s+закрыто\s+1\s+—\s+охват\s+100%\s+\(главы не было в «было»\)/)).toBeInTheDocument();
  });
  it("неприменимые правила названы в охвате и не роняют процент главы", () => {
    // NOT_APPLLICABLE — правило к этому вагону и грузу не относится: в
    // знаменателе процента оно не участвует, иначе глава выглядела бы непокрытой
    const before = otherPlan();
    before.norms.checks = [{ name: "A", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" }];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "A", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "B", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.3" },
      { name: "C", status: "NOT_APPLICABLE", norm_point: "ЦМ-943 гл. 11 п. 11.4" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    // двое закрыты из двух применимых —  100 %, неприменимая названа отдельно
    expect(screen.getByText(/глава 11: проверок\s+3, закрыто\s+2 \(неприменимых\s+1\) — охват\s+100%/)).toBeInTheDocument();
  });

  it("сводка охвата по главам ТУ на экране: проверок, закрыто, процент и счётчик глав", () => {
    // по каждой главе протокола «стало» — число проверок, число закрытых и
    // процент охвата: полнота сверки видна на экране, а не только в пакете
    const before = otherPlan();
    before.norms.checks = [{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" }];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      { name: "CT_LONG", status: "FAILED", norm_point: "ЦМ-943 гл. 10 п. 10.4.2" },
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText("Охват сверки по главам ТУ")).toBeInTheDocument();
    // глава 10: две проверки, закрыта одна — охват  50 %
    expect(screen.getByText(/глава 10: проверок\s+2, закрыто\s+1 — охват\s+50%/)).toBeInTheDocument();
    // глава 11: одна проверка, закрыта — охват  100 %
    expect(screen.getByText(/глава 11: проверок\s+1, закрыто\s+1 — охват\s+100%/)).toBeInTheDocument();
    // итоговый счётчик затронутых глав
    expect(screen.getByText(/Итого затронуто глав ТУ:/)).toBeInTheDocument();
    // итог охвата по всем главам: перечень глав не отвечает, насколько сверка
    // покрыта в целом — итог суммирует главы и считает тот же процент
    expect(screen.getByText(/Итого по всем главам: проверок\s+3, закрыто\s+2 — охват\s+66.7%/)).toBeInTheDocument();
    // итог назван и для «было»: без него непонятно, вырос общий охват или упал.
    // В «было» одна проверка главы  10 и она закрыта — охват был  100 %
    expect(screen.getByText(/Итого по всем главам: проверок\s+3, закрыто\s+2 — охват\s+66.7%\s+\(было\s+100%\)/)).toBeInTheDocument();
  });

  it("исчезнувших глав нет - строка охвата молчит", () => {
  // главы «стало» и «было» совпадают: называть нечего, строка не печатается
  const before = otherPlan();
  before.norms.checks = [
    { name: "A", status: "PASSED", norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
  ];
  queries["compare-plan"] = { data: before };
  const current = makePlan();
  current.norms.checks = [
    { name: "A", status: "PASSED", norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
    { name: "D", status: "PASSED", norm_point: "ЦМ-943 гл.  11 п.  11.2" },
  ];
  render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
  fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
  const glavnet = String.fromCharCode(1043, 1083, 1072, 1074, 32, 1085, 1077, 1090);
  expect(screen.queryByText(new RegExp(glavnet))).not.toBeInTheDocument();
});

it("глава исчезла из протокола целиком - названа в сводке охвата", () => {
  // перечень покрытия строится по протоколу «стало»: глава, ушедшая из него
  // вместе со своими пунктами, в строках не видна вовсе - хотя пункты норм по
  // ней тоже пропали. Новая глава называется («главы не было в „было“»),
  // исчезнувшая должна называться так же
  const before = otherPlan();
  before.norms.checks = [
    { name: "A", status: "PASSED", norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
    { name: "B", status: "PASSED", norm_point: "ЦМ-943 гл.  5 п.  5.9" },
  ];
  queries["compare-plan"] = { data: before };
  const current = makePlan();
  current.norms.checks = [
    { name: "A", status: "PASSED", norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
    { name: "D", status: "PASSED", norm_point: "ЦМ-943 гл.  11 п.  11.2" },
  ];
  render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
  fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
const glavnet = String.fromCharCode(1043, 1083, 1072, 1074, 32, 1085, 1077, 1090);
const ohvatbyl = String.fromCharCode(1086, 1093, 1074, 1072, 1090, 32, 1073, 1099, 1083);
expect(screen.getByText(new RegExp(glavnet))).toBeInTheDocument();
expect(screen.getByText(new RegExp(ohvatbyl + "\\s+\\d+(?:[.,]\\d+)?\\s*%"))).toBeInTheDocument();
});

it("итог охвата по всем главам: «было» без проверок — названо прямо, а не нулями", () => {
    // протокол «было» без поштучных проверок: итог по нулю глав выглядел бы как
    // факт охвата  0 % — вместо этого экран называет причину
    const before = otherPlan();
    before.norms.checks = [];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText(/Итого по всем главам: проверок\s+2, закрыто\s+2 — охват\s+100%/)).toBeInTheDocument();
    expect(screen.getByText(/\(протокол «было» без проверок\)/)).toBeInTheDocument();
  });

  it("сводка полного охвата по главам — на экране, а не только в пакете", () => {
    // машинная сводка affected_by_chapter (глава → все затронутые проверки) уходит
    // в пакет §11, но на экране её не было: аудитор складывал два списка вручную,
    // чтобы понять охват правки по нормам
    const before = otherPlan();
    before.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "gone", status: "PASSED", norm_point: "ЦМ-943 гл. 1 п. 1.1" },
    ];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "fresh", status: "PASSED", norm_point: "ЦМ-943 гл. 2 п. 2.1" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    // полный охват одной строкой: все три главы с числом затронутых проверок и
    // процентом охвата главы (затронуто от всех её проверок)
    expect(
      screen.getByText(
        /по главам ТУ с учётом появившихся и исчезнувших пунктов: глава 1 — 1 из 1 \(100%\); глава 11 — 1 из 1 \(100%\); глава 2 — 1 из 1 \(100%\)/,
      ),
    ).toBeInTheDocument();
    // и общее число затронутых проверок тем же числом
    expect(screen.getByText(/всего затронутых проверок: 3/)).toBeInTheDocument();
  });

  it("данные норм добавили пункт — экран не утверждает «пункты не изменились»", () => {
    // изменившихся строк diff нет, но пункт появился: прежняя формулировка
    // «Пункты проверок не изменились» врала бы при том, что ниже перечислены
    // появившиеся пункты
    const before = otherPlan();
    before.norms.checks = [{ name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" }];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "fresh", status: "PASSED", norm_point: "ЦМ-943 гл. 2 п. 2.1" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.queryByText(/Пункты проверок не изменились/)).toBeNull();
    // вместо неправды — честная формулировка про данные норм
    expect(screen.getByText(/Изменившихся пунктов нет, но в данных норм пункты появились или исчезли/)).toBeInTheDocument();
  });

  it("пункт только в одном протоколе — своя глава в сводке и полный счётчик затронутых", () => {
    // пункт исчез или добавился данными норм: среди изменившихся строк diff его нет,
    // но содержание норм по его главе менялось — сводка по главам обязана это named
    const before = otherPlan();
    before.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "gone", status: "PASSED", norm_point: "ЦМ-943 гл. 1 п. 1.1" },
    ];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "fresh", status: "PASSED", norm_point: "ЦМ-943 гл. 2 п. 2.1" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    // изменившаяся проверка — в обычном выводе по главам
    expect(screen.getByText("глава 11: gate1 — ЦМ-943 гл. 11 п. 11.2")).toBeInTheDocument();
    // исчезнувший и появившийся пункты — своими главами, с пометкой
    expect(screen.getByText(/глава 1: исчез gone — ЦМ-943 гл. 1 п. 1.1/)).toBeInTheDocument();
    expect(screen.getByText(/глава 2: появился fresh — ЦМ-943 гл. 2 п. 2.1/)).toBeInTheDocument();
    // итоговый счётчик затронутых глав учитывает все три главы
    expect(screen.getByText(/Итого затронуто глав ТУ с учётом появившихся и исчезнувших пунктов: 3/)).toBeInTheDocument();
    // процент охвата главы на экране: сколько затронуто от всех проверок главы —
    // три пункта из трёх и три из сорока выглядят в перечне одинаково
    const full = screen.getByText(/по главам ТУ с учётом появившихся и исчезнувших пунктов:/);
    expect(full).toHaveTextContent("глава 1 — 1 из 1 (100%)");
    expect(full).toHaveTextContent("глава 2 — 1 из 1 (100%)");
    expect(full).toHaveTextContent("глава 11 — 1 из 1 (100%)");
  });

  it("частичный охват главы назван процентом, а не только перечнем", () => {
    // в главе 11 четыре проверки, сравнение задело одну: перечень назовёт
    // один пункт, процент — что это четверть главы, а не вся она. Пункт
    // данных норм появился — чтобы на экране встала сводка полного охвата
    const before = otherPlan();
    before.norms.checks = [
      { name: "a", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.1" },
      { name: "b", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "c", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.3" },
      { name: "d", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.4" },
    ];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "a", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.1" },
      { name: "b", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "c", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.3" },
      { name: "d", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.4" },
      { name: "fresh", status: "PASSED", norm_point: "ЦМ-943 гл. 2 п. 2.1" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    const full = screen.getByText(/по главам ТУ с учётом появившихся и исчезнувших пунктов:/);
    expect(full).toHaveTextContent("1 из 4 (25%)");
  });

  it("идентичные протоколы — вывода по главам нет, вердикт не двигался", () => {
    const same = makePlan({ plan_id: "p-7" });
    queries["compare-plan"] = { data: same };
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(
      screen.getByText("Пункты проверок не изменились — вердикт между протоколами не двигался."),
    ).toBeInTheDocument();
    // сводка по главам ТУ на месте, но пустая: изменившихся проверок и глав нет
    expect(screen.getByText(/Изменилось проверок: 0 · затронуто глав ТУ: 0/)).toBeInTheDocument();
  });

  it("протокол без проверок — общий охват сверки в чек-листе не назван", () => {
    // итог охвата по нулю глав выглядел бы фактом: пункт сверки молчит о проценте
    const same = makePlan({ plan_id: "p-7" });
    same.norms.checks = [];
    queries["compare-plan"] = { data: same };
    const current = makePlan();
    current.norms.checks = [];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    const note = screen.getByText(/diff и вывод по главам ТУ построены на экране/);
    expect(note).not.toHaveTextContent("общий охват сверки");
  });

  it("«было» без проверок — общий охват назван только для «стало»", () => {
    // итог по нулю глав выглядел бы фактом: сторона «было» молчит, а «стало»
    // названа — иначе пункт сверки примолкал бы совсем
    const before = otherPlan();
    before.norms.checks = [];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
    ];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    const note = screen.getByText(/diff и вывод по главам ТУ построены на экране/);
    expect(note).toHaveTextContent(/общий охват сверки:\s+100\s*%/);
    expect(note).not.toHaveTextContent(/было\s+\d/);
  });

  it("пункт изменился в данных сервера — своя причина в строке diff", () => {
    const before = makePlan({ plan_id: "p-7" });
    before.norms.checks = [{ name: "GAP", status: "PASSED", norm_point: "гл. 3 п. 3.1" }];
    queries["compare-plan"] = { data: before };
    const current = makePlan();
    current.norms.checks = [{ name: "GAP", status: "PASSED", norm_point: "гл. 3 п. 3.2" }];
    render(<NormsVerification plan={current} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText("пункт норматива изменился в данных сервера")).toBeInTheDocument();
  });

  it("вердикт: чистый план — «принята», чип и заголовок печати, вердикт в JSON", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    // чип на экране и вердикт в заголовке печати — оба на месте
    expect(screen.getAllByText(/вердикт: принята/).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Причины вердикта:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Скачать протокол (JSON)" }));
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    return blob.text().then((text) => {
      expect(JSON.parse(text).verdict).toMatchObject({ verdict: "ACCEPTED", label: "принята", reasons: [] });
      clickSpy.mockRestore();
    });
  });

  it("вердикт: план с нарушениями — «отклонена» с причинами", () => {
    const plan = makePlan({ failure_reason: [{ code: "ЦТ_ПРОДОЛЬНОЕ", objects: [], value: 5 }] });
    render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText("вердикт: отклонена")).toBeInTheDocument();
    expect(screen.getByText(/Причины вердикта: нарушений, блокирующих выдачу: 1/)).toBeInTheDocument();
  });

  it("вердикт: предупреждения — «принята с замечаниями»", () => {
    const plan = makePlan({ warnings: [{ code: "W", objects: [] }] });
    render(<NormsVerification plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText("вердикт: принята с замечаниями")).toBeInTheDocument();
    expect(screen.getByText(/предупреждений: 1/)).toBeInTheDocument();
  });

  it("история пуста — подсказка; после подписи экспертом план попадает в историю", () => {
    const { unmount } = render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Подписанных протоколов пока нет/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("ФИО эксперта"), { target: { value: "Иванов И.И." } });
    expect(screen.getByRole("columnheader", { name: "Вердикт" })).toBeInTheDocument();
    const row = screen.getByText("Иванов И.И.").closest("tr")!;
    expect(row).toHaveTextContent("p-42");
    expect(row).toHaveTextContent("принята");
    unmount();
  });

  it("история из localStorage показывается при открытии; неизвестный код вердикта — как есть", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "Петров П.П.",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
        {
          plan_id: "p-2",
          wagon_id: "13-401",
          verdict: "WEIRD",
          expert: "Сидоров С.С.",
          date: "2026-11-02",
          at: "t2",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText("Петров П.П.")).toBeInTheDocument();
    expect(screen.getByText("принята")).toBeInTheDocument();
    expect(screen.getByText("WEIRD")).toBeInTheDocument();
  });

  it("история показывается с сортировкой: свежие протоколы выше, при равной дате — худший вердикт", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "Петров П.П.",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
        {
          plan_id: "p-2",
          wagon_id: "13-401",
          verdict: "REJECTED",
          expert: "Сидоров С.С.",
          date: "2026-11-05",
          at: "t2",
          checks: {},
        },
        {
          plan_id: "p-3",
          wagon_id: "11-066",
          verdict: "ACCEPTED_WITH_NOTES",
          expert: "Кузнецов К.К.",
          date: "2026-11-05",
          at: "t3",
          checks: {},
        },
        {
          plan_id: "p-4",
          wagon_id: "11-280",
          verdict: "ACCEPTED",
          expert: "Николаев Н.Н.",
          date: "2026-11-05",
          at: "t4",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Сначала последние:/)).toBeInTheDocument();
    // строки истории — те, что несут ФИО эксперта; порядок сверху вниз
    const rows = screen.getAllByRole("row").filter((r) => /Петров|Сидоров|Кузнецов|Николаев/.test(r.textContent ?? ""));
    // план — первая колонка строки истории (единая таблица DataTable)
    expect(rows.map((r) => r.querySelectorAll("td")[0]?.textContent)).toEqual(["p-2", "p-3", "p-4", "p-1"]);
  });

  it("динамика вердиктов по волнам считается по хронологии записи, а не по порядку показа", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "REJECTED",
          expert: "E",
          date: "2026-11-01",
          at: "t1",
          checks: { gate1: "FAILED" },
        },
        {
          plan_id: "p-2",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-12-01",
          at: "t2",
          checks: { gate1: "PASSED" },
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const li = screen.getByText("стало лучше").closest("li")!;
    expect(li).toHaveTextContent("p-1");
    expect(li).toHaveTextContent("p-2");
  });

  it("динамика вердиктов по волнам: направление и изменившиеся пункты", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "REJECTED",
          expert: "E",
          date: "2026-11-01",
          at: "t1",
          checks: { gate1: "FAILED" },
        },
        {
          plan_id: "p-2",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-02",
          at: "t2",
          checks: { gate1: "PASSED" },
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText("Динамика вердиктов по волнам")).toBeInTheDocument();
    const li = screen.getByText("стало лучше").closest("li")!;
    expect(li).toHaveTextContent("изменилось пунктов: 1");
    expect(li).toHaveTextContent("gate1: FAILED → PASSED");
  });

  it("динамика: сколько пунктов изменилось и по каким главам", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "REJECTED",
          expert: "E",
          date: "2026-11-01",
          at: "t1",
          checks: { gate1: "FAILED", GAP: "PASSED" },
          points: { gate1: "ЦМ-943 гл. 1 п. 5", GAP: "гл. 11" },
        },
        {
          plan_id: "p-2",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-02",
          at: "t2",
          checks: { gate1: "PASSED", GAP: "NOT_CHECKED" },
          points: { gate1: "ЦМ-943 гл. 1 п. 5", GAP: "гл. 11" },
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const li = screen.getByText("стало лучше").closest("li")!;
    expect(li).toHaveTextContent("изменилось пунктов: 2");
    expect(li).toHaveTextContent("по главам: глава 1 — 1; глава 11 — 1");
    expect(li).toHaveTextContent("gate1: FAILED → PASSED");
  });

  it("неизвестный вердикт у первой волны — в динамике показан как есть", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        { plan_id: "p-1", wagon_id: "11-217", verdict: "OLD", expert: "E", date: "2026-11-01", at: "t1", checks: {} },
        {
          plan_id: "p-2",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-02",
          at: "t2",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const li = screen.getByText("стало лучше").closest("li")!;
    expect(li).toHaveTextContent("p-1 (OLD) → p-2 (принята)");
  });

  it("одна запись в истории — динамика не показывается, есть подсказка", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.queryByText("Динамика вердиктов по волнам")).not.toBeInTheDocument();
    expect(screen.getByText(/минимум второй подписанный протокол/)).toBeInTheDocument();
  });

  it("экспорт истории одним JSON-файлом; при пустой истории кнопка заблокирована", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
        {
          plan_id: "p-2",
          wagon_id: "11-217",
          verdict: "REJECTED",
          expert: "E",
          date: "2026-11-02",
          at: "t2",
          checks: {},
        },
      ]),
    );
    const { unmount } = render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const btn = screen.getByRole("button", { name: "Скачать историю протоколов (JSON)" });
    expect(btn).not.toBeDisabled();
    fireEvent.click(btn);
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    return blob.text().then((text) => {
      const data = JSON.parse(text);
      expect(data.protocol).toBe("signed-history");
      expect(data.count).toBe(2);
      expect(data.entries.map((e: { plan_id: string }) => e.plan_id)).toEqual(["p-1", "p-2"]);
      // машиночитаемая сводка для владельца
      expect(data.summary).toMatchObject({
        total: 2,
        by_verdict: { ACCEPTED: 1, REJECTED: 1 },
        first_verdict: "ACCEPTED",
        last_verdict: "REJECTED",
        direction: "worse",
        changed_points: 0,
      });
      clickSpy.mockRestore();
      unmount();
      // пустая история — кнопка заблокирована
      localStorage.clear();
      render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
      expect(screen.getByRole("button", { name: "Скачать историю протоколов (JSON)" })).toBeDisabled();
    });
  });

  it("фильтр истории по диапазону дат: показаны только протоколы периода, есть счётчик и сброс", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "Петров П.П.",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
        {
          plan_id: "p-2",
          wagon_id: "13-401",
          verdict: "REJECTED",
          expert: "Сидоров С.С.",
          date: "2026-11-10",
          at: "t2",
          checks: {},
        },
        {
          plan_id: "p-3",
          wagon_id: "11-066",
          verdict: "ACCEPTED_WITH_NOTES",
          expert: "Кузнецов К.К.",
          date: "2026-11-20",
          at: "t3",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/Показано 3 из 3 протоколов\./)).toBeInTheDocument();
    // период 10–20 ноября: п-1 отсечён, равные границам даты остались
    fireEvent.change(screen.getByLabelText("Дата истории с"), { target: { value: "2026-11-10" } });
    fireEvent.change(screen.getByLabelText("Дата истории по"), { target: { value: "2026-11-20" } });
    expect(screen.queryByText("Петров П.П.")).not.toBeInTheDocument();
    expect(screen.getByText("Сидоров С.С.")).toBeInTheDocument();
    expect(screen.getByText("Кузнецов К.К.")).toBeInTheDocument();
    expect(screen.getByText(/Показано 2 из 3 протоколов за выбранный период\./)).toBeInTheDocument();
    // сброс периода возвращает всю историю
    fireEvent.click(screen.getByRole("button", { name: "Сбросить период" }));
    expect(screen.getByText("Петров П.П.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сбросить период" })).not.toBeInTheDocument();
  });

  it("фильтр истории только по нижней границе — поздние протоколы остаются", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "Петров П.П.",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
        {
          plan_id: "p-2",
          wagon_id: "13-401",
          verdict: "REJECTED",
          expert: "Сидоров С.С.",
          date: "2026-12-01",
          at: "t2",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("Дата истории с"), { target: { value: "2026-12-01" } });
    expect(screen.queryByText("Петров П.П.")).not.toBeInTheDocument();
    expect(screen.getByText(/Показано 1 из 2 протоколов за выбранный период\./)).toBeInTheDocument();
  });

  it("период без протоколов — таблицы нет, есть подсказка", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "Петров П.П.",
          date: "2026-11-01",
          at: "t1",
          checks: {},
        },
      ]),
    );
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("Дата истории с"), { target: { value: "2027-01-01" } });
    expect(screen.queryByText("Петров П.П.")).not.toBeInTheDocument();
    expect(screen.getByText(/За выбранный период протоколов нет/)).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Вердикт" })).not.toBeInTheDocument();
  });

  it("проверки только в одном плане — списки «только в было/стало»", () => {
    const before = makePlan({ plan_id: "p-7" });
    before.norms.checks = [
      { name: "gate1", status: "PASSED" },
      { name: "OLD_ONLY", status: "PASSED" },
    ];
    queries["compare-plan"] = { data: before };
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getByText(/Только в «было»: OLD_ONLY/)).toBeInTheDocument();
    expect(screen.getByText(/Только в «стало»:/)).toBeInTheDocument();
  });
});

describe("Пакет экспертизы §11", () => {
  const coveredWagon = {
    wagon_id: "11-217",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
  };

  it("чек-лист: DXF и аудит готовы (revisions/audit заданы), протокол и сверка — ожидают", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText("Чек-лист экспертизы §11")).toBeInTheDocument();
    expect(screen.getAllByText("готово")).toHaveLength(2);
    expect(screen.getAllByText("ожидает")).toHaveLength(2);
    expect(screen.getByText(/Проверка DXF в САПР/)).toBeInTheDocument();
    expect(screen.getByText(/Независимый аудит/)).toBeInTheDocument();
  });

  it("после подписи и выбора второго плана все четыре пункта готовы", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("ФИО эксперта"), { target: { value: "Иванов И.И." } });
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    expect(screen.getAllByText("готово")).toHaveLength(4);
    expect(screen.queryByText("ожидает")).not.toBeInTheDocument();
  });

  it("кнопка пакета скачивает JSON: протокол, dxf-метаданные, срез статуса, чек-лист", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    setQuery("wagon", coveredWagon);
    setQuery("catalog-state", {
      total: 694,
      by_type: {},
      second_source_covered: 693,
      second_source_total: 694,
      years_known: 622,
      production_status: {},
      gaps_total: 648,
    });
    setQuery("passport-gaps", {
      total: 2,
      by_field: { volume_m3: 2 },
      gaps: [
        { model: "13-9004", fields: ["volume_m3"], requirement: "паспорт", searched: "источники", task: "v150" },
        { model: "11-280", fields: ["volume_m3"], requirement: "паспорт", searched: "источники", task: "v150" },
      ],
      filtered: false,
    });
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Скачать пакет экспертизы (JSON)" }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe("пакет-экспертизы-p-42.json");
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    expect(blob.type).toBe("application/json");
    return blob.text().then((text) => {
      const packet = JSON.parse(text);
      expect(packet.packet).toBe("expertise-packet");
      expect(packet.version).toBe(1);
      expect(packet.plan_id).toBe("p-42");
      expect(packet.protocol.protocol).toBe("norms-verification");
      expect(packet.dxf.insunits).toBe("MM");
      expect(packet.dxf.wagon_inner_mm).toEqual({ length: 13844, width: 2764, height: 2737 });
      expect(packet.dxf.door).toEqual({ width: 3794, height: 2343, position: "center_side" });
      expect(packet.dxf.place_numbers).toEqual([1]);
      expect(packet.dxf.manifest_url).toBe("/v1/plans/p-42/manifest");
      expect(packet.project_status.catalog_models_total).toBe(694);
      expect(packet.project_status.passport_gaps_total).toBe(2);
      expect(packet.project_status.last_audit.plan_id).toBe("p-42");
      // машинная сводка меток: всего, по полям, по источникам, по моделям
      expect(packet.passport_gaps.total).toBe(2);
      expect(packet.passport_gaps.by_field).toEqual({ volume_m3: 2 });
      expect(packet.passport_gaps.by_source).toEqual({});
      expect(packet.passport_gaps.models).toEqual([
        { model: "11-280", fields: ["volume_m3"], sources: [], checked_at: null },
        { model: "13-9004", fields: ["volume_m3"], sources: [], checked_at: null },
      ]);
      expect(packet.checklist).toHaveLength(4);
      // цитата с редакцией в каждом пункте чек-листа пакета
      expect(packet.checklist[0].citation).toContain("гл. 11");
      expect(packet.checklist[0].citation).toContain("изм. 23.10.2017");
      expect(packet.history_summary).toHaveProperty("total");
      clickSpy.mockRestore();
    });
  });

  it("пакет со сравнением несёт планы сравнения и причины расхождения", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    // второй план рассчитан другим сидом — причина расхождения называется в пакете
    const other = otherPlan();
    other.versions = { seed: 7 };
    queries["compare-plan"] = { data: other };
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.change(screen.getByLabelText("План для сравнения протоколов"), { target: { value: "server:p-7" } });
    fireEvent.click(screen.getByRole("button", { name: "Скачать пакет экспертизы (JSON)" }));
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    return blob.text().then((text) => {
      const packet = JSON.parse(text);
      // планы сравнения названы id — аудитор связывает вывод с аудит-трейлом
      expect(packet.verdict_chapters.before_plan).toBe("p-7");
      expect(packet.verdict_chapters.after_plan).toBe("p-42");
      // причины расхождения по метаданным планов, а не только главы
      expect(packet.compare_reasons).toEqual([
        expect.objectContaining({ field: "seed", label: "другой сид расчёта" }),
        expect.objectContaining({ field: "checks_count", label: "изменилось число проверок" }),
      ]);
      clickSpy.mockRestore();
    });
  });

  it("чек-лист на экране: в каждом пункте цитата на первоисточник с редакцией", () => {
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const citations = screen.getAllByText(/^Первоисточник:/);
    expect(citations).toHaveLength(4);
    // редакция из /v1/norms/revisions (задан в beforeEach) попала в цитаты
    expect(citations[0].textContent).toContain("гл. 11");
    expect(citations[0].textContent).toContain("изм. 23.10.2017");
    expect(citations[2].textContent).toContain("гл. 1");
  });

  it("без редакции из API цитата в чек-листе всё равно есть — документ + пункт", () => {
    delete queries["revisions"];
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    const citations = screen.getAllByText(/^Первоисточник:/);
    expect(citations).toHaveLength(4);
    expect(citations[0].textContent).toContain("гл. 11");
    expect(citations[0].textContent).not.toContain("изм.");
  });

  it("пакет без данных вагона и статуса: null-поля, чек-лист аудита «ожидает»", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    delete queries["revisions"];
    delete queries["audit"];
    render(<NormsVerification plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getAllByText("ожидает")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Скачать пакет экспертизы (JSON)" }));
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    return blob.text().then((text) => {
      const packet = JSON.parse(text);
      expect(packet.project_status).toBeNull();
      expect(packet.passport_gaps).toBeNull();
      expect(packet.dxf.wagon_inner_mm).toBeNull();
      expect(packet.dxf.door).toBeNull();
      expect(packet.checklist.map((c: { status: string }) => c.status)).toEqual([
        "pending",
        "pending",
        "ready",
        "pending",
      ]);
      clickSpy.mockRestore();
    });
  });
});
