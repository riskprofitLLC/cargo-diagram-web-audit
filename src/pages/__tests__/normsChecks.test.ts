// Хелперы экрана сверки: checkView (карточка проверки: факт/порог/результат отдельно)
// и buildProtocol (машиночитаемый протокол экспертизы §11 из данных плана).
import { describe, it, expect } from "vitest";
import {
  buildProtocol,
  checkView,
  citationText,
  diffProtocols,
  explainProtocols,
  chapterOf,
  checksSnapshot,
  exportHistory,
  filterHistoryByDateRange,
  historyFileName,
  pointsSnapshot,
  summarizeHistory,
  loadSignature,
  loadSignedHistory,
  protocolFileName,
  recordSignedProtocol,
  rowReason,
  sortSignedHistory,
  saveSignature,
  todayStr,
  trendOf,
  chapterCoverageOf,
  coverageTotalOf,
  affectedCheckKeys,
  affectedCheckLabels,
  affectedCheckGroups,
  affectedChecksPhrase,
  affectedChecksShiftsPhrase,
  checkShiftOf,
  isViolationStatus,
  verdictChaptersOf,
  verdictOf,
  VERDICT_LABEL,
  type ProtocolReport,
  type SignedProtocolEntry,
} from "../normsChecks";
import type { Plan } from "../../api/types";

  it("имена проверок оркестратора подписаны словом, а не общей фразой", () => {
    // engine/orchestrator отдаёт эти имена в norms.checks при NO_PLAN и отказе
    // матрицы «груз → вагон»: без подписи эксперт видел «проверка правил
    // перевозки» вместо причины
    const noPlan = checkView({ name: "no_plan", solver_status: "TIMEOUT" }, 0);
    expect(noPlan.title).toMatch(/план не построен/i);
    const matrix = checkView({ name: "cargo_not_allowed_in_wagon" }, 0);
    expect(matrix.title).toMatch(/не допускается/i);
  });

describe("checkView", () => {
  it("имя проверки словами, статус словами, факт в мм, пункт и редакция", () => {
    const v = checkView(
      {
        name: "ct_height_above_rail",
        status: "ПРОВЕРЕНО",
        value_mm: 2100.5,
        norm_point: "ЦМ-943 гл. 10 п. 10.4.1",
        edition: "ЦМ-943 изм. 23.10.2017",
      },
      0,
    );
    expect(v.key).toBe("ct_height_above_rail");
    expect(v.title).not.toBe("ct_height_above_rail");
    expect(v.titleHint).toBe("ct_height_above_rail");
    expect(v.status).toBe("проверена");
    expect(v.statusHint).toContain("ПРОВЕРЕНО");
    expect(v.fact).toBe("2100.5 мм");
    expect(v.limit).toBeUndefined();
    expect(v.normPoint).toContain("глава 10");
    expect(v.edition).toBe("ЦМ-943 изм. 23.10.2017");
    expect(v.note).toBeUndefined();
    expect(v.inputs).toBeUndefined();
  });

  it("трассировка: порог — result_mm, входные данные отдельно, статуса нет", () => {
    const v = checkView(
      {
        formula: "l_c = интерполяция табл. 10",
        inputs: { масса_груза_т: 43.4 },
        result_mm: 1790,
        norm_point: "табл. 10",
      },
      3,
    );
    expect(v.key).toBe("l_c = интерполяция табл. 10");
    expect(v.title).toBe("l_c = интерполяция табл. 10");
    expect(v.status).toBeUndefined();
    expect(v.statusHint).toBeUndefined();
    expect(v.fact).toBeUndefined();
    expect(v.limit).toBe("1790 мм");
    expect(v.inputs).toBe("масса_груза_т: 43.4");
  });

  it("ни имени, ни формулы — общий заголовок и ключ по индексу", () => {
    const v = checkView({}, 7);
    expect(v.title).toBe("проверка правил перевозки");
    expect(v.key).toBe("check-7");
  });

  it("result_mm парой {l_mm, b_mm} — порог перечисляем по ключам", () => {
    const v = checkView({ formula: "f", result_mm: { l_mm: 100, b_mm: 50 } }, 0);
    expect(v.limit).toBe("l_mm: 100, b_mm: 50");
  });

  it("result_mm пустым объектом — порога нет", () => {
    const v = checkView({ formula: "f", result_mm: {} }, 0);
    expect(v.limit).toBeUndefined();
  });

  it("value_mm не числом — факт берём из value нарушения строкой", () => {
    const v = checkView({ name: "x", value_mm: "много", value: 42 }, 0);
    expect(v.fact).toBe("42");
  });

  it("value_mm конечное число — факт, result_mm — порог (оба на месте)", () => {
    const v = checkView({ value_mm: 5, result_mm: 9 }, 0);
    expect(v.fact).toBe("5 мм");
    expect(v.limit).toBe("9 мм");
  });

  it("value_mm NaN не считается числом", () => {
    const v = checkView({ value_mm: NaN, value: "да" }, 0);
    expect(v.fact).toBe("да");
  });

  it("inputs не объектом или пустым — не выводим", () => {
    expect(checkView({ inputs: "строка" }, 0).inputs).toBeUndefined();
    expect(checkView({ inputs: [1, 2] }, 0).inputs).toBeUndefined();
    expect(checkView({ inputs: {} }, 0).inputs).toBeUndefined();
  });

  it("примечание: reason и not_applicable склеиваются, нестроковые игнорируются", () => {
    expect(checkView({ reason: "вне области", not_applicable: "ADR-018" }, 0).note).toBe("вне области; ADR-018");
    expect(checkView({ reason: 5, not_applicable: "причина" }, 0).note).toBe("причина");
    expect(checkView({ reason: "", not_applicable: "" }, 0).note).toBeUndefined();
  });

  it("пустые norm_point/edition не выводятся", () => {
    const v = checkView({ norm_point: "   ", edition: "" }, 0);
    expect(v.normPoint).toBeUndefined();
    expect(v.edition).toBeUndefined();
  });

  it("edition не строкой игнорируется", () => {
    expect(checkView({ edition: 2017 }, 0).edition).toBeUndefined();
  });

  it("статус пустой строкой — статуса нет", () => {
    const v = checkView({ name: "gate1", status: "" }, 0);
    expect(v.status).toBeUndefined();
  });

  it("неизвестный русский статус проходит через normRefText", () => {
    const v = checkView({ status: "НЕ ПРИМЕНИМО (ЦМ-943 гл. 11)" }, 0);
    expect(v.status).toBe("не применялась");
  });

  it("fallbackEdition подставляется, когда у проверки своей редакции нет", () => {
    const own = checkView({ edition: "своя ред." }, 0, "общая ред.");
    expect(own.edition).toBe("своя ред.");
    const fb = checkView({ name: "gate1" }, 0, "общая ред.");
    expect(fb.edition).toBe("общая ред.");
    const none = checkView({ name: "gate1" }, 0);
    expect(none.edition).toBeUndefined();
  });
});

describe("citationText", () => {
  it("цитата = документ + редакция + пункт", () => {
    expect(citationText("глава 10 пункт 10.4.1", "изм. 23.10.2017")).toBe(
      "ТУ ЦМ-943 — правила размещения и крепления грузов, изм. 23.10.2017 — глава 10 пункт 10.4.1",
    );
  });

  it("пункт чужого документа не получает префикс ТУ ЦМ-943", () => {
    // нормы наливных грузов живут в «Правилах перевозки жидких грузов наливом» —
    // префикс ТУ ЦМ-943 делал их частью документа, частью которого они не are.
    // Панель сама называет такое основание «(не ЦМ-943)»
    expect(citationText("Правила перевозки жидких грузов наливом (БЧ), п. 3.2.11–3.2.13", "изм. 23.10.2017")).toBe(
      "Правила перевозки жидких грузов наливом (БЧ), п. 3.2.11–3.2.13",
    );
    // ГОСТ и СМГС — тоже свои документы
    expect(citationText("ГОСТ 22235-2023", undefined)).toBe("ГОСТ 22235-2023");
    expect(citationText("приложение 3 к СМГС, пункт 9.6", undefined)).toContain("СМГС");
    expect(citationText("приложение 3 к СМГС, пункт 9.6", undefined)).not.toContain("ТУ ЦМ-943");
    // а пункт самого ЦМ-943 префикс сохраняет
    expect(citationText("ЦМ-943 гл. 10 п. 10.4.1", "изм. 23.10.2017")).toContain("ТУ ЦМ-943");
  });

  it("без редакции — документ + пункт; без пункта — цитаты нет", () => {
    expect(citationText("глава 10", undefined)).toContain("глава 10");
    expect(citationText(undefined, "изм.")).toBeUndefined();
  });
});

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p-42",
    wagon_id: "11-217",
    placed: [],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: {
      norms_status: "VIOLATION",
      compliance_status: "NON_TYPICAL",
      checks: [
        { name: "gate1", status: "FAILED", applicable_rules: ["CT_LONG"] },
        {
          name: "ct_height_above_rail",
          status: "ПРОВЕРЕНО",
          value_mm: 2100,
          norm_point: "ЦМ-943 гл. 10 п. 10.4.1",
          edition: "ЦМ-943 изм. 23.10.2017",
        },
        { formula: "l_c = интерполяция табл. 10", inputs: { масса_груза_т: 43.4 }, result_mm: 1790 },
        { name: "GAP", status: "NOT_CHECKED", reason: "вне области применимости" },
        { name: "weird", norm_point: "", status: "" },
        {},
      ],
    },
    result_status: "FAILED",
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "FAILED",
    gate2_status: "PASSED",
    failure_reason: [
      { code: "ЦТ_ПРОДОЛЬНОЕ", objects: [], value: 2100 },
      { code: "ПЕРЕГРУЗ_МАССА", objects: ["box-1"] },
      // v298: причина отказа словами — код говорит ЧТО, reason — ПОЧЕМУ
      { code: "МЕСТО_ЗАБЛОКИРОВАНО", objects: [], reason: "высота дверного проёма модели не размечена" },
    ],
    warnings: [
      { code: "СРОК_СЛУЖБЫ", objects: ["11-217"], value: 3 },
      { code: "ПРОЧЕЕ", objects: [] },
    ],
    versions: {},
    ...overrides,
  };
}

/** Чистый план для вердикта/истории: все гейты пройдены, нарушений и предупреждений нет. */
function cleanPlan(): Plan {
  const p = makePlan({ result_status: "SUCCESS", gate1_status: "PASSED", failure_reason: [], warnings: [] });
  p.norms.norms_status = "PASSED";
  return p;
}

describe("buildProtocol", () => {
  it("собирает протокол: шапка плана, гейты, нормализованные проверки, нарушения, предупреждения", () => {
    const p = buildProtocol(
      makePlan({
        unplaced: [
          { type_id: "box-600x400x400", quantity: 5, reason: "не вместилось" },
          { type_id: "box-1200x800x600", quantity: 2 },
        ],
        coupling_wagons: 2,
      }),
    );
    expect(p.protocol).toBe("norms-verification");
    expect(p.version).toBe(1);
    expect(p.plan_id).toBe("p-42");
    expect(p.wagon_id).toBe("11-217");
    expect(p.gate1_status).toBe("FAILED");
    expect(p.norms_status).toBe("VIOLATION");
    expect(p.checks).toHaveLength(6);
    // сырой код + человекочитаемый текст рядом
    const ct = p.checks[1];
    expect(ct.check).toBe("ct_height_above_rail");
    expect(ct.norm_point).toBe("ЦМ-943 гл. 10 п. 10.4.1");
    expect(ct.norm_point_text).toContain("глава 10");
    expect(ct.fact).toBe("2100 мм");
    expect(ct.edition).toBe("ЦМ-943 изм. 23.10.2017");
    expect(ct.status).toBe("ПРОВЕРЕНО");
    expect(ct.status_text).toBe("проверена");
    // трассировка: порог и входные
    expect(p.checks[2].limit).toBe("1790 мм");
    expect(p.checks[2].inputs).toBe("масса_груза_т: 43.4");
    expect(p.checks[2].status).toBeUndefined();
    // пустые поля не попадают в JSON
    expect(p.checks[4].norm_point).toBeUndefined();
    expect(p.checks[4].status).toBeUndefined();
    // ни имени, ни формулы — ключ по индексу
    expect(p.checks[5].check).toBe("check-5");
    // нарушения: value только когда передан
    expect(p.violations).toEqual([
      { code: "ЦТ_ПРОДОЛЬНОЕ", objects: [], value: 2100 },
      { code: "ПЕРЕГРУЗ_МАССА", objects: ["box-1"] },
      {
        code: "МЕСТО_ЗАБЛОКИРОВАНО",
        objects: [],
        reason: "высота дверного проёма модели не размечена",
      },
    ]);
    expect(p.warnings).toEqual([
      { code: "СРОК_СЛУЖБЫ", objects: ["11-217"], value: 3 },
      { code: "ПРОЧЕЕ", objects: [] },
    ]);
    // неполное размещение named с причиной сервера; у мультивагона причины нет —
    // поле просто отсутствует, а не пустой строкой
    expect(p.unplaced).toEqual([
      { type_id: "box-600x400x400", quantity: 5, reason: "не вместилось" },
      { type_id: "box-1200x800x600", quantity: 2 },
    ]);
    // сцеп назван числом вагонов — контекст сверки длинномера
    expect(p.coupling_wagons).toBe(2);
  });

  it("одиночный вагон и полное размещение — unplaced пуст, coupling_wagons отсутствует", () => {
    const p = buildProtocol(makePlan({ unplaced: [], coupling_wagons: undefined }));
    expect(p.unplaced).toEqual([]);
    expect(p.coupling_wagons).toBeUndefined();
  });

  it("план без списка невошедших мест — unplaced пуст, протокол не падает", () => {
    // старые планы и ответы без поля: молчаливый undefined дал бы исключение
    const plan = makePlan();
    delete (plan as { unplaced?: unknown }).unplaced;
    const p = buildProtocol(plan);
    expect(p.unplaced).toEqual([]);
  });

  it("сцеп из одного вагона полем не назван — это одиночный вагон", () => {
    const p = buildProtocol(makePlan({ coupling_wagons: 1 }));
    expect(p.coupling_wagons).toBeUndefined();
  });

  it("checks не массивом — пустой список проверок, остальное на месте", () => {
    const plan = makePlan();
    (plan.norms as { checks: unknown }).checks = "мусор";
    const p = buildProtocol(plan);
    expect(p.checks).toEqual([]);
    expect(p.plan_id).toBe("p-42");
  });

  it("warnings отсутствуют в контракте — пустой список", () => {
    const plan = makePlan();
    delete plan.warnings;
    expect(buildProtocol(plan).warnings).toEqual([]);
  });

  it("имя файла протокола содержит номер плана", () => {
    expect(protocolFileName("p-42")).toBe("протокол-сверки-p-42.json");
  });

  it("fallbackEdition попадает в edition и citation каждой строки протокола", () => {
    const p = buildProtocol(makePlan(), "изм. 23.10.2017");
    // у ct_height своя редакция — она и в цитате
    expect(p.checks[1].edition).toBe("ЦМ-943 изм. 23.10.2017");
    expect(p.checks[1].citation).toContain("ЦМ-943 изм. 23.10.2017");
    // у gate1 своей редакции нет — фолбэк в edition; без пункта цитаты нет
    expect(p.checks[0].edition).toBe("изм. 23.10.2017");
    expect(p.checks[0].citation).toBeUndefined();
    // проверка с пунктом, но без своей редакции — цитата с фолбэком
    const withPoint = buildProtocol(
      {
        ...makePlan(),
        norms: { ...makePlan().norms, checks: [{ name: "GAP", status: "PASSED", norm_point: "гл. 3 п. 3.1" }] },
      },
      "изм. 23.10.2017",
    );
    expect(withPoint.checks[0].edition).toBe("изм. 23.10.2017");
    expect(withPoint.checks[0].citation).toContain("изм. 23.10.2017");
    expect(withPoint.checks[0].citation).toContain("глава 3");
  });

  it("без fallbackEdition цитата строится только из пункта", () => {
    const p = buildProtocol(makePlan());
    expect(p.checks[1].citation).toContain("глава 10");
    expect(p.checks[1].citation).not.toContain("изм. 23.10.2017 — глава");
  });

  it("versions попадают в протокол; отсутствуют — пустой объект", () => {
    const plan = { ...makePlan(), versions: { seed: 7, input_hash: "abc123" } };
    expect(buildProtocol(plan).versions).toEqual({ seed: 7, input_hash: "abc123" });
    const noVersions = { ...makePlan(), versions: undefined as unknown as Record<string, unknown> };
    expect(buildProtocol(noVersions).versions).toEqual({});
  });

  it("подпись эксперта попадает в протокол, ФИО обрезается; пустая подпись — нет", () => {
    const p = buildProtocol(makePlan(), undefined, { expert: "  Иванов И.И. ", date: "2026-11-30" });
    expect(p.signature).toEqual({ expert: "Иванов И.И.", date: "2026-11-30" });
    const empty = buildProtocol(makePlan(), undefined, { expert: "   ", date: "" });
    expect(empty.signature).toBeUndefined();
    const noSign = buildProtocol(makePlan());
    expect(noSign.signature).toBeUndefined();
  });
});

describe("explainProtocols", () => {
  function proto(
    planId: string,
    versions: Record<string, unknown>,
    wagon = "11-217",
    checks = 1,
  ): ReturnType<typeof buildProtocol> {
    const plan = { ...makePlan(), plan_id: planId, wagon_id: wagon, versions };
    plan.norms.checks = Array.from({ length: checks }, () => ({ name: "gate1", status: "PASSED" }));
    return buildProtocol(plan);
  }

  it("все отличия метаданных находят причины с было/стало", () => {
    const before = proto("p1", { seed: 1, input_hash: "aaa", norms: "v1", solver: "L1" }, "11-217", 2);
    const after = proto("p2", { seed: 2, input_hash: "bbb", norms: "v2", solver: "L2" }, "13-401", 3);
    const reasons = explainProtocols(before, after);
    expect(reasons.map((r) => r.field)).toEqual(["wagon_id", "seed", "input_hash", "norms", "solver", "checks_count"]);
    expect(reasons[0]).toMatchObject({ before: "11-217", after: "13-401" });
    expect(reasons[1]).toMatchObject({ before: "1", after: "2" });
  });

  it("метаданные совпадают — причин нет", () => {
    const a = proto("p1", { seed: 1 }, "11-217", 1);
    const b = proto("p2", { seed: 1 }, "11-217", 1);
    expect(explainProtocols(a, b)).toEqual([]);
  });

  it("поле есть только в одном плане — «было»/«стало» прочерк", () => {
    const a = proto("p1", {}, "11-217", 1);
    const b = proto("p2", { seed: 5 }, "11-217", 1);
    const reasons = explainProtocols(a, b);
    expect(reasons).toEqual([{ field: "seed", label: "другой сид расчёта", before: undefined, after: "5" }]);
    // и наоборот: поле только в «было»
    const back = explainProtocols(b, a);
    expect(back).toEqual([{ field: "seed", label: "другой сид расчёта", before: "5", after: undefined }]);
  });
});

describe("rowReason", () => {
  const reasons = explainProtocols(
    buildProtocol({ ...makePlan(), plan_id: "p1", versions: { seed: 1 } }),
    buildProtocol({ ...makePlan(), plan_id: "p2", versions: { seed: 2 } }),
  );

  it("пункт изменился в данных сервера — своя причина", () => {
    const row = {
      check: "A",
      title: "A",
      changes: [{ field: "norm_point" as const, before: "гл. 1", after: "гл. 2" }],
    };
    expect(rowReason(row, reasons)).toBe("пункт норматива изменился в данных сервера");
  });

  it("иначе — причины планов списком", () => {
    const row = { check: "A", title: "A", changes: [{ field: "status" as const, before: "a", after: "b" }] };
    expect(rowReason(row, reasons)).toBe("другой сид расчёта");
  });

  it("причин нет — пересчёт без смены входных параметров", () => {
    const row = { check: "A", title: "A", changes: [{ field: "fact" as const, before: "1", after: "2" }] };
    expect(rowReason(row, [])).toBe("пересчёт плана без смены входных параметров");
  });
});

describe("подпись в localStorage", () => {
  beforeEach(() => localStorage.clear());

  it("save/load: валидная подпись читается обратно", () => {
    expect(loadSignature()).toBeNull();
    saveSignature({ expert: "Иванов И.И.", date: "2026-11-30" });
    expect(loadSignature()).toEqual({ expert: "Иванов И.И.", date: "2026-11-30" });
  });

  it("битый JSON и чужая структура — null", () => {
    localStorage.setItem("norms-expert-signature", "{мусор");
    expect(loadSignature()).toBeNull();
    localStorage.setItem("norms-expert-signature", JSON.stringify({ expert: 5 }));
    expect(loadSignature()).toBeNull();
  });

  it("недоступный localStorage не роняет сохранение", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => saveSignature({ expert: "x", date: "2026-11-30" })).not.toThrow();
    spy.mockRestore();
  });

  it("todayStr — дата сегодня формата ГГГГ-ММ-ДД", () => {
    expect(todayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("verdictOf", () => {
  // чистый план: все гейты пройдены, нарушений нет
  const clean = () => {
    const p = makePlan({ result_status: "SUCCESS", gate1_status: "PASSED", failure_reason: [], warnings: [] });
    p.norms.norms_status = "PASSED";
    return p;
  };

  it("отказ с размещёнными местами не называется «план не построен»", () => {
    // приёмка зоны «думпкар»: думпкар с нарушенными нормами массы отдаёт FAILED,
    // но место в кузове размещено — план есть. Причина «план не построен» уводила
    // эксперта искать отсутствующую раскладку вместо нарушений нормы
    const dumpcar = {
      ...clean(),
      result_status: "FAILED" as const,
      placed: [{ type_id: "dump-ore", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
      failure_reason: [{ code: "МАССА_МЕСТА_ПРЕВЫШЕНА", objects: ["dump-ore"] }],
    };
    const v = verdictOf(dumpcar);
    expect(v.verdict).toBe("REJECTED");
    expect(v.reasons.join(" ")).not.toMatch(/план не построен/);
    expect(v.reasons.join(" ")).toMatch(/отказ/i);
    // план без единого размещённого места — отказ по существу, причина прежняя
    expect(verdictOf({ ...clean(), result_status: "NO_PLAN" as const }).reasons.join(" ")).toMatch(
      /план не построен/,
    );
  });

  it("чистый план — принята, причин нет", () => {
    const v = verdictOf(clean());
    expect(v.verdict).toBe("ACCEPTED");
    expect(v.label).toBe(VERDICT_LABEL.ACCEPTED);
    expect(v.reasons).toEqual([]);
  });

  it("отклонена: нарушения, провал гейта, VIOLATION норм, план не построен", () => {
    expect(verdictOf(clean() as Plan & { failure_reason: { code: string; objects: string[] }[] }).verdict).toBe(
      "ACCEPTED",
    );
    const withViol = { ...clean(), failure_reason: [{ code: "X", objects: [] }] };
    expect(verdictOf(withViol).verdict).toBe("REJECTED");
    expect(verdictOf({ ...clean(), gate1_status: "FAILED" as const }).verdict).toBe("REJECTED");
    expect(verdictOf({ ...clean(), gate2_status: "FAILED" as const }).verdict).toBe("REJECTED");
    const vn = clean();
    vn.norms.norms_status = "VIOLATION";
    expect(verdictOf(vn).verdict).toBe("REJECTED");
    expect(verdictOf({ ...clean(), result_status: "FAILED" as const }).verdict).toBe("REJECTED");
    expect(verdictOf({ ...clean(), result_status: "NO_PLAN" as const }).verdict).toBe("REJECTED");
    // причины перечислены
    const v = verdictOf({
      ...clean(),
      gate1_status: "FAILED" as const,
      failure_reason: [
        { code: "X", objects: [] },
        { code: "Y", objects: [] },
      ],
    });
    expect(v.reasons).toEqual(["гейт 1 (размещение) не пройден", "нарушений, блокирующих выдачу: 2"]);
  });

  it("с замечаниями: предупреждения, неполный нормативный гейт, ТРЕБУЕТСЯ в статусе проверки", () => {
    const w = { ...clean(), warnings: [{ code: "W", objects: [] }] };
    expect(verdictOf(w).verdict).toBe("ACCEPTED_WITH_NOTES");
    expect(verdictOf(w).reasons).toEqual(["предупреждений: 1"]);
    const nd = clean();
    nd.norms.norms_status = "INSUFFICIENT_DATA";
    expect(verdictOf(nd).verdict).toBe("ACCEPTED_WITH_NOTES");
    const err = clean();
    err.norms.norms_status = "ERROR";
    expect(verdictOf(err).verdict).toBe("ACCEPTED_WITH_NOTES");
    const need = clean();
    need.norms.checks = [{ name: "CT_HEIGHT", status: "ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА" }];
    const v = verdictOf(need);
    expect(v.verdict).toBe("ACCEPTED_WITH_NOTES");
    expect(v.reasons).toEqual(["проверок требуют данных из первоисточника: 1"]);
  });

  it("частично размещённый план не выдаётся за «принята»: неполный результат — замечание", () => {
    // goal=max_fit допускает невошедшие места, и сервер возвращает
    // PARTIALLY_PLACED с unplaced[] — но вердикт экспертизы обязан назвать, что
    // груз размещён не весь: «принята» без замечаний подписывалась бы на плане,
    // где часть груза осталась вне вагона
    const partial = {
      ...clean(),
      result_status: "PARTIALLY_PLACED" as const,
      unplaced: [{ type_id: "box-600x400x400", quantity: 5, reason: "не вместилось" }],
    };
    const v = verdictOf(partial);
    expect(v.verdict).toBe("ACCEPTED_WITH_NOTES");
    expect(v.reasons.join(" ")).toMatch(/не разместилось|размещено не всё/);
    // полностью размещённый план замечания не получает
    expect(verdictOf({ ...clean(), result_status: "PARTIALLY_PLACED" as const, unplaced: [] }).verdict).toBe("ACCEPTED");
  });

  it("unplaced не массивом и количество не числом — вердикт считается без падения", () => {
    // план из чужого/старого формата: поля может не быть вовсе либо оно мусором
    const noField = clean();
    delete (noField as { unplaced?: unknown }).unplaced;
    expect(verdictOf(noField).verdict).toBe("ACCEPTED");
    const junk = clean();
    (junk as { unplaced: unknown }).unplaced = "мусор";
    expect(verdictOf(junk).verdict).toBe("ACCEPTED");
    const badQty = {
      ...clean(),
      result_status: "PARTIALLY_PLACED" as const,
      unplaced: [{ type_id: "x", quantity: Number.NaN, reason: "r" }],
    };
    expect(verdictOf(badQty).verdict).toBe("ACCEPTED");
  });

  it("«требуется расчёт устройств» не выдаётся за пробел паспортных данных", () => {
    // norms/stability.py отдаёт статус «ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ» — это условие
    // отчёта ТУ (нужен расчёт устройств с доп. нагрузками), а не отсутствие данных
    // в первоисточнике. Прежний счётчик по любому «ТРЕБУЕТСЯ» приписывал его к
    // паспортному остатку, и причина замечания врала
    const needCalc = clean();
    needCalc.norms.checks = [{ name: "УСТОЙЧИВОСТЬ_ЖЁСТКОЕ_КРЕПЛЕНИЕ", status: "ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ" }];
    const v = verdictOf(needCalc);
    expect(v.verdict).toBe("ACCEPTED_WITH_NOTES");
    expect(v.reasons.join(" ")).toMatch(/расчёта устройств с дополнительными нагрузками/);
    expect(v.reasons.join(" ")).not.toMatch(/первоисточник/);
  });

  it("checks не массивом — вердикт считается без них", () => {
    const p = clean();
    (p.norms as { checks: unknown }).checks = "мусор";
    expect(verdictOf(p).verdict).toBe("ACCEPTED");
  });

  it("вердикт попадает в протокол", () => {
    expect(buildProtocol(clean()).verdict.verdict).toBe("ACCEPTED");
  });
});

describe("история подписанных протоколов", () => {
  beforeEach(() => localStorage.clear());

  it("пустая подпись — история не меняется", () => {
    const h = recordSignedProtocol(makePlan(), { expert: "  ", date: "2026-11-30" });
    expect(h).toEqual([]);
    expect(localStorage.getItem("norms-signed-history")).toBeNull();
  });

  it("запись добавляется с вердиктом плана; дубликат подряд не плодится", () => {
    const sig = { expert: "Иванов И.И.", date: "2026-11-30" };
    const h1 = recordSignedProtocol(cleanPlan(), sig);
    expect(h1).toHaveLength(1);
    expect(h1[0]).toMatchObject({
      plan_id: "p-42",
      wagon_id: "11-217",
      verdict: "ACCEPTED",
      expert: "Иванов И.И.",
      date: "2026-11-30",
    });
    expect(h1[0].at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // снапшот пунктов норматива тоже записан
    expect(h1[0].points.gate1).toBe(""); // у gate1 в makePlan нет norm_point
    expect(h1[0].points.ct_height_above_rail).toBe("ЦМ-943 гл. 10 п. 10.4.1");
    const h2 = recordSignedProtocol(cleanPlan(), sig);
    expect(h2).toHaveLength(1);
    // другая дата — новая запись
    const h3 = recordSignedProtocol(cleanPlan(), { expert: "Иванов И.И.", date: "2026-12-01" });
    expect(h3).toHaveLength(2);
    // load читает то же
    expect(loadSignedHistory()).toHaveLength(2);
  });

  it("история обрезается до 50 записей", () => {
    let h: ReturnType<typeof loadSignedHistory> = [];
    for (let i = 0; i < 55; i++) {
      h = recordSignedProtocol(makePlan({ plan_id: `p-${i}` }), {
        expert: "E",
        date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`,
      });
    }
    expect(h).toHaveLength(50);
    expect(h[0].plan_id).toBe("p-5");
  });

  it("битый кэш истории — пустой список; битые записи отфильтровываются", () => {
    localStorage.setItem("norms-signed-history", "{мусор");
    expect(loadSignedHistory()).toEqual([]);
    localStorage.setItem("norms-signed-history", JSON.stringify({ nope: 1 }));
    expect(loadSignedHistory()).toEqual([]);
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-30",
          at: "x",
          checks: {},
        },
        { plan_id: 5 },
        { plan_id: "p-2", wagon_id: "11-217", verdict: "ACCEPTED", expert: "E", date: "2026-11-30", at: "x" },
      ]),
    );
    // запись без снапшота checks отфильтровывается
    expect(loadSignedHistory()).toHaveLength(1);
  });

  it("запись без points (старый формат) — подставляется пустой объект", () => {
    localStorage.setItem(
      "norms-signed-history",
      JSON.stringify([
        {
          plan_id: "p-1",
          wagon_id: "11-217",
          verdict: "ACCEPTED",
          expert: "E",
          date: "2026-11-30",
          at: "x",
          checks: {},
        },
      ]),
    );
    expect(loadSignedHistory()[0].points).toEqual({});
  });

  it("недоступный localStorage не роняет запись — список возвращается", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const h = recordSignedProtocol(makePlan(), { expert: "E", date: "2026-11-30" });
    expect(h).toHaveLength(1);
    spy.mockRestore();
  });

  it("запись несёт снапшот статусов проверок", () => {
    const h = recordSignedProtocol(cleanPlan(), { expert: "E", date: "2026-11-30" });
    expect(h[0].checks).toEqual({
      gate1: "FAILED",
      ct_height_above_rail: "ПРОВЕРЕНО",
      "l_c = интерполяция табл. 10": "",
      GAP: "NOT_CHECKED",
      weird: "",
      "check-5": "",
    });
  });
});

describe("sortSignedHistory", () => {
  function entry(planId: string, date: string, verdict: string, at = "t"): SignedProtocolEntry {
    return { plan_id: planId, wagon_id: "11-217", verdict, expert: "E", date, at, checks: {}, points: {} };
  }

  it("пустая и одноэлементная история — как есть", () => {
    expect(sortSignedHistory([])).toEqual([]);
    const one = [entry("p-1", "2026-11-01", "ACCEPTED")];
    expect(sortSignedHistory(one)).toEqual(one);
  });

  it("разные даты — свежие протоколы выше (сравнение в обе стороны)", () => {
    const h = [
      entry("p-new", "2026-12-01", "REJECTED"),
      entry("p-old", "2026-11-01", "ACCEPTED"),
      entry("p-mid", "2026-11-15", "ACCEPTED_WITH_NOTES"),
    ];
    expect(sortSignedHistory(h).map((e) => e.plan_id)).toEqual(["p-new", "p-mid", "p-old"]);
  });

  it("равная дата — худший вердикт выше", () => {
    const h = [
      entry("p-accepted", "2026-11-05", "ACCEPTED"),
      entry("p-rejected", "2026-11-05", "REJECTED"),
      entry("p-noted", "2026-11-05", "ACCEPTED_WITH_NOTES"),
    ];
    expect(sortSignedHistory(h).map((e) => e.plan_id)).toEqual(["p-rejected", "p-noted", "p-accepted"]);
  });

  it("равные дата и вердикт — более поздняя запись выше (сравнение в обе стороны)", () => {
    const h = [
      entry("p-mid", "2026-11-05", "ACCEPTED", "t5"),
      entry("p-last", "2026-11-05", "ACCEPTED", "t9"),
      entry("p-first", "2026-11-05", "ACCEPTED", "t1"),
    ];
    expect(sortSignedHistory(h).map((e) => e.plan_id)).toEqual(["p-last", "p-mid", "p-first"]);
    // сравнение в обратную сторону: свежая запись против старой в другом порядке пар
    const rev = [entry("p-new-at", "2026-11-05", "REJECTED", "t9"), entry("p-old-at", "2026-11-05", "REJECTED", "t2")];
    expect(sortSignedHistory(rev).map((e) => e.plan_id)).toEqual(["p-new-at", "p-old-at"]);
  });

  it("полное совпадение ключей — порядок записей сохраняется", () => {
    const h = [entry("p-a", "2026-11-05", "ACCEPTED", "t1"), entry("p-b", "2026-11-05", "ACCEPTED", "t1")];
    expect(sortSignedHistory(h).map((e) => e.plan_id)).toEqual(["p-a", "p-b"]);
  });

  it("исходный список не меняется — сортируется копия", () => {
    const h = [entry("p-old", "2026-11-01", "ACCEPTED"), entry("p-new", "2026-12-01", "REJECTED")];
    sortSignedHistory(h);
    expect(h.map((e) => e.plan_id)).toEqual(["p-old", "p-new"]);
  });
});

describe("filterHistoryByDateRange", () => {
  function entry(planId: string, date: string): SignedProtocolEntry {
    return {
      plan_id: planId,
      wagon_id: "11-217",
      verdict: "ACCEPTED",
      expert: "E",
      date,
      at: "t",
      checks: {},
      points: {},
    };
  }

  it("пустой диапазон — вся история без изменений", () => {
    const h = [entry("p-1", "2026-11-01"), entry("p-2", "2026-12-01")];
    expect(filterHistoryByDateRange(h, { from: "", to: "" })).toEqual(h);
  });

  it("только «с» — ранние отсечены, равная дата остаётся", () => {
    const h = [entry("p-old", "2026-11-01"), entry("p-edge", "2026-11-10"), entry("p-new", "2026-12-01")];
    const got = filterHistoryByDateRange(h, { from: "2026-11-10", to: "" });
    expect(got.map((e) => e.plan_id)).toEqual(["p-edge", "p-new"]);
  });

  it("только «по» — поздние отсечены, равная дата остаётся", () => {
    const h = [entry("p-old", "2026-11-01"), entry("p-edge", "2026-11-10"), entry("p-new", "2026-12-01")];
    const got = filterHistoryByDateRange(h, { from: "", to: "2026-11-10" });
    expect(got.map((e) => e.plan_id)).toEqual(["p-old", "p-edge"]);
  });

  it("обе границы — только протоколы внутри периода", () => {
    const h = [
      entry("p-before", "2026-10-31"),
      entry("p-in1", "2026-11-01"),
      entry("p-in2", "2026-11-30"),
      entry("p-after", "2026-12-01"),
    ];
    const got = filterHistoryByDateRange(h, { from: "2026-11-01", to: "2026-11-30" });
    expect(got.map((e) => e.plan_id)).toEqual(["p-in1", "p-in2"]);
  });

  it("границы из пробелов — как пустые, без ограничения", () => {
    const h = [entry("p-1", "2026-11-01"), entry("p-2", "2026-12-01")];
    expect(filterHistoryByDateRange(h, { from: "   ", to: "  " }).map((e) => e.plan_id)).toEqual(["p-1", "p-2"]);
  });

  it("«с» позже «по» — период пуст", () => {
    const h = [entry("p-1", "2026-11-15")];
    expect(filterHistoryByDateRange(h, { from: "2026-12-01", to: "2026-11-01" })).toEqual([]);
  });

  it("период вне истории — ничего не найдено", () => {
    const h = [entry("p-1", "2026-11-01"), entry("p-2", "2026-11-02")];
    expect(filterHistoryByDateRange(h, { from: "2027-01-01", to: "2027-02-01" })).toEqual([]);
  });

  it("исходный список не меняется — отбор возвращает новый массив", () => {
    const h = [entry("p-old", "2026-11-01"), entry("p-new", "2026-12-01")];
    const got = filterHistoryByDateRange(h, { from: "2026-12-01", to: "" });
    expect(got).not.toBe(h);
    expect(h.map((e) => e.plan_id)).toEqual(["p-old", "p-new"]);
  });
});

describe("checksSnapshot", () => {
  it("ключи: имя, формула, индекс; статус только строкой", () => {
    const p = cleanPlan();
    p.norms.checks = [{ name: "A", status: "PASSED" }, { formula: "f", status: 5 }, {}];
    expect(checksSnapshot(p)).toEqual({ A: "PASSED", f: "", "check-2": "" });
  });

  it("checks не массивом — пустой снапшот", () => {
    const p = cleanPlan();
    (p.norms as { checks: unknown }).checks = "мусор";
    expect(checksSnapshot(p)).toEqual({});
  });
});

describe("trendOf", () => {
  function entry(planId: string, verdict: string, checks: Record<string, string>): SignedProtocolEntry {
    return {
      plan_id: planId,
      wagon_id: "11-217",
      verdict,
      expert: "E",
      date: "2026-11-30",
      at: planId,
      checks,
      points: {},
    };
  }

  it("пустая и одноэлементная история — шагов нет", () => {
    expect(trendOf([])).toEqual([]);
    expect(trendOf([entry("p1", "ACCEPTED", {})])).toEqual([]);
  });

  it("динамика: лучше/хуже/без изменений и изменившиеся пункты", () => {
    const h = [
      entry("p1", "REJECTED", { gate1: "FAILED", GAP: "PASSED" }),
      entry("p2", "ACCEPTED_WITH_NOTES", { gate1: "PASSED", GAP: "PASSED" }),
      entry("p3", "ACCEPTED", { gate1: "PASSED", GAP: "NOT_CHECKED", NEW: "PASSED" }),
      entry("p4", "REJECTED", { gate1: "FAILED", GAP: "NOT_CHECKED" }),
    ];
    const t = trendOf(h);
    expect(t.map((s) => s.direction)).toEqual(["better", "better", "worse"]);
    expect(t[0].changed).toEqual([{ check: "gate1", before: "FAILED", after: "PASSED" }]);
    expect(t[1].changed).toEqual([
      { check: "GAP", before: "PASSED", after: "NOT_CHECKED" },
      { check: "NEW", before: "—", after: "PASSED" },
    ]);
    expect(t[2].changed).toEqual([
      { check: "gate1", before: "PASSED", after: "FAILED" },
      { check: "NEW", before: "PASSED", after: "—" },
    ]);
    expect(t[2].from.plan_id).toBe("p3");
    expect(t[2].to.plan_id).toBe("p4");
  });

  it("одинаковый вердикт — same, пункты не менялись → changed пуст", () => {
    const t = trendOf([entry("p1", "ACCEPTED", { A: "PASSED" }), entry("p2", "ACCEPTED", { A: "PASSED" })]);
    expect(t[0].direction).toBe("same");
    expect(t[0].changed).toEqual([]);
  });

  it("неизвестный вердикт — середина рейтинга", () => {
    const t = trendOf([entry("p1", "WEIRD", {}), entry("p2", "ACCEPTED", {})]);
    expect(t[0].direction).toBe("better");
    const t2 = trendOf([entry("p1", "ACCEPTED", {}), entry("p2", "WEIRD", {})]);
    expect(t2[0].direction).toBe("worse");
  });

  it("changed_count и разбивка по главам считаются по снапшоту пунктов", () => {
    const a = entry("p1", "REJECTED", { gate1: "FAILED", GAP: "PASSED", X: "PASSED" });
    a.points = { gate1: "ЦМ-943 гл. 1 п. 5", GAP: "гл. 11 п. 2.6", X: "" };
    const b = entry("p2", "ACCEPTED", { gate1: "PASSED", GAP: "NOT_CHECKED", X: "PASSED" });
    b.points = { gate1: "ЦМ-943 гл. 1 п. 5", GAP: "гл. 11 п. 2.6", X: "" };
    const t = trendOf([a, b]);
    expect(t[0].changed_count).toBe(2);
    expect(t[0].chapters).toEqual({ "глава 1": 1, "глава 11": 1 });
    // пункт «было» без norm_point — глава берётся из «стало»
    const c = entry("p3", "ACCEPTED", { Y: "PASSED" });
    c.points = {};
    const d = entry("p4", "ACCEPTED", { Y: "FAILED" });
    d.points = { Y: "гл. 5 п. 3" };
    const t2 = trendOf([c, d]);
    expect(t2[0].chapters).toEqual({ "глава 5": 1 });
    // без пунктов вообще — «общие»
    const e = entry("p5", "ACCEPTED", { Z: "PASSED" });
    const f = entry("p6", "ACCEPTED", { Z: "FAILED" });
    expect(trendOf([e, f])[0].chapters).toEqual({ общие: 1 });
  });
});

describe("chapterOf / pointsSnapshot", () => {
  it("глава из пункта: «гл. 10 п. 10.4.1» → «глава 10», «гл. 3» → «глава 3», без главы — «общие»", () => {
    expect(chapterOf("ЦМ-943 гл. 10 п. 10.4.1")).toBe("глава 10");
    expect(chapterOf("гл. 3 п. 3.1")).toBe("глава 3");
    expect(chapterOf("ГОСТ 22235-2023")).toBe("общие");
    expect(chapterOf("")).toBe("общие");
  });

  it("pointsSnapshot: ключ → norm_point, нестроковый пропускается", () => {
    const p = cleanPlan();
    p.norms.checks = [{ name: "A", norm_point: "гл. 1" }, { formula: "f", norm_point: 5 }, {}];
    expect(pointsSnapshot(p)).toEqual({ A: "гл. 1", f: "", "check-2": "" });
  });

  it("pointsSnapshot: checks не массивом — пустой снапшот", () => {
    const p = cleanPlan();
    (p.norms as { checks: unknown }).checks = 42;
    expect(pointsSnapshot(p)).toEqual({});
  });
});

describe("summarizeHistory", () => {
  function entry(
    planId: string,
    verdict: string,
    checks: Record<string, string> = {},
    points: Record<string, string> = {},
  ): SignedProtocolEntry {
    return {
      plan_id: planId,
      wagon_id: "11-217",
      verdict,
      expert: "E",
      date: "2026-11-30",
      at: planId,
      checks,
      points,
    };
  }

  it("пустая история — нули и null", () => {
    const s = summarizeHistory([]);
    expect(s).toMatchObject({
      total: 0,
      by_verdict: {},
      first_verdict: null,
      last_verdict: null,
      direction: "none",
      changed_points: 0,
      chapters: {},
    });
  });

  it("сводка: вердикты по числу, направление первой→последней, пункты и главы по всем волнам", () => {
    const h = [
      entry("p1", "REJECTED", { gate1: "FAILED" }, { gate1: "гл. 1" }),
      entry("p2", "ACCEPTED_WITH_NOTES", { gate1: "PASSED" }, { gate1: "гл. 1" }),
      entry("p3", "ACCEPTED", { gate1: "PASSED", GAP: "NOT_CHECKED" }, { gate1: "гл. 1", GAP: "гл. 11" }),
    ];
    const s = summarizeHistory(h);
    expect(s.total).toBe(3);
    expect(s.by_verdict).toEqual({ REJECTED: 1, ACCEPTED_WITH_NOTES: 1, ACCEPTED: 1 });
    expect(s.first_verdict).toBe("REJECTED");
    expect(s.last_verdict).toBe("ACCEPTED");
    expect(s.direction).toBe("better");
    expect(s.changed_points).toBe(2);
    expect(s.chapters).toEqual({ "глава 1": 1, "глава 11": 1 });
  });

  it("направление worse и same", () => {
    expect(summarizeHistory([entry("p1", "ACCEPTED"), entry("p2", "REJECTED")]).direction).toBe("worse");
    expect(summarizeHistory([entry("p1", "ACCEPTED"), entry("p2", "ACCEPTED")]).direction).toBe("same");
    expect(summarizeHistory([entry("p1", "ACCEPTED")]).direction).toBe("same");
  });
});

describe("exportHistory", () => {
  it("собирает один файл: протокол, дата, число и записи", () => {
    const h = [
      {
        plan_id: "p1",
        wagon_id: "11-217",
        verdict: "ACCEPTED",
        expert: "E",
        date: "2026-11-30",
        at: "t",
        checks: {},
        points: {},
      },
    ];
    const e = exportHistory(h);
    expect(e.protocol).toBe("signed-history");
    expect(e.version).toBe(1);
    expect(e.count).toBe(1);
    expect(e.entries).toEqual(h);
    expect(e.summary).toMatchObject({
      total: 1,
      by_verdict: { ACCEPTED: 1 },
      last_verdict: "ACCEPTED",
      direction: "same",
    });
    expect(e.exported_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(historyFileName()).toMatch(/^история-протоколов-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

describe("diffProtocols", () => {
  function planWith(checks: Record<string, unknown>[], planId = "p-a"): Plan {
    return { ...makePlan(), plan_id: planId, norms: { ...makePlan().norms, checks } };
  }

  it("изменение статуса/факта/порога попадает в diff с полями было/стало", () => {
    const before = buildProtocol(
      planWith(
        [
          { name: "gate1", status: "PASSED", norm_point: "гл. 1" },
          { name: "GAP", status: "NOT_CHECKED", value_mm: 100 },
        ],
        "p-old",
      ),
    );
    const after = buildProtocol(
      planWith(
        [
          { name: "gate1", status: "FAILED", norm_point: "гл. 1" },
          { name: "GAP", status: "PASSED", value_mm: 250, result_mm: 200 },
        ],
        "p-new",
      ),
    );
    const d = diffProtocols(before, after);
    expect(d.before_plan).toBe("p-old");
    expect(d.after_plan).toBe("p-new");
    expect(d.rows).toHaveLength(2);
    const gate1 = d.rows.find((r) => r.check === "gate1")!;
    expect(gate1.changes).toEqual([{ field: "status", before: "пройдена", after: "не пройдена" }]);
    const gap = d.rows.find((r) => r.check === "GAP")!;
    expect(gap.changes).toEqual([
      { field: "status", before: "не проводилась", after: "пройдена" },
      { field: "fact", before: "100 мм", after: "250 мм" },
      { field: "limit", before: undefined, after: "200 мм" },
    ]);
    expect(d.only_before).toEqual([]);
    expect(d.only_after).toEqual([]);
  });

  it("статус без человекочитаемого текста — diff сравнивает сырые коды сервера", () => {
    // протокол из внешнего JSON: у строки есть status, но нет status_text
    const report = (planId: string, status: string): ProtocolReport => ({
      protocol: "norms-verification",
      version: 1,
      plan_id: planId,
      wagon_id: "11-217",
      result_status: "SUCCESS",
      gate1_status: "PASSED",
      gate2_status: "PASSED",
      norms_status: "PASSED",
      compliance_status: "TYPICAL_SCHEME",
      versions: {},
      checks: [{ check: "gate1", title: "гейт 1", status }],
      violations: [],
      warnings: [],
      unplaced: [],
      verdict: { verdict: "ACCEPTED", label: "принята", reasons: [] },
    });
    const d = diffProtocols(report("p-old", "PASSED"), report("p-new", "FAILED"));
    expect(d.rows).toEqual([
      {
        check: "gate1",
        title: "гейт 1",
        changes: [{ field: "status", before: "PASSED", after: "FAILED" }],
      },
    ]);
  });

  it("проверки только в одном плане — в only_before/only_after, без изменений — пустые rows", () => {
    const before = buildProtocol(
      planWith(
        [
          { name: "A", status: "PASSED" },
          { name: "B", status: "PASSED" },
        ],
        "p1",
      ),
    );
    const after = buildProtocol(
      planWith(
        [
          { name: "A", status: "PASSED" },
          { name: "C", status: "PASSED" },
        ],
        "p2",
      ),
    );
    const d = diffProtocols(before, after);
    expect(d.rows).toEqual([]);
    expect(d.only_before).toEqual(["B"]);
    expect(d.only_after).toEqual(["C"]);
  });

  it("идентичные протоколы — изменений нет", () => {
    const a = buildProtocol(planWith([{ name: "A", status: "PASSED", norm_point: "гл. 1" }], "p1"));
    const b = buildProtocol(planWith([{ name: "A", status: "PASSED", norm_point: "гл. 1" }], "p2"));
    const d = diffProtocols(a, b);
    expect(d.rows).toEqual([]);
    expect(d.only_before).toEqual([]);
    expect(d.only_after).toEqual([]);
  });

  it("изменение пункта и примечания тоже видно", () => {
    const before = buildProtocol(
      planWith([{ name: "A", status: "PASSED", norm_point: "гл. 1", reason: "старое" }], "p1"),
    );
    const after = buildProtocol(
      planWith([{ name: "A", status: "PASSED", norm_point: "гл. 2", not_applicable: "новое" }], "p2"),
    );
    const d = diffProtocols(before, after);
    expect(d.rows[0].changes).toEqual([
      { field: "note", before: "старое", after: "новое" },
      { field: "norm_point", before: "глава 1", after: "глава 2" },
    ]);
  });
});

describe("verdictChaptersOf", () => {
  // протокол по плану с нужными проверками; rejected — план-отказ (вердикт REJECTED)
  function proto(checks: Record<string, unknown>[], planId: string, rejected = false): ProtocolReport {
    const base = makePlan({ plan_id: planId });
    return buildProtocol({
      ...base,
      result_status: rejected ? "FAILED" : "SUCCESS",
      gate1_status: rejected ? "FAILED" : "PASSED",
      gate2_status: "PASSED",
      failure_reason: rejected ? [{ code: "ЦТ_ПРОДОЛЬНОЕ", objects: [] }] : [],
      warnings: [],
      norms: { ...base.norms, norms_status: rejected ? "VIOLATION" : "PASSED", checks },
    });
  }

  it("вердикт улучшился — главы с изменившимися пунктами по имени, направление better", () => {
    const before = proto(
      [
        { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
        { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      ],
      "p-old",
      true,
    );
    const after = proto(
      [
        { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
        { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      ],
      "p-new",
    );
    const r = verdictChaptersOf(before, after);
    // планы сравнения названы своими id — вывод читается без экрана (пакет §11)
    expect(r.before_plan).toBe("p-old");
    expect(r.after_plan).toBe("p-new");
    expect(r.before_verdict).toBe("REJECTED");
    expect(r.after_verdict).toBe("ACCEPTED");
    expect(r.shift).toBe("better");
    // главы отсортированы по имени, у каждой проверки — её пункт нормы
    expect(r.chapters).toEqual([
      {
        chapter: "глава 10",
        checks: [{ check: "CT_HEIGHT", point: "ЦМ-943 гл. 10 п. 10.4.1" }],
      },
      { chapter: "глава 11", checks: [{ check: "gate1", point: "ЦМ-943 гл. 11 п. 11.2" }] },
    ]);
    // сводка по главам ТУ с числом изменившихся проверок в каждой + общий счётчик
    expect(r.changed_checks).toBe(2);
    expect(r.by_chapter).toEqual({ "глава 10": 1, "глава 11": 1 });
    // итоговый счётчик затронутых глав: вывод называет масштаб правки по нормам
    // одним числом — сколько глав ТУ сдвинулось, а не только сколько проверок
    expect(r.chapters_count).toBe(2);
  });

  it("вердикт ухудшился — направление worse", () => {
    const before = proto([{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }], "p-old");
    const after = proto([{ name: "gate1", status: "FAILED", norm_point: "гл. 11" }], "p-new", true);
    const r = verdictChaptersOf(before, after);
    expect(r.before_verdict).toBe("ACCEPTED");
    expect(r.after_verdict).toBe("REJECTED");
    expect(r.shift).toBe("worse");
    expect(r.chapters).toEqual([{ chapter: "глава 11", checks: [{ check: "gate1", point: "гл. 11" }] }]);
  });

  it("пункты изменились, вердикт тот же — shift same и честная сноска на экране", () => {
    const before = proto([{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл. 10" }], "p-old");
    const after = proto([{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10" }], "p-new");
    const r = verdictChaptersOf(before, after);
    expect(r.shift).toBe("same");
    expect(r.before_verdict).toBe("ACCEPTED");
    expect(r.after_verdict).toBe("ACCEPTED");
    // главы с изменениями остаются — видно, что менялось и по какому пункту
    expect(r.chapters).toEqual([{ chapter: "глава 10", checks: [{ check: "CT_HEIGHT", point: "гл. 10" }] }]);
  });

  it("глава из одних неприменимых правил — охват полный, а не деление на ноль", () => {
    // все проверки главы неприменимы: применимых не осталось, охват полный
    const after = proto(
      [
        { name:"A", status:"NOT_APPLICABLE", norm_point:"гл. 11" },
        { name:"B", status:"NOT_APPLICABLE", norm_point:"гл. 11" },
      ],
      "p-new",
    );
    const before = proto([{ name:"A", status:"PASSED", norm_point:"гл. 11" }], "p-old");
    const r = verdictChaptersOf(before, after);
    expect(r.chapter_coverage).toEqual([
      { chapter: "глава 11", checks: 2, closed: 0, not_applicable: 2, percent: 100 },
    ]);
  });

  it("неприменимые правила не роняют процент охвата главы", () => {
    // NOT_APPLLICABLE — правило к этому вагону и грузу не относится; в знаменателе
    // процента оно не участвует. Иначе глава с тремя неглами выглядела бы
    // покрытой на  40 % при двух пройденных и нуле неприменимых
    const after = proto(
      [
        { name:"A", status:"PASSED", norm_point:"гл. 11" },
        { name:"B", status:"PASSED", norm_point:"гл. 11" },
        { name:"C", status:"NOT_APPLICABLE", norm_point:"гл. 11" },
        { name:"D", status:"NOT_CHECKED", norm_point:"гл. 11" },
      ],
      "p-new",
    );
    const before = proto([{ name:"A", status:"FAILED", norm_point:"гл. 11" }], "p-old");
    const r = verdictChaptersOf(before, after);
    expect(r.chapter_coverage).toEqual([
      {
        chapter: "глава 11",
        checks: 4,
        closed: 2,
        not_applicable: 1,
        // двое закрыты из трёх применимых —  66,7 %, а не  50 % от всех четырёх
        percent: 66.7,
      },
    ]);
  });

  it("глава без проверок в сводке охвата не встречается — процент от неё был бы выдумкой", () => {
    // глава появляется только со своими проверками: главы с нулём проверок в
    // сводке не бывает (chapterOf вызывается лишь для строки протокола)
    const after = proto([{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }], "p-new");
    const before = proto([{ name: "gate1", status: "FAILED", norm_point: "гл. 11" }], "p-old");
    const r = verdictChaptersOf(before, after);
    expect(r.chapter_coverage).toEqual([
      { chapter: "глава 11", checks: 1, closed: 1, not_applicable: 0, percent: 100 },
    ]);
    // пустой протокол — пустая сводка, а не главы с нулями
    const empty = proto([], "p-empty");
    expect(chapterCoverageOf(empty)).toEqual([]);
  });

  it("итог охвата по всем главам — суммы и процент без неприменимых", () => {
    // перечень глав не отвечает, насколько сверка покрыта в целом: итог
    // суммирует главы и считает тот же процент, что и глава (без неприменимых)
    const after = proto([
      { name: "A", status: "ПРОВЕРЕНО", norm_point: "гл. 11 п. 11.1" },
      { name: "B", status: "ПРОВЕРЕНО", norm_point: "гл. 11 п. 11.2" },
      { name: "C", status: "NOT_APPLICABLE", norm_point: "гл. 11 п. 11.3" },
      { name: "D", status: "FAILED", norm_point: "гл. 2 п. 2.1" },
    ], "p-new");
    const before = proto([{ name: "A", status: "FAILED", norm_point: "гл. 11 п. 11.1" }], "p-old");
    const r = verdictChaptersOf(before, after);
    expect(r.coverage_total).toEqual({ checks: 4, closed: 2, not_applicable: 1, percent: 66.7 });
    // итог по пустому протоколу — null, а не нули (итог по нулю глав — выдумка)
    expect(verdictChaptersOf(proto([], "p-old"), proto([], "p-new")).coverage_total).toBeNull();
    // итог назван и для «было»: одна проверка главы 11, закрытых нет — охват  0 %
    expect(r.coverage_total_before).toEqual({ checks: 1, closed: 0, not_applicable: 0, percent: 0 });
    // пустой «было» — null и там (нули выглядели бы как факт охвата)
    expect(verdictChaptersOf(proto([], "p-old"), proto([], "p-new")).coverage_total_before).toBeNull();
    expect(coverageTotalOf([])).toBeNull();
  });

  it("сводка охвата по главам: проверок, закрыто, процент", () => {
    // по каждой главе протокола «стало» — сколько проверок, сколько закрыто
    // (пройдено) и процент охвата: аудитор видит полноту сверки, а не только
    // изменившиеся пункты
    const after = proto(
      [
        { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10" },
        { name: "CT_LONG", status: "FAILED", norm_point: "гл. 10" },
        { name: "gate1", status: "PASSED", norm_point: "гл. 11" },
      ],
      "p-new",
    );
    const before = proto([{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл. 10" }], "p-old");
    const r = verdictChaptersOf(before, after);
    expect(r.chapter_coverage).toEqual([
      { chapter: "глава 10", checks: 2, closed: 1, not_applicable: 0, percent: 50 },
      { chapter: "глава 11", checks: 1, closed: 1, not_applicable: 0, percent: 100 },
    ]);
    // итоговый счётчик затронутых глав считает главы с любыми изменениями:
    // глава 10 (изменившаяся проверка + появившаяся) и глава 11 (появившаяся)
    expect(r.affected_chapters_count).toBe(2);
  });

  it("охват по главам назван для обоих протоколов — видно, вырос ли он после правки", () => {
    // сравнение двух протоколов показывает охват с двух сторон: без сводки по
    // «было» непонятно, выросла покрытая доля главы после правки или упала
    const after = proto(
      [
        { name: "A", status: "PASSED", norm_point: "гл. 10" },
        { name: "B", status: "FAILED", norm_point: "гл. 10" },
        { name: "C", status: "NOT_APPLICABLE", norm_point: "гл. 11" },
        { name: "D", status: "PASSED", norm_point: "гл. 11" },
        { name: "E", status: "PASSED", norm_point: "гл. 11" },
        { name: "F", status: "PASSED", norm_point: "гл. 11" },
      ],
      "p-new",
    );
    const before = proto(
      [
        { name: "A", status: "FAILED", norm_point: "гл. 10" },
        { name: "B", status: "FAILED", norm_point: "гл. 10" },
        { name: "C", status: "NOT_APPLICABLE", norm_point: "гл. 11" },
        { name: "D", status: "FAILED", norm_point: "гл. 11" },
        { name: "E", status: "FAILED", norm_point: "гл. 11" },
        { name: "F", status: "FAILED", norm_point: "гл. 11" },
        // глава есть только в «было» — в «стало» её проверок нет вовсе
        { name: "G", status: "PASSED", norm_point: "гл. 5" },
      ],
      "p-old",
    );
    const r = verdictChaptersOf(before, after);
    // «стало»: глава 10 — одно закрытое из двух; глава 11 — три из трёх применимых
    expect(r.chapter_coverage).toEqual([
      { chapter: "глава 10", checks: 2, closed: 1, not_applicable: 0, percent: 50 },
      { chapter: "глава 11", checks: 4, closed: 3, not_applicable: 1, percent: 100 },
    ]);
    // «было»: главы идут по имени; в главе 10 закрытых нет вовсе, в главе 11 —
    // ни одного из трёх применимых; главы 5 в «стало» уже нет
    expect(r.chapter_coverage_before).toEqual([
      { chapter: "глава 10", checks: 2, closed: 0, not_applicable: 0, percent: 0 },
      { chapter: "глава 11", checks: 4, closed: 0, not_applicable: 1, percent: 0 },
      { chapter: "глава 5", checks: 1, closed: 1, not_applicable: 0, percent: 100 },
    ]);
  });

  it("ничего не изменилось — счётчик затронутых глав нуль", () => {
    const before = proto([{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10" }], "p-old");
    const after = proto([{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10" }], "p-new");
    const r = verdictChaptersOf(before, after);
    expect(r.changed_checks).toBe(0);
    expect(r.chapters_count).toBe(0);
    expect(r.chapters).toEqual([]);
  });

  it("проверка без пункта норматива — глава «общие»", () => {
    const before = proto([{ name: "GAP", status: "NOT_CHECKED" }], "p-old");
    const after = proto([{ name: "GAP", status: "PASSED" }], "p-new");
    const r = verdictChaptersOf(before, after);
    // у проверки без пункта нормы поля point нет — главе оно и не нужно
    expect(r.chapters).toEqual([{ chapter: "общие", checks: [{ check: "GAP" }] }]);
  });

  it("проверка только в одном плане в главы не попадает — её показывает only_before/only_after", () => {
    const before = proto(
      [
        { name: "A", status: "PASSED", norm_point: "гл. 1" },
        { name: "B", status: "PASSED", norm_point: "гл. 2" },
      ],
      "p-old",
      true,
    );
    const after = proto([{ name: "A", status: "FAILED", norm_point: "гл. 1" }], "p-new");
    const r = verdictChaptersOf(before, after);
    // B исчезла — среди изменившихся строк diff её нет, остаётся только A
    expect(r.chapters).toEqual([{ chapter: "глава 1", checks: [{ check: "A", point: "гл. 1" }] }]);
    // но пакет называет проверки только одного протокола: исчезнувшую и новую
    expect(r.only_before).toEqual(["B"]);
    expect(r.only_after).toEqual([]);
    // и сводка по главам отнесёт исчезнувший пункт к своей главе: содержание норм
    // по главе 2 менялось, и «затронутые главы» без неё неполны
    expect(r.one_sided_chapters).toEqual([
      { chapter: "глава 2", checks: [{ check: "B", point: "гл. 2", change: "removed" }] },
    ]);
    // итоговый счётчик затронутых глав учитывает и её
    expect(r.affected_chapters_count).toBe(2);
    // сводка полного охвата: глава 2 есть в ней, хотя изменившихся проверок в ней
    // нет — по одной этой сводке виден весь охват правки по нормам
    expect(r.affected_by_chapter).toEqual({ "глава 1": 1, "глава 2": 1 });
    expect(r.affected_checks_count).toBe(2);
  });

  it("сводка полного охвата складывает изменившиеся и односторонние пункты главы", () => {
    // в главе 10 изменились две проверки и одна исчезла: by_chapter назовёт 2,
    // affected_by_chapter — все три затронутых пункта
    const before = proto(
      [
        { name: "A", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл. 10 п. 10.4.1" },
        { name: "B", status: "ПРОВЕРЕНО", value_mm: 100, norm_point: "гл. 10 п. 10.5" },
        { name: "C", status: "PASSED", norm_point: "гл. 10 п. 10.6" },
      ],
      "p-old",
    );
    const after = proto(
      [
        { name: "A", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10 п. 10.4.1" },
        { name: "B", status: "ПРОВЕРЕНО", value_mm: 90, norm_point: "гл. 10 п. 10.5" },
      ],
      "p-new",
    );
    const r = verdictChaptersOf(before, after);
    expect(r.by_chapter).toEqual({ "глава 10": 2 });
    expect(r.affected_by_chapter).toEqual({ "глава 10": 3 });
    expect(r.changed_checks).toBe(2);
    expect(r.affected_checks_count).toBe(3);
    // глав затронуто одна, но пунктов в ней — три разных рода
    expect(r.chapters_count).toBe(1);
    expect(r.affected_chapters_count).toBe(1);
    // процент охвата главы: затронуты все три проверки главы из трёх — 100 %
    expect(r.affected_chapter_share).toEqual({
      "глава 10": { affected: 3, total: 3, percent: 100 },
    });
  });

  it("процент охвата считает долю затронутого от всех проверок главы", () => {
    // в главе 11 четыре проверки, сравнение задело одну: перечень назовёт один
    // пункт, процент — что это четверть главы, а не вся она
    const before = proto(
      [
        { name: "A", status: "PASSED", norm_point: "гл. 11 п. 11.1" },
        { name: "B", status: "PASSED", norm_point: "гл. 11 п. 11.2" },
        { name: "C", status: "PASSED", norm_point: "гл. 11 п. 11.3" },
        { name: "D", status: "PASSED", norm_point: "гл. 11 п. 11.4" },
      ],
      "p-old",
    );
    const after = proto(
      [
        { name: "A", status: "FAILED", norm_point: "гл. 11 п. 11.1" },
        { name: "B", status: "PASSED", norm_point: "гл. 11 п. 11.2" },
        { name: "C", status: "PASSED", norm_point: "гл. 11 п. 11.3" },
        { name: "D", status: "PASSED", norm_point: "гл. 11 п. 11.4" },
      ],
      "p-new",
    );
    const r = verdictChaptersOf(before, after);
    expect(r.affected_by_chapter).toEqual({ "глава 11": 1 });
    expect(r.affected_chapter_share).toEqual({
      "глава 11": { affected: 1, total: 4, percent: 25 },
    });
  });

  it("исчезнувшая целиком глава даёт процент охвата 100, а не деление на ноль", () => {
    // все проверки главы ушли из «стало»: знаменатель — объединение ключей обоих
    // протоколов, поэтому глава названа полностью охваченной
    const before = proto(
      [
        { name: "A", status: "PASSED", norm_point: "гл. 5 п. 5.1" },
        { name: "B", status: "PASSED", norm_point: "гл. 5 п. 5.2" },
      ],
      "p-old",
    );
    const after = proto([{ name: "Z", status: "PASSED", norm_point: "гл. 9 п. 9.1" }], "p-new");
    const r = verdictChaptersOf(before, after);
    expect(r.affected_chapter_share).toEqual({
      "глава 5": { affected:  2, total:  2, percent:  100 },
      "глава 9": { affected: 1, total: 1, percent: 100 },
    });
  });

  it("идентичные протоколы — сводка полного охвата пуста, счётчики нули", () => {
    const checks = [{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }];
    const r = verdictChaptersOf(proto(checks, "p-old"), proto(checks, "p-new"));
    expect(r.by_chapter).toEqual({});
    expect(r.affected_by_chapter).toEqual({});
    expect(r.changed_checks).toBe(0);
    expect(r.affected_checks_count).toBe(0);
  });

  it("проверка только в «стало» — only_after, и наоборот", () => {
    const before = proto([{ name: "A", status: "PASSED", norm_point: "гл. 1" }], "p-old");
    const after = proto(
      [
        { name: "A", status: "PASSED", norm_point: "гл. 1" },
        { name: "C", status: "PASSED", norm_point: "гл. 2" },
      ],
      "p-new",
    );
    const r = verdictChaptersOf(before, after);
    // C добавлена данными норм — среди изменившихся строк diff её нет
    expect(r.changed_checks).toBe(0);
    expect(r.only_before).toEqual([]);
    expect(r.only_after).toEqual(["C"]);
  });

  it("идентичные протоколы — only_before и only_after пусты", () => {
    const checks = [{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }];
    const r = verdictChaptersOf(proto(checks, "p-old"), proto(checks, "p-new"));
    expect(r.only_before).toEqual([]);
    expect(r.only_after).toEqual([]);
  });

  it("разные пункты внутри одной главы — у каждой проверки свой пункт нормы", () => {
    const before = proto(
      [
        { name: "A", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл. 10 п. 10.4.1" },
        { name: "B", status: "ПРОВЕРЕНО", value_mm: 100, norm_point: "гл. 10 п. 10.5" },
      ],
      "p-old",
    );
    const after = proto(
      [
        { name: "A", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10 п. 10.4.1" },
        { name: "B", status: "ПРОВЕРЕНО", value_mm: 90, norm_point: "гл. 10 п. 10.5" },
      ],
      "p-new",
    );
    const r = verdictChaptersOf(before, after);
    // одна глава, но пункты разные — связка «проверка → пункт» сохранена
    // в сводке by_chapter глава одна, но счётчик — число изменившихся проверок в ней
    expect(r.changed_checks).toBe(2);
    expect(r.by_chapter).toEqual({ "глава 10": 2 });
    expect(r.chapters).toEqual([
      {
        chapter: "глава 10",
        checks: [
          { check: "A", point: "гл. 10 п. 10.4.1" },
          { check: "B", point: "гл. 10 п. 10.5" },
        ],
      },
    ]);
  });

  it("пункт нормы сменился между протоколами — глава и пункт берутся из «стало»", () => {
    const before = proto([{ name: "GAP", status: "PASSED", norm_point: "гл. 3 п. 3.1" }], "p-old");
    const after = proto([{ name: "GAP", status: "PASSED", norm_point: "гл. 3 п. 3.2" }], "p-new");
    const r = verdictChaptersOf(before, after);
    // изменился только пункт — глава та же, а пункт вывода из протокола «стало»
    expect(r.chapters).toEqual([{ chapter: "глава 3", checks: [{ check: "GAP", point: "гл. 3 п. 3.2" }] }]);
    expect(r.shift).toBe("same");
    // сводка по главам: одна изменившаяся проверка в одной главе
    expect(r.changed_checks).toBe(1);
    expect(r.by_chapter).toEqual({ "глава 3": 1 });
  });

  it("идентичные протоколы — сводка по главам пустая, счётчик изменившихся проверок ноль", () => {
    const checks = [{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }];
    const r = verdictChaptersOf(proto(checks, "p-old"), proto(checks, "p-new"));
    expect(r.changed_checks).toBe(0);
    expect(r.by_chapter).toEqual({});
    expect(r.chapters).toEqual([]);
    expect(r.shift).toBe("same");
  });

  it("ключи затронутых проверок: изменившиеся, затем односторонние по главам", () => {
    // пункт «эталонная сверка» называет сами проверки, а не только главы:
    // изменившиеся (по порядку глав), затем односторонние, без дублей
    const before = proto([
      { name: "A", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл. 10 п. 10.4.1" },
      { name: "gone", status: "PASSED", norm_point: "гл. 2 п. 2.1" },
    ], "p-old");
    const after = proto([
      { name: "A", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл. 10 п. 10.4.1" },
      { name: "fresh", status: "PASSED", norm_point: "гл. 3 п. 3.1" },
    ], "p-new");
    expect(affectedCheckKeys(verdictChaptersOf(before, after))).toEqual(["A", "gone", "fresh"]);
  });

  it("идентичные протоколы — затронутых проверок нет", () => {
    const checks = [{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }];
    expect(affectedCheckKeys(verdictChaptersOf(proto(checks, "p-old"), proto(checks, "p-new")))).toEqual([]);
  });

  it("затронутые проверки названы подписями для человека, а не машинными ключами", () => {
    // пакет §11 читает эксперт: известным ключам — текст панели, незнакомым —
    // сам ключ (общее «проверка правил перевозки» потеряло бы имя пункта)
    const before = proto([
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл.  10 п.  10.4.1" },
      { name: "gate1", status: "FAILED", norm_point: "гл.  11" },
      { name: "brand_new_rule", status: "PASSED", norm_point: "гл.  2 п.  2.1" },
    ], "p-old");
    const after = proto([
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл.  10 п.  10.4.1" },
      { name: "gate1", status: "PASSED", norm_point: "гл.  11" },
      { name: "brand_new_rule", status: "FAILED", norm_point: "гл.  2 п.  2.1" },
    ], "p-new");
    const labels = affectedCheckLabels(verdictChaptersOf(before, after));
    expect(labels).toHaveLength(3);
    // машинные ключи не проходят в пакет: подписи словом, без подчёркиваний
    expect(labels[0]).not.toContain("_");
    expect(labels[0]).not.toBe("ct_height_above_rail");
    expect(labels[0].length).toBeGreaterThan(10);
    // гейт тоже назван словами, а не «gate1»
    expect(labels[1]).not.toBe("gate1");
    expect(labels[1]).not.toContain("_");
    // ключ без словаря остаётся собой — имя пункта не теряется
    expect(labels[2]).toBe("brand_new_rule (гл.  2 п.  2.1)");
    // у КАЖДОЙ затронутой проверки назван её пункт нормы: тот же состав, что и в
    // категориях изменений, иначе два списка затронутых проверок расходятся
    for (const label of labels) expect(label).toMatch(/\(гл\.\s+\d+/);
  });

  it("затронутые проверки разложены по категориям изменений", () => {
    // плоский список не говорит, какой пункт сдвинулся, а какой добавился
    // данными норм: категории видны только на экране — по пакету угадывать нечего
    const before = proto([
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл.  10 п.  10.4.1" },
      { name: "gone_rule", status: "PASSED", norm_point: "гл.  2 п.  2.1" },
    ], "p-old");
    const after = proto([
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл.  10 п.  10.4.1" },
      { name: "fresh_rule", status: "PASSED", norm_point: "гл.  3 п.  3.1" },
    ], "p-new");
    const g = affectedCheckGroups(verdictChaptersOf(before, after));
    expect(g.changed).toHaveLength(1);
    expect(g.changed[0]).not.toContain("_");
    // у каждой затронутой проверки назван её пункт нормы: по пакету видно, какое
    // место документа изменилось, а не только подпись проверки
    expect(g.changed[0]).toMatch(/\(гл\.\s+10 п\.\s+10\.4\.1\)$/);
    // ключи без словаря остаются собой в своей категории — со своим пунктом нормы
    expect(g.appeared).toEqual(["fresh_rule (гл.  3 п.  3.1)"]);
    expect(g.disappeared).toEqual(["gone_rule (гл.  2 п.  2.1)"]);
  });

  it("проверка без пункта нормы названа одной подписью, без пустых скобок", () => {
    // пункт «общие» у проверки без norm_point: скобки без содержимого выглядели
    // бы как потерянное значение нормы
    const before = proto([{ name: "gate1", status: "PASSED" }], "p-old");
    const after = proto([{ name: "gate1", status: "FAILED" }], "p-new");
    const g = affectedCheckGroups(verdictChaptersOf(before, after));
    expect(g.changed).toHaveLength(1);
    expect(g.changed[0]).not.toContain("(");
  });

  it("строка затронутых проверок: категории с пунктами нормы, пустая категория не печатается", () => {
    // экран сверки и пакет §11 берут текст отсюда одинаково: подписи для человека,
    // пункт нормы у каждой проверки, категории изменений раздельно
    const before = proto([
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "гл.  10 п.  10.4.1" },
      { name: "gone_rule", status: "PASSED", norm_point: "гл.  2 п.  2.1" },
    ], "p-old");
    const after = proto([
      { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "гл.  10 п.  10.4.1" },
      { name: "fresh_rule", status: "PASSED", norm_point: "гл.  3 п.  3.1" },
    ], "p-new");
    const phrase = affectedChecksPhrase(affectedCheckGroups(verdictChaptersOf(before, after)));
    expect(phrase).toContain("затронутые проверки:");
    expect(phrase).toMatch(/изменились — .+\(гл\.\s+10 п\.\s+10\.4\.1\)/);
    expect(phrase).toMatch(/появились — fresh_rule \(гл\.\s+3 п\.\s+3\.1\)/);
    expect(phrase).toMatch(/исчезли — gone_rule \(гл\.\s+2 п\.\s+2\.1\)/);
    // машинные ключи в строку не проходят
    expect(phrase).not.toContain("ct_height_above_rail");
  });

  it("идентичные протоколы — строка затронутых проверок пуста", () => {
    // нечего называть: пустая строка не печатается ни на экране, ни в пакете
    const checks = [{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }];
    const phrase = affectedChecksPhrase(affectedCheckGroups(verdictChaptersOf(proto(checks, "p-old"), proto(checks, "p-new"))));
    expect(phrase).toBe("");
  });

  it("пункт нормы затронутой проверки берём из «было», если «стало» его утратило", () => {
    // правка данных норм могла снять адрес пункта в «стало», но у КАЖДОЙ
    // затронутой проверки адрес в документе должен быть назван — берём из «было»
    const before = proto([
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      // пустая строка вместо пункта — тоже утрата адреса, а не его отсутствие
      { name: "GAP2", status: "PASSED", norm_point: "ЦМ-943 гл. 2 п. 2.1" },
    ], "p-old");
    const after = proto([
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100 },
      { name: "GAP2", status: "FAILED", norm_point: "" },
    ], "p-new");
    const report = verdictChaptersOf(before, after);
    const byKey = new Map(report.chapters.flatMap((c) => c.checks).map((x) => [x.check, x.point]));
    expect(byKey.get("CT_HEIGHT")).toBe("ЦМ-943 гл. 10 п. 10.4.1");
    expect(byKey.get("GAP2")).toBe("ЦМ-943 гл. 2 п. 2.1");
    // и в подписях для человека адрес на месте — пакет §11 не отдаёт голую подпись
    const g = affectedCheckGroups(report);
    expect(g.changed).toHaveLength(2);
    for (const entry of g.changed) expect(entry).toMatch(/\(ЦМ-943 гл\. \d+ п\. [\d.]+\)$/);
  });

  it("дубль ключа в обеих частях вывода называется один раз", () => {
    // проверка не может быть одновременно изменившейся и односторонней (одна есть
    // в обоих протоколах), но если вывод собран руками — дубль не повторяем
    const report = {
      chapters: [{ chapter: "глава 10", checks: [{ check: "A", point: "гл. 10" }] }],
      one_sided_chapters: [{ chapter: "глава 10", checks: [{ check: "A", point: "гл. 10", change: "added" }] }],
    } as unknown as Parameters<typeof affectedCheckKeys>[0];
    expect(affectedCheckKeys(report)).toEqual(["A"]);
    // тот же дубль в категориях с пунктами нормы: ключ назван один раз, пункт
    // взят у первого вхождения
    const twice = {
      chapters: [
        {
          chapter: "глава 10",
          checks: [
            { check: "A", point: "гл. 10 п. 1" },
            { check: "A", point: "гл. 10 п. 2" },
          ],
        },
      ],
      one_sided_chapters: [],
    } as unknown as Parameters<typeof affectedCheckGroups>[0];
    expect(affectedCheckGroups(twice).changed).toEqual(["A (гл. 10 п. 1)"]);
  });

  it("направление изменения проверки: нарушение ушло — улучшение, появилось — ухудшение", () => {
    // по пакету §11 видно, что правка улучшила, а что сломала: направление
    // считаем по статусу проверки в двух протоколах
    expect(checkShiftOf("FAILED", "PASSED")).toBe("better");
    expect(checkShiftOf("VIOLATION", "OK")).toBe("better");
    expect(checkShiftOf("PASSED", "FAILED")).toBe("worse");
    expect(checkShiftOf("OK", "VIOLATION")).toBe("worse");
    // код с пометкой в скобках сравним по части до скобки — как и статусы панели
    expect(checkShiftOf("FAILED (ЦМ-943 гл. 11)", "PASSED")).toBe("better");
    // статусы вне оценки нарушением не считаются: переход в них не делает
    // результат лучше или хуже
    expect(checkShiftOf("PASSED", "NOT_APPLICABLE")).toBe("same");
    expect(checkShiftOf("NOT_CHECKED", "NOT_CHECKED")).toBe("same");
    // проверка без статуса в обоих протоколах — тоже без смены результата
    expect(checkShiftOf(undefined, undefined)).toBe("same");
    expect(isViolationStatus(undefined)).toBe(false);
    expect(isViolationStatus("NOT_APPLICABLE")).toBe(false);
    expect(isViolationStatus("VIOLATION (гл. 2)")).toBe(true);
  });

  it("строка направлений: категории с пунктами нормы, пустая категория не печатается", () => {
    // экран сверки и пакет §11 берут текст отсюда одинаково: подписи для человека,
    // пункт нормы у каждой проверки, категории по направлению изменения
    const before = proto([
      { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
      { name: "fresh_rule", status: "PASSED", norm_point: "" },
      { name: "gone_rule", status: "PASSED", norm_point: "" },
    ], "p-old");
    const after = proto([
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
      { name: "fresh_rule", status: "FAILED", norm_point: "" },
      { name: "brand_new_rule", status: "PASSED", norm_point: "" },
    ], "p-new");
    const phrase = affectedChecksShiftsPhrase(verdictChaptersOf(before, after).affected_check_shifts);
    expect(phrase).toContain("затронутые проверки по итогу правки:");
    expect(phrase).toMatch(/улучшение — .+\(ЦМ-943 гл\. 11 п\. 11\.2\)/);
    expect(phrase).toMatch(/ухудшение — fresh_rule;/);
    // «без смены результата» названа один раз на все такие проверки
    expect(phrase.match(/без смены результата/g)).toHaveLength(1);
  });

  it("идентичные протоколы — строка направлений пуста", () => {
    // нечего называть: пустая строка не печатается ни на экране, ни в пакете
    const checks = [{ name: "gate1", status: "PASSED", norm_point: "гл. 11" }];
    const phrase = affectedChecksShiftsPhrase(
      verdictChaptersOf(proto(checks, "p-old"), proto(checks, "p-new")).affected_check_shifts,
    );
    expect(phrase).toBe("");
  });


  it("затронутые проверки разложены по направлению изменения каждой", () => {
    // три категории запроса оператора: улучшение, ухудшение и изменения без
    // смены результата — подписи для человека с пунктом нормы каждой
    const before = proto([
      { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
      // исчезнувший пункт был НАРУШЕН: назвать это улучшением нельзя — сервер
      // перестал его проверять, а не устранил нарушение
      { name: "gone_rule", status: "FAILED", norm_point: "ЦМ-943 гл.  2 п.  2.1" },
      { name: "fresh_rule", status: "PASSED", norm_point: "ЦМ-943 гл.  3 п.  3.1" },
    ], "p-old");
    const after = proto([
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл.  10 п.  10.4.1" },
      { name: "fresh_rule", status: "FAILED", norm_point: "ЦМ-943 гл.  3 п.  3.1" },
      { name: "brand_new_rule", status: "PASSED", norm_point: "ЦМ-943 гл.  4 п.  4.1" },
    ], "p-new");
    const shifts = verdictChaptersOf(before, after).affected_check_shifts;
    // нарушение устранено — улучшение; подпись для человека и пункт нормы —
    // раздельными полями: печатный вид берёт колонки таблицы отсюда
    expect(shifts.better).toHaveLength(1);
    expect(shifts.better[0].label).not.toContain("_");
    expect(shifts.better[0].point).toBe("ЦМ-943 гл. 11 п. 11.2");
    // факт изменился при том же результате — без смены результата; исчезнувший
    // пункт результатом не сравнивается (данных «стало» нет) — тоже без смены;
    // появившийся пройденный — тоже
    expect(shifts.same).toHaveLength(3);
    for (const entry of shifts.same) expect(entry.point).toMatch(/^ЦМ-943 гл\.\s+\d+ п\./);
    // появившийся пункт сразу с нарушением — ухудшение
    expect(shifts.worse).toHaveLength(1);
    for (const entry of shifts.worse) expect(entry).not.toContain("()");
  });
});
