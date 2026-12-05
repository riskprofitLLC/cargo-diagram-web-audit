// Пакет экспертизы §11: метаданные DXF, чек-лист открытых пунктов, срез состояния
// проекта и сборка пакета одним JSON — чистые функции, граничные случаи по веткам.
import { describe, it, expect } from "vitest";
import {
  buildExpertisePacket,
  CHAPTER_NORM_POINT,
  FAILURE_CODE_CHAPTER,
  chapterCitationOf,
  chapterOfField,
  chapterGapTotalsOf,
  chaptersByFailureCode,
  checklistOf,
  compareByChapterClosure,
  compareByCheckedRecency,
  compareByGapFields,
  dxfMetaOf,
  failureCodeChapter,
  failureCodeFilterCounts,
  failureCodesOfChapter,
  gapFieldGroupLabel,
  gapFieldGroupsOf,
  maxChecked,
  NON_TU_BUCKET,
  normPointOfChapter,
  OTHER_BUCKET,
  packetFileName,
  passportGapsSummaryOf,
  placeNumbersOf,
  sourcesOfSearched,
  statusSnapshotOf,
  TU_CHAPTERS,
} from "../expertisePacket";
import { FAILURE_TEXT } from "../../components/reasons";
import type { CatalogState, PassportGapsResponse, Plan, RevisionsResponse, WagonInfo } from "../../api/types";
import type { ChapterGapCoverage } from "../expertisePacket";
import type { SignedProtocolEntry } from "../normsChecks";

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p-42",
    wagon_id: "11-217",
    placed: [
      { type_id: "box", index: 3, x: 0, y: 0, z: 0, orientation: "xyz" },
      { type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" },
      { type_id: "box", index: 2, x: 0, y: 0, z: 0, orientation: "xyz" },
    ],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: {
      norms_status: "PASSED",
      compliance_status: "NON_TYPICAL",
      checks: [{ name: "gate1", status: "PASSED", applicable_rules: [] }],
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

const coveredWagon: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68,
};

const platformWagon: WagonInfo = {
  wagon_id: "13-401",
  inner: { length: 17600, width: 2743 },
  payload_t: 70,
};

const state: CatalogState = {
  total: 694,
  by_type: { covered: 8 },
  second_source_covered: 693,
  second_source_total: 694,
  years_known: 622,
  production_status: { in_production: 100 },
  gaps_total: 648,
};

const revisions: RevisionsResponse = {
  report: { ok: true, date: "2026-11-29", items: [] },
  documents: { "tu_cm943.json": "ЦМ-943 изм. 23.10.2017" },
};

const gaps: PassportGapsResponse = { total: 648, by_field: { volume_m3: 10 }, gaps: [], filtered: false };

const auditRow = { plan_id: "p-42", wagon_id: "11-217", created: "2026-11-29T10:00:00Z", result_status: "SUCCESS" };

const historyEntry: SignedProtocolEntry = {
  plan_id: "p-42",
  wagon_id: "11-217",
  verdict: "ACCEPTED",
  expert: "Иванов И.И.",
  date: "2026-11-29",
  at: "2026-11-29T10:05:00Z",
  checks: { gate1: "PASSED" },
  points: { gate1: "ЦМ-943 гл. 10 п. 10.4.1" },
};

describe("placeNumbersOf", () => {
  it("номера мест по порядку; пустой план — пустой список", () => {
    expect(placeNumbersOf(makePlan())).toEqual([1, 2, 3]);
    expect(placeNumbersOf(makePlan({ placed: [] }))).toEqual([]);
  });
});

describe("dxfMetaOf", () => {
  it("крытого вагона: единицы MM, габариты с высотой, дверной проём, ссылка на план", () => {
    const meta = dxfMetaOf(makePlan(), coveredWagon, "/v1/plans/p-42/manifest");
    expect(meta.units).toBe("мм");
    expect(meta.insunits).toBe("MM");
    expect(meta.wagon_inner_mm).toEqual({ length: 13844, width: 2764, height: 2737 });
    expect(meta.door).toEqual({ width: 3794, height: 2343, position: "center_side" });
    expect(meta.place_numbers).toEqual([1, 2, 3]);
    expect(meta.plan_ref).toBe("p-42");
    expect(meta.manifest_url).toBe("/v1/plans/p-42/manifest");
  });

  it("платформы: высоты нет в inner и door нет — поля без height и door null", () => {
    const meta = dxfMetaOf(makePlan({ wagon_id: "13-401" }), platformWagon, "/m");
    expect(meta.wagon_inner_mm).toEqual({ length: 17600, width: 2743 });
    expect(meta.wagon_inner_mm).not.toHaveProperty("height");
    expect(meta.door).toBeNull();
  });

  it("вагон не загрузился — габариты и дверь null, остальное заполнено", () => {
    const meta = dxfMetaOf(makePlan(), undefined, "/m");
    expect(meta.wagon_inner_mm).toBeNull();
    expect(meta.door).toBeNull();
    expect(meta.place_numbers).toEqual([1, 2, 3]);
  });

  it("дверь с неизвестной высотой — height null, а не «null» строкой", () => {
    const w: WagonInfo = { ...coveredWagon, door: { width: 3794, height: null, position: "center_side" } };
    expect(dxfMetaOf(makePlan(), w, "/m").door).toEqual({ width: 3794, height: null, position: "center_side" });
  });

  it("массовые подписи чертежа сверяются с паспортом модели (v130)", () => {
    // без грузоподъёмности и тары проверка в САПР остаётся без точки отсчёта по массе
    const w: WagonInfo = { ...coveredWagon, payload_t: 68, tare_t: 24 };
    const meta = dxfMetaOf(makePlan(), w, "/m");
    expect(meta.payload_t).toBe(68);
    expect(meta.tare_t).toBe(24);
  });

  it("вагон без опубликованной тары — поле отсутствует, ноль не выдумывается", () => {
    const w: WagonInfo = { ...coveredWagon };
    delete (w as { tare_t?: number }).tare_t;
    const meta = dxfMetaOf(makePlan(), w, "/m");
    expect(meta).not.toHaveProperty("tare_t");
    expect(meta.payload_t).toBe(w.payload_t);
  });

  it("сцеп назван числом вагонов — чертёж одного вагона, проверка по связке", () => {
    // одиночный вагон полем не назван: это не сцеп
    expect(dxfMetaOf(makePlan({ coupling_wagons: 1 }), coveredWagon, "/m")).not.toHaveProperty("coupling_wagons");
    expect(dxfMetaOf(makePlan({ coupling_wagons: 2 }), coveredWagon, "/m").coupling_wagons).toBe(2);
  });

  it("вагон не загрузился — массовых полей нет, контекст не выдумывается", () => {
    const meta = dxfMetaOf(makePlan(), undefined, "/m");
    expect(meta).not.toHaveProperty("payload_t");
    expect(meta).not.toHaveProperty("tare_t");
  });
});

describe("checklistOf", () => {
  it("ничего не готово: DXF всегда ready, остальные pending", () => {
    const items = checklistOf({ signed: false, compared: false, hasStatus: false });
    expect(items.map((i) => i.status)).toEqual(["pending", "pending", "ready", "pending"]);
    expect(items.map((i) => i.item)).toEqual([
      "Эталонная сверка схем с экспертом",
      "Протокол эксперта",
      "Проверка DXF в САПР",
      "Независимый аудит",
    ]);
    for (const i of items) expect(i.artifact).not.toBe("");
  });

  it("всё закрыто — все пункты ready", () => {
    const items = checklistOf({ signed: true, compared: true, hasStatus: true });
    expect(items.map((i) => i.status)).toEqual(["ready", "ready", "ready", "ready"]);
  });

  it("каждый пункт несёт пункт ТУ и цитату: с редакцией и без неё", () => {
    const withEdition = checklistOf({ signed: false, compared: false, hasStatus: false, edition: "ЦМ-943 изм. 23.10.2017" });
    expect(withEdition[0].norm_point).toContain("гл. 11");
    expect(withEdition[0].citation).toContain("ЦМ-943 изм. 23.10.2017");
    expect(withEdition[0].citation).toContain("гл. 11");
    expect(withEdition[1].norm_point).toContain("гл. 1");
    expect(withEdition[3].norm_point).toContain("весь документ");
    // без редакции цитата всё равно есть: документ + пункт
    const noEdition = checklistOf({ signed: false, compared: false, hasStatus: false });
    expect(noEdition[0].citation).toContain("гл. 11");
    expect(noEdition[0].citation).not.toContain("изм.");
  });
});

describe("statusSnapshotOf", () => {
  it("все источники недоступны — null", () => {
    expect(statusSnapshotOf(undefined, undefined, undefined, undefined)).toBeNull();
  });

  it("каждый источник по отдельности; все вместе", () => {
    expect(statusSnapshotOf(state, undefined, undefined, undefined)).toEqual({
      catalog_models_total: 694,
      revisions_ok: null,
      revisions_date: null,
      passport_gaps_total: null,
      last_audit: null,
    });
    expect(statusSnapshotOf(undefined, revisions, undefined, undefined)?.revisions_ok).toBe(true);
    expect(statusSnapshotOf(undefined, undefined, gaps, undefined)?.passport_gaps_total).toBe(648);
    expect(statusSnapshotOf(undefined, undefined, undefined, auditRow)?.last_audit?.plan_id).toBe("p-42");
    const full = statusSnapshotOf(state, revisions, gaps, auditRow);
    expect(full).toEqual({
      catalog_models_total: 694,
      revisions_ok: true,
      revisions_date: "2026-11-29",
      passport_gaps_total: 648,
      last_audit: auditRow,
    });
  });

  it("revisions без даты прогона — revisions_date null", () => {
    const noDate: RevisionsResponse = { report: { ok: false }, documents: {} };
    expect(statusSnapshotOf(undefined, noDate, undefined, undefined)).toMatchObject({ revisions_ok: false, revisions_date: null });
  });
});

describe("passportGapsSummaryOf", () => {
  it("запрос не удался — null", () => {
    expect(passportGapsSummaryOf(undefined)).toBeNull();
  });

  it("сводка: всего, по полям, модели со списком полей (дубли полей слиты, модели отсортированы)", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: { volume_m3: 2, axes: 1 },
      gaps: [
        { model: "13-9004", fields: ["volume_m3"], requirement: "паспорт", searched: "источники", task: "v150" },
        { model: "11-280", fields: ["axes", "volume_m3"], requirement: "паспорт", searched: "источники", task: "v150" },
        { model: "13-9004", fields: ["volume_m3", "tare_ct_mm"], requirement: "паспорт", searched: "источники", task: "v150" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    expect(s?.total).toBe(3);
    expect(s?.by_field).toEqual({ volume_m3: 2, axes: 1 });
    expect(s?.by_source).toEqual({});
    expect(s?.models).toEqual([
      { model: "11-280", fields: ["axes", "volume_m3"], sources: [], checked_at: null },
      { model: "13-9004", fields: ["volume_m3", "tare_ct_mm"], sources: [], checked_at: null },
    ]);
  });

  it("gaps/by_field не пришли — пустые значения, а не undefined; все главы закрыты", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: undefined as unknown as Record<string, number>, gaps: undefined as unknown as never[], filtered: false });
    expect(s?.total).toBe(0);
    expect(s?.models_total).toBeNull();
    expect(s?.by_field).toEqual({});
    expect(s?.by_source).toEqual({});
    expect(s?.models).toEqual([]);
    // 12 глав + «вне TU» + «прочее», все закрыты полностью; при нулевом остатке
    // порядок глав исходный (сортировка стабильная)
    expect(Object.keys(s?.by_chapter ?? {})).toEqual([...TU_CHAPTERS, NON_TU_BUCKET, OTHER_BUCKET]);
    for (const [key, cov] of Object.entries(s?.by_chapter ?? {})) {
      // пустой реестр (знаменатель 0) — доля закрытых 100
      expect(cov).toEqual({ gaps: 0, fields: [], covered: true, models_remaining: 0, models: [], models_covered: 0, closed_percent: 100, models_with_labels: 0, norm_point: normPointOfChapter(key), citation: chapterCitationOf(key), failure_codes: failureCodesOfChapter(key) });
    }
  });

  it("разбивка по источникам: полные домены в скобках + сокращённые стемы, ссылки известны", () => {
    const resp: PassportGapsResponse = {
      total: 2,
      by_field: {},
      gaps: [
        { model: "19-752-01", fields: ["inner"], requirement: "паспорт", searched: "проверенные источники (agonta.com, vagon.by, myrailway.ru, wiki.nashtransport.ru, pzdt.ru)", task: "1.4/DoD-10" },
        { model: "11-740-03", fields: ["inner"], requirement: "паспорт", searched: "альбоме myrailway; карточке модели vagon; каталогах agonta; таблице garantts", task: "1.4/DoD-10" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    expect(s?.by_source).toEqual({
      "agonta.com": { count: 2, url: "https://agonta.com" },
      "vagon.by": { count: 2, url: "https://vagon.by" },
      "myrailway.ru": { count: 2, url: "https://myrailway.ru" },
      "wiki.nashtransport.ru": { count: 1, url: "https://wiki.nashtransport.ru" },
      "pzdt.ru": { count: 1, url: "https://pzdt.ru" },
      "garantts.ru": { count: 1, url: "https://garantts.ru" },
    });
    expect(s?.models[0].model).toBe("11-740-03");
    expect(s?.models[0].sources.map((x) => x.name)).toEqual(["agonta.com", "vagon.by", "myrailway.ru", "garantts.ru"]);
    expect(s?.models[0].sources.every((x) => x.url !== null)).toBe(true);
    expect(s?.models[1].sources).toHaveLength(5);
  });

  it("сортировка моделей по потенциальной отдаче: известный источник выше, затем больше полей, затем имя", () => {
    const resp: PassportGapsResponse = {
      total: 4,
      by_field: {},
      gaps: [
        // без известного источника, но много полей — ниже любого с известным источником
        { model: "00-000", fields: ["a", "b", "c"], requirement: "паспорт", searched: "неизвестные источники", task: "v150" },
        // известный источник, одно поле
        { model: "22-222", fields: ["a"], requirement: "паспорт", searched: "каталогах agonta", task: "v150" },
        // известный источник, два поля — выше 22-222
        { model: "11-111", fields: ["a", "b"], requirement: "паспорт", searched: "карточке vagon", task: "v150" },
        // известный источник, два поля, имя позже — после 11-111
        { model: "33-333", fields: ["a", "b"], requirement: "паспорт", searched: "альбоме myrailway", task: "v150" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    expect(s?.models.map((m) => m.model)).toEqual(["11-111", "33-333", "22-222", "00-000"]);
    // счётчик по источнику: сколько моделей-меток можно закрыть из него прямо сейчас
    expect(s?.by_source).toEqual({
      "agonta.com": { count: 1, url: "https://agonta.com" },
      "vagon.by": { count: 1, url: "https://vagon.by" },
      "myrailway.ru": { count: 1, url: "https://myrailway.ru" },
    });
  });
});

describe("chapterOfField", () => {
  it("известные поля паспорта привязаны к главам ТУ", () => {
    expect(chapterOfField("inner")).toBe("глава 1");
    expect(chapterOfField("door")).toBe("глава 11");
    expect(chapterOfField("axle_load_t/wheels")).toBe("глава 1");
    expect(chapterOfField("bogie_wheelbase_mm")).toBe("глава 1");
    expect(chapterOfField("tie_down_devices")).toBe("глава 1");
    expect(chapterOfField("boiler_diameter/length")).toBe("глава 1");
    expect(chapterOfField("production_years")).toBe(NON_TU_BUCKET);
  });

  it("неизвестное поле — «общие (прочее)»", () => {
    expect(chapterOfField("что-то-новое")).toBe(OTHER_BUCKET);
    expect(chapterOfField("")).toBe(OTHER_BUCKET);
  });
});

describe("passportGapsSummaryOf — разбивка по главам ТУ", () => {
  it("поля остатка раскладываются по главам: закрытые главы covered=true, остаток — covered=false", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "15-1515", fields: ["boiler_diameter/length"], requirement: "паспорт", searched: "", task: "v168" },
        { model: "19-752-01", fields: ["production_years", "неизвестное-поле"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    const by = s?.by_chapter ?? {};
    // все 12 глав + 2 доп. бакета присутствуют всегда
    expect(Object.keys(by)).toHaveLength(14);
    // без total каталога models_covered считаем среди 3 моделей реестра остатка
    // без total каталога знаменатель процентов — 3 модели реестра остатка
    expect(by["глава 1"]).toEqual({ gaps: 2, fields: ["boiler_diameter/length", "inner"], covered: false, models_remaining: 2, models: [{ model: "11-280", fields: ["inner"], sources: [], checked_at: null }, { model: "15-1515", fields: ["boiler_diameter/length"], sources: [], checked_at: null }], models_covered: 1, closed_percent: 33.3, models_with_labels: 2, norm_point: CHAPTER_NORM_POINT["глава 1"], citation: chapterCitationOf("глава 1"), failure_codes: failureCodesOfChapter("глава 1") });
    expect(by["глава 11"]).toEqual({ gaps: 1, fields: ["door"], covered: false, models_remaining: 1, models: [{ model: "11-280", fields: ["door"], sources: [], checked_at: null }], models_covered: 2, closed_percent: 66.7, models_with_labels: 1, norm_point: CHAPTER_NORM_POINT["глава 11"], citation: chapterCitationOf("глава 11"), failure_codes: failureCodesOfChapter("глава 11") });
    expect(by[NON_TU_BUCKET]).toEqual({ gaps: 1, fields: ["production_years"], covered: false, models_remaining: 1, models: [{ model: "19-752-01", fields: ["production_years"], sources: [], checked_at: null }], models_covered: 2, closed_percent: 66.7, models_with_labels: 1, norm_point: CHAPTER_NORM_POINT[NON_TU_BUCKET], citation: chapterCitationOf(NON_TU_BUCKET), failure_codes: failureCodesOfChapter(NON_TU_BUCKET) });
    expect(by[OTHER_BUCKET]).toEqual({ gaps: 1, fields: ["неизвестное-поле"], covered: false, models_remaining: 1, models: [{ model: "19-752-01", fields: ["неизвестное-поле"], sources: [], checked_at: null }], models_covered: 2, closed_percent: 66.7, models_with_labels: 1, norm_point: CHAPTER_NORM_POINT[OTHER_BUCKET], citation: chapterCitationOf(OTHER_BUCKET), failure_codes: failureCodesOfChapter(OTHER_BUCKET) });
    // главы без остатка закрыты полностью
    expect(by["глава 2"]).toEqual({ gaps: 0, fields: [], covered: true, models_remaining: 0, models: [], models_covered: 3, closed_percent: 100, models_with_labels: 0, norm_point: CHAPTER_NORM_POINT["глава 2"], citation: chapterCitationOf("глава 2"), failure_codes: failureCodesOfChapter("глава 2") });
    expect(by["глава 12"]).toEqual({ gaps: 0, fields: [], covered: true, models_remaining: 0, models: [], models_covered: 3, closed_percent: 100, models_with_labels: 0, norm_point: CHAPTER_NORM_POINT["глава 12"], citation: chapterCitationOf("глава 12"), failure_codes: failureCodesOfChapter("глава 12") });
    expect(Object.values(by).filter((c) => c.covered).length).toBe(10);
  });

  it("с total каталога: по каждой главе сколько моделей закрыто и сколько осталось", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "15-1515", fields: ["boiler_diameter/length"], requirement: "паспорт", searched: "", task: "v168" },
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp, 694);
    expect(s?.models_total).toBe(694);
    const by = s?.by_chapter ?? {};
    // глава 1: осталось 2 модели (11-280, 15-1515), закрыто 694 - 2
    expect(by["глава 1"].models_remaining).toBe(2);
    expect(by["глава 1"].models_covered).toBe(692);
    // глава 11: осталась 1 модель, закрыто 693
    expect(by["глава 11"].models_remaining).toBe(1);
    expect(by["глава 11"].models_covered).toBe(693);
    // закрытая глава: остатка нет, закрыты все 694
    expect(by["глава 7"]).toEqual({ gaps: 0, fields: [], covered: true, models_remaining: 0, models: [], models_covered: 694, closed_percent: 100, models_with_labels: 0, norm_point: CHAPTER_NORM_POINT["глава 7"], citation: chapterCitationOf("глава 7"), failure_codes: failureCodesOfChapter("глава 7") });
    // закрытая глава: models пуст, sources не добавляются
    // одна модель с остатком в двух главах не накручивает models_remaining дважды в главе
    expect(by[NON_TU_BUCKET].models_remaining).toBe(1);
    expect(by[NON_TU_BUCKET].models_covered).toBe(693);
  });

  it("v90: доля закрытых меток по главе в процентах — один знак, округление, нулевой знаменатель = 100", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "15-1515", fields: ["boiler_diameter/length"], requirement: "паспорт", searched: "", task: "v168" },
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    // без total каталога знаменатель — 3 модели реестра остатка
    const by = passportGapsSummaryOf(resp)?.by_chapter ?? {};
    expect(by["глава 1"].closed_percent).toBe(33.3); // закрыта 1 из 3
    expect(by["глава 11"].closed_percent).toBe(66.7); // закрыто 2 из 3
    expect(by["глава 2"].closed_percent).toBe(100); // закрыта полностью
    // с total каталога 694: проценты от 694 моделей
    const byTotal = passportGapsSummaryOf(resp, 694)?.by_chapter ?? {};
    expect(byTotal["глава 1"].closed_percent).toBe(99.7); // 692/694 = 99.711… → 99.7
    expect(byTotal["глава 11"].closed_percent).toBe(99.9); // 693/694 = 99.855… → 99.9
    expect(byTotal["глава 7"].closed_percent).toBe(100); // закрыта полностью
    // нулевой знаменатель (реестр пуст, total нет) — остатка нет, 100
    const empty = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false })?.by_chapter ?? {};
    expect(empty["глава 1"].closed_percent).toBe(100);
    expect(empty[OTHER_BUCKET].closed_percent).toBe(100);
  });

  it("v92: число моделей с метками по главе в абсолютных цифрах рядом с процентом", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "15-1515", fields: ["boiler_diameter/length"], requirement: "паспорт", searched: "", task: "v168" },
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    // без total каталога: глава 1 — 2 модели с метками (33.3% закрыто), глава 11 и «вне TU» — по 1 (66.7%)
    const by = passportGapsSummaryOf(resp)?.by_chapter ?? {};
    expect(by["глава 1"].models_with_labels).toBe(2);
    expect(by["глава 1"].closed_percent).toBe(33.3);
    expect(by["глава 11"].models_with_labels).toBe(1);
    expect(by["глава 11"].closed_percent).toBe(66.7);
    expect(by[NON_TU_BUCKET].models_with_labels).toBe(1);
    expect(by["глава 2"].models_with_labels).toBe(0); // закрыта полностью
    expect(by["глава 2"].closed_percent).toBe(100);
    // с total каталога 694 абсолютные цифры не меняются, меняется только процент
    const byTotal = passportGapsSummaryOf(resp, 694)?.by_chapter ?? {};
    expect(byTotal["глава 1"].models_with_labels).toBe(2);
    expect(byTotal["глава 1"].closed_percent).toBe(99.7);
    expect(byTotal["глава 7"].models_with_labels).toBe(0);
    expect(byTotal["глава 7"].closed_percent).toBe(100);
    // models_with_labels всегда равен числу моделей в списке главы и models_remaining
    for (const cov of Object.values(by)) {
      expect(cov.models_with_labels).toBe(cov.models.length);
      expect(cov.models_with_labels).toBe(cov.models_remaining);
    }
    // пустой реестр — везде 0 рядом с 100
    const empty = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false })?.by_chapter ?? {};
    expect(empty["глава 1"].models_with_labels).toBe(0);
    expect(empty["глава 1"].closed_percent).toBe(100);
  });

  it("v91: общий процент закрытых меток по всему каталогу — один знак, округление, нулевой знаменатель = 100", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "15-1515", fields: ["boiler_diameter/length"], requirement: "паспорт", searched: "", task: "v168" },
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    // без total каталога знаменатель — 3 модели реестра остатка, все с остатком → закрыто 0
    expect(passportGapsSummaryOf(resp)?.closed_percent).toBe(0);
    // с total каталога 694: без остатка 694 - 3 = 691 модель
    expect(passportGapsSummaryOf(resp, 694)?.closed_percent).toBe(99.6); // 691/694 = 99.567… → 99.6
    // округление до одного знака: закрыто 2 из 3 моделей каталога
    const oneGap: PassportGapsResponse = {
      total: 1,
      by_field: {},
      gaps: [{ model: "11-280", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" }],
      filtered: false,
    };
    expect(passportGapsSummaryOf(oneGap, 3)?.closed_percent).toBe(66.7); // 2/3 = 66.66… → 66.7
    // нулевой знаменатель (реестр пуст, total нет) — остатка нет, 100
    expect(passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false })?.closed_percent).toBe(100);
    // пустой реестр при известном каталоге — закрыты все 694 модели
    expect(passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false }, 694)?.closed_percent).toBe(100);
  });

  it("дубли модели в реестре не накручивают счётчик глав дважды", () => {
    const resp: PassportGapsResponse = {
      total: 2,
      by_field: {},
      gaps: [
        { model: "13-9004", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "13-9004", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
      ],
      filtered: false,
    };
    const by = passportGapsSummaryOf(resp)?.by_chapter ?? {};
    expect(by["глава 1"].gaps).toBe(1);
    expect(by["глава 11"].gaps).toBe(1);
    expect(by["глава 1"].fields).toEqual(["inner"]);
    // дубль модели — одна модель осталась в каждой из глав, закрытых 0 (реестр из 1 модели)
    expect(by["глава 1"].models_remaining).toBe(1);
    expect(by["глава 1"].models_covered).toBe(0);
    expect(by["глава 11"].models_remaining).toBe(1);
  });

  it("по каждой главе — список моделей с метками остатка: только поля этой главы, по имени модели", () => {
    const resp: PassportGapsResponse = {
      total: 4,
      by_field: {},
      gaps: [
        // одна модель с остатком в двух главах: в каждой главе видны только её поля этой главы
        { model: "15-1515", fields: ["inner", "door", "boiler_diameter/length"], requirement: "паспорт", searched: "", task: "v168" },
        { model: "11-280", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "13-9004", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    const by = passportGapsSummaryOf(resp)?.by_chapter ?? {};
    // глава 1: две модели, отсортированы по имени; поля модели по алфавиту
    expect(by["глава 1"].models).toEqual([
      { model: "11-280", fields: ["inner"], sources: [], checked_at: null },
      { model: "15-1515", fields: ["boiler_diameter/length", "inner"], sources: [], checked_at: null },
    ]);
    expect(by["глава 1"].models_remaining).toBe(by["глава 1"].models.length);
    // глава 11: модель 15-1515 попала и сюда — только с полем door этой главы
    expect(by["глава 11"].models).toEqual([
      { model: "13-9004", fields: ["door"], sources: [], checked_at: null },
      { model: "15-1515", fields: ["door"], sources: [], checked_at: null },
    ]);
    expect(by[NON_TU_BUCKET].models).toEqual([{ model: "19-752-01", fields: ["production_years"], sources: [], checked_at: null }]);
    // закрытая глава: список пуст, счётчик ему равен
    expect(by["глава 3"].models).toEqual([]);
    expect(by["глава 3"].models_remaining).toBe(0);
  });

  it("в списке моделей по главе у каждой метки — ссылка на первоисточник, где он известен", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        // известные источники: ссылки есть у каждой метки этой модели
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "проверенные источники (agonta.com, vagon.by)", task: "1.4/DoD-10" },
        // известен один источник из сокращённого стема
        { model: "15-1515", fields: ["boiler_diameter/length"], requirement: "паспорт", searched: "альбоме myrailway", task: "v168" },
        // источник неизвестен — ссылок нет
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "какие-то сторонние сайты", task: "v157" },
      ],
      filtered: false,
    };
    const by = passportGapsSummaryOf(resp)?.by_chapter ?? {};
    // глава 1: обе модели со своими ссылками; у 11-280 обе метки главы 1 несут оба источника
    expect(by["глава 1"].models).toEqual([
      {
        model: "11-280",
        fields: ["inner"],
        sources: [
          { name: "agonta.com", url: "https://agonta.com" },
          { name: "vagon.by", url: "https://vagon.by" },
        ],
        checked_at: null,
      },
      { model: "15-1515", fields: ["boiler_diameter/length"], sources: [{ name: "myrailway.ru", url: "https://myrailway.ru" }], checked_at: null },
    ]);
    // глава 11: та же модель 11-280 — ссылка та же, метка главы 11
    expect(by["глава 11"].models).toEqual([
      {
        model: "11-280",
        fields: ["door"],
        sources: [
          { name: "agonta.com", url: "https://agonta.com" },
          { name: "vagon.by", url: "https://vagon.by" },
        ],
        checked_at: null,
      },
    ]);
    // «вне TU»: источник неизвестен — sources пуст, ссылки nowhere
    expect(by[NON_TU_BUCKET].models).toEqual([{ model: "19-752-01", fields: ["production_years"], sources: [], checked_at: null }]);
    // все ссылки в списке по главам — валидные url
    for (const cov of Object.values(by)) {
      for (const m of cov.models) {
        for (const s of m.sources) expect(s.url).toMatch(/^https:\/\//);
      }
    }
  });

  it("v87: в списке моделей с метками по главам — дата последней проверки источника (checked_at)", () => {
    const resp: PassportGapsResponse = {
      total: 4,
      by_field: {},
      gaps: [
        // дата проверки есть: попадает и в список главы, и в общий список моделей
        { model: "11-280", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4/DoD-10", checked: "2026-11-20" },
        // дубль модели с более ранней датой: берётся максимальная
        { model: "11-280", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10", checked: "2026-11-05" },
        // дата null в реестре — как отсутствующая
        { model: "13-9004", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10", checked: null },
        // поля даты нет совсем — checked_at null
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    const by = s?.by_chapter ?? {};
    expect(by["глава 1"].models).toEqual([{ model: "11-280", fields: ["inner"], sources: [], checked_at: "2026-11-20" }]);
    // в главе 11 у 11-280 дата та же (максимум из дублей), у 13-9004 — null;
    // v88: модель без даты (ни разу не проверялась) выше — первой
    expect(by["глава 11"].models).toEqual([
      { model: "13-9004", fields: ["door"], sources: [], checked_at: null },
      { model: "11-280", fields: ["door"], sources: [], checked_at: "2026-11-20" },
    ]);
    expect(by[NON_TU_BUCKET].models).toEqual([{ model: "19-752-01", fields: ["production_years"], sources: [], checked_at: null }]);
    // общий список моделей: дата последней проверки у каждой модели своя
    const byModel = new Map(s?.models.map((m) => [m.model, m.checked_at]));
    expect(byModel).toEqual(new Map([["11-280", "2026-11-20"], ["13-9004", null], ["19-752-01", null]]));
  });

  it("v88: модели с метками отсортированы по давности проверки источника — сначала давно не перепроверенные", () => {
    const resp: PassportGapsResponse = {
      total: 4,
      by_field: {},
      gaps: [
        // недавно проверена — в хвосте
        { model: "11-280", fields: ["inner"], requirement: "паспорт", searched: "", task: "1.4/DoD-10", checked: "2026-11-28" },
        // давно проверена — выше недавно проверенной
        { model: "15-1515", fields: ["door"], requirement: "паспорт", searched: "", task: "v168", checked: "2026-10-01" },
        // дата null (ни разу не проверялась) — в самом начале
        { model: "13-9004", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10", checked: null },
        // без поля даты совсем — как null, при равенстве с 13-9004 — по имени позже
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    // общий список: null-даты первыми (по имени при равенстве), затем по возрастанию даты
    expect(s?.models.map((m) => m.model)).toEqual(["13-9004", "19-752-01", "15-1515", "11-280"]);
    const by = s?.by_chapter ?? {};
    // глава 11: модель без даты первая, затем давно проверенная
    expect(by["глава 11"].models.map((m) => m.model)).toEqual(["13-9004", "15-1515"]);
    // глава 1: одна модель с недавней датой
    expect(by["глава 1"].models).toEqual([{ model: "11-280", fields: ["inner"], sources: [], checked_at: "2026-11-28" }]);
  });

  it("v88: при равной давности проверки в общем списке — прежний порядок по отдаче (источник, поля, имя)", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        // та же дата, что у 22-222, но известный источник и 2 поля — выше
        { model: "11-111", fields: ["a", "b"], requirement: "паспорт", searched: "карточке vagon", task: "v150", checked: "2026-11-01" },
        // та же дата, известный источник, 1 поле
        { model: "22-222", fields: ["a"], requirement: "паспорт", searched: "каталогах agonta", task: "v150", checked: "2026-11-01" },
        // та же дата, источника нет — ниже всех при равной давности
        { model: "00-000", fields: ["a", "b", "c"], requirement: "паспорт", searched: "чужие сайты", task: "v150", checked: "2026-11-01" },
      ],
      filtered: false,
    };
    const s = passportGapsSummaryOf(resp);
    expect(s?.models.map((m) => m.model)).toEqual(["11-111", "22-222", "00-000"]);
  });

  it("сводка попадает в пакет экспертизы целиком", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      manifestUrl: "/m",
      state,
      gaps: {
        total: 1,
        by_field: { door: 1 },
        gaps: [{ model: "11-280", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" }],
        filtered: false,
      },
      history: [],
      compared: false,
    });
    // total каталога из state ушёл в сводку: по главе 11 закрыто 694 - 1
    expect(packet.passport_gaps?.models_total).toBe(694);
    expect(packet.passport_gaps?.by_chapter["глава 11"]).toEqual({
      gaps: 1,
      fields: ["door"],
      covered: false,
      models_remaining: 1,
      models: [{ model: "11-280", fields: ["door"], sources: [], checked_at: null }],
      models_covered: 693,
      closed_percent: 99.9,
      models_with_labels: 1,
      norm_point: CHAPTER_NORM_POINT["глава 11"],
      citation: chapterCitationOf("глава 11"),
      failure_codes: failureCodesOfChapter("глава 11"),
    });
    expect(packet.passport_gaps?.by_chapter["глава 5"]).toEqual({
      gaps: 0,
      fields: [],
      covered: true,
      models_remaining: 0,
      models: [],
      models_covered: 694,
      closed_percent: 100,
      models_with_labels: 0,
      norm_point: CHAPTER_NORM_POINT["глава 5"],
      citation: chapterCitationOf("глава 5"),
      failure_codes: failureCodesOfChapter("глава 5"),
    });
  });

  it("главы в by_chapter отсортированы по остатку: сначала где больше не закрыто", () => {
    const resp: PassportGapsResponse = {
      total: 4,
      by_field: {},
      gaps: [
        // глава 1: 3 незаполненных поля, 2 модели
        { model: "11-280", fields: ["inner", "door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "15-1515", fields: ["boiler_diameter/length", "inner"], requirement: "паспорт", searched: "", task: "v168" },
        // глава 11 и «вне TU»: по 1 полю и по 1 модели — ничья, исходный порядок (глава 11 раньше)
        { model: "13-9004", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "19-752-01", fields: ["production_years"], requirement: "паспорт", searched: "", task: "v157" },
      ],
      filtered: false,
    };
    const keys = Object.keys(passportGapsSummaryOf(resp)?.by_chapter ?? {});
    expect(keys.slice(0, 3)).toEqual(["глава 1", "глава 11", NON_TU_BUCKET]);
    // остальные главы — в исходном порядке после тех, где есть остаток
    expect(keys.slice(3)).toEqual([...TU_CHAPTERS.filter((c) => !["глава 1", "глава 11"].includes(c)), OTHER_BUCKET]);
  });

  it("при равном числе полей остатка выше глава с большим числом моделей остатка", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        // глава 1: 2 поля, но 1 модель
        { model: "11-280", fields: ["inner", "boiler_diameter/length"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        // глава 11: 2 поля, 2 модели — выше главы 1 несмотря на исходный порядок
        { model: "13-9004", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
        { model: "13-9005", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" },
      ],
      filtered: false,
    };
    const keys = Object.keys(passportGapsSummaryOf(resp)?.by_chapter ?? {});
    expect(keys.slice(0, 2)).toEqual(["глава 11", "глава 1"]);
  });

  it("v99: главы в by_chapter отсортированы по проценту закрытия — сначала самые незакрытые", () => {
    const resp: PassportGapsResponse = {
      total: 3,
      by_field: {},
      gaps: [
        // глава 1: одна модель с тремя полями — три поля остатка, но закрыто 2 из 3 (66,7%)
        { model: "60-001", fields: ["inner", "tie_down_devices", "bogie_wheelbase_mm"], requirement: "паспорт", searched: "", task: "v99" },
        // глава 11: две модели по одному полю — два поля остатка, но закрыто только 1 из 3 (33,3%)
        { model: "60-002", fields: ["door"], requirement: "паспорт", searched: "", task: "v99" },
        { model: "60-003", fields: ["door"], requirement: "паспорт", searched: "", task: "v99" },
      ],
      filtered: false,
    };
    const keys = Object.keys(passportGapsSummaryOf(resp)?.by_chapter ?? {});
    // по проценту закрытия глава 11 (33,3%) выше главы 1 (66,7%), хотя полей остатка в ней меньше
    expect(keys.slice(0, 2)).toEqual(["глава 11", "глава 1"]);
    // закрытые главы (100%) — в хвосте сводки
    expect(keys.slice(2).every((k) => k !== "глава 11" && k !== "глава 1")).toBe(true);
    expect(passportGapsSummaryOf(resp)?.by_chapter["глава 11"].closed_percent).toBe(33.3);
    expect(passportGapsSummaryOf(resp)?.by_chapter["глава 1"].closed_percent).toBe(66.7);
  });

  it("v99: при равном проценте закрытия выше глава с большим числом полей остатка", () => {
    const resp: PassportGapsResponse = {
      total: 2,
      by_field: {},
      gaps: [
        // глава 11 и «прочее» — по одной модели остатка каждый (50% закрытия у обеих),
        // но у «прочего» два поля остатка против одного у главы
        { model: "70-001", fields: ["door"], requirement: "паспорт", searched: "", task: "v99" },
        { model: "70-002", fields: ["alpha-field", "beta-field"], requirement: "паспорт", searched: "", task: "v99" },
      ],
      filtered: false,
    };
    const keys = Object.keys(passportGapsSummaryOf(resp)?.by_chapter ?? {});
    // ничья по проценту решается числом полей остатка — «прочее» выше главы
    expect(keys.slice(0, 2)).toEqual([OTHER_BUCKET, "глава 11"]);
    expect(passportGapsSummaryOf(resp)?.by_chapter[OTHER_BUCKET].gaps).toBe(2);
    expect(passportGapsSummaryOf(resp)?.by_chapter["глава 11"].gaps).toBe(1);
    expect(passportGapsSummaryOf(resp)?.by_chapter[OTHER_BUCKET].closed_percent).toBe(
      passportGapsSummaryOf(resp)?.by_chapter["глава 11"].closed_percent,
    );
  });
});

describe("normPointOfChapter", () => {
  it("у каждой главы и бакета есть ссылка на пункт нормы", () => {
    for (const key of [...TU_CHAPTERS, NON_TU_BUCKET, OTHER_BUCKET]) {
      expect(normPointOfChapter(key)).toBe(CHAPTER_NORM_POINT[key]);
      expect(normPointOfChapter(key).length).toBeGreaterThan(0);
    }
    expect(normPointOfChapter("глава 11")).toContain("гл. 11");
    expect(normPointOfChapter(NON_TU_BUCKET)).toContain("РД 32 ЦВ-202");
  });

  it("неизвестная глава — весь документ", () => {
    expect(normPointOfChapter("глава 99")).toBe("ТУ ЦМ-943, весь документ");
    expect(normPointOfChapter("")).toBe("ТУ ЦМ-943, весь документ");
  });
});

describe("chapterCitationOf", () => {
  it("v93: без редакции — сам пункт нормы; с редакцией — документ + редакция + пункт без дубля «ТУ ЦМ-943, »", () => {
    expect(chapterCitationOf("глава 11")).toBe(CHAPTER_NORM_POINT["глава 11"]);
    const c = chapterCitationOf("глава 11", "ЦМ-943 изм. 23.10.2017");
    expect(c).toContain("ЦМ-943 изм. 23.10.2017");
    expect(c).toContain("гл. 11 (крытый вагон)");
    expect(c).not.toContain("ТУ ЦМ-943, гл. 11");
  });

  it("v93: бакет вне TU с редакцией — пометка редакции после пункта РД", () => {
    expect(chapterCitationOf(NON_TU_BUCKET, "ЦМ-943 изм. 23.10.2017")).toBe(
      `${CHAPTER_NORM_POINT[NON_TU_BUCKET]}, ред. ЦМ-943 изм. 23.10.2017`,
    );
  });

  it("v93: неизвестная глава с редакцией — ссылка на весь документ с редакцией", () => {
    const c = chapterCitationOf("глава 99", "изм. 23.10.2017");
    expect(c).toContain("изм. 23.10.2017");
    expect(c).toContain("весь документ");
  });

  it("v93: в сводке по главам citation прямо в строке главы — с редакцией и без, и у закрытой главы тоже", () => {
    const resp: PassportGapsResponse = {
      total: 1,
      by_field: {},
      gaps: [{ model: "11-280", fields: ["door"], requirement: "паспорт", searched: "", task: "1.4/DoD-10" }],
      filtered: false,
    };
    const withEd = passportGapsSummaryOf(resp, null, "ЦМ-943 изм. 23.10.2017")?.by_chapter ?? {};
    expect(withEd["глава 11"].citation).toBe(chapterCitationOf("глава 11", "ЦМ-943 изм. 23.10.2017"));
    expect(withEd["глава 11"].citation).toContain("изм. 23.10.2017");
    const noEd = passportGapsSummaryOf(resp)?.by_chapter ?? {};
    expect(noEd["глава 11"].citation).toBe(CHAPTER_NORM_POINT["глава 11"]);
    expect(noEd["глава 2"].citation).toBe(CHAPTER_NORM_POINT["глава 2"]);
  });
});

describe("maxChecked", () => {
  it("обе даты пусты — null; пустая строка считается отсутствием даты", () => {
    expect(maxChecked(null, null)).toBeNull();
    expect(maxChecked("2026-01-01", null)).toBe("2026-01-01");
    expect(maxChecked(null, "2026-02-02")).toBe("2026-02-02");
    expect(maxChecked("2026-01-01", "")).toBe("2026-01-01");
    expect(maxChecked("", null)).toBeNull();
  });

  it("из двух дат — максимальная (последняя проверка)", () => {
    expect(maxChecked("2026-03-03", "2026-02-02")).toBe("2026-03-03");
    expect(maxChecked("2026-01-01", "2026-03-03")).toBe("2026-03-03");
    expect(maxChecked("2026-03-03", "2026-03-03")).toBe("2026-03-03");
  });
});

describe("compareByCheckedRecency", () => {
  it("v88: без даты — раньше любой даты (ни разу не проверялись — дольше всех)", () => {
    expect(compareByCheckedRecency({ checked_at: null }, { checked_at: "2026-11-28" })).toBeLessThan(0);
    expect(compareByCheckedRecency({ checked_at: "2026-11-28" }, { checked_at: null })).toBeGreaterThan(0);
    expect(compareByCheckedRecency({ checked_at: null }, { checked_at: null })).toBe(0);
  });

  it("v88: даты по возрастанию — раньше проверенная выше; равные даты — 0", () => {
    expect(compareByCheckedRecency({ checked_at: "2026-10-01" }, { checked_at: "2026-11-28" })).toBeLessThan(0);
    expect(compareByCheckedRecency({ checked_at: "2026-11-28" }, { checked_at: "2026-10-01" })).toBeGreaterThan(0);
    expect(compareByCheckedRecency({ checked_at: "2026-11-28" }, { checked_at: "2026-11-28" })).toBe(0);
  });
});

describe("compareByGapFields", () => {
  it("v96: больше незаполненных полей — модель выше (сначала самые незакрытые)", () => {
    const one = { model: "11-280", fields: ["inner"], sources: [], checked_at: null };
    const two = { model: "15-1515", fields: ["inner", "door"], sources: [], checked_at: null };
    expect(compareByGapFields(two, one)).toBeLessThan(0);
    expect(compareByGapFields(one, two)).toBeGreaterThan(0);
    expect(compareByGapFields(two, two)).toBe(0);
  });

  it("v96: равное число полей — по имени модели", () => {
    const a = { model: "11-280", fields: ["inner"], sources: [], checked_at: null };
    const b = { model: "13-9004", fields: ["door"], sources: [], checked_at: null };
    expect(compareByGapFields(a, b)).toBeLessThan(0);
    expect(compareByGapFields(b, a)).toBeGreaterThan(0);
  });
});

describe("gapFieldGroupsOf", () => {
  const entry = (model: string, fields: string[]) => ({ model, fields, sources: [], checked_at: null });

  it("v97: подписи групп по числу незаполненных полей", () => {
    expect(gapFieldGroupLabel(1)).toBe("1 поле");
    expect(gapFieldGroupLabel(2)).toBe("2 поля");
    expect(gapFieldGroupLabel(3)).toBe("3+ поля");
    expect(gapFieldGroupLabel(5)).toBe("3+ поля");
  });

  it("v97: пустой список моделей — групп нет", () => {
    expect(gapFieldGroupsOf([])).toEqual([]);
  });

  it("v97: группы от самых незакрытых к однопольным с количеством; пустых групп нет", () => {
    const models = [
      entry("20-002", ["inner"]),
      entry("20-001", ["inner", "tie_down_devices", "bogie_wheelbase_mm"]),
      entry("20-004", ["door"]),
      entry("20-003", ["inner", "door"]),
    ];
    const groups = gapFieldGroupsOf(models);
    expect(groups.map((g) => [g.label, g.count])).toEqual([
      ["3+ поля", 1],
      ["2 поля", 1],
      ["1 поле", 2],
    ]);
    // внутри группы модели идут по имени (compareByGapFields)
    expect(groups[0].models.map((m) => m.model)).toEqual(["20-001"]);
    expect(groups[1].models.map((m) => m.model)).toEqual(["20-003"]);
    expect(groups[2].models.map((m) => m.model)).toEqual(["20-002", "20-004"]);
    // модель в группе — та же запись реестра: её незаполненные поля сохранены
    expect(groups[0].models[0].fields).toEqual(["inner", "tie_down_devices", "bogie_wheelbase_mm"]);
    // входной список не переупорядочен (группы строятся по копии)
    expect(models.map((m) => m.model)).toEqual(["20-002", "20-001", "20-004", "20-003"]);
  });

  it("v97: только однопольные модели — одна группа «1 поле»", () => {
    const groups = gapFieldGroupsOf([entry("11-280", ["inner"]), entry("15-1515", ["door"])]);
    expect(groups.map((g) => g.label)).toEqual(["1 поле"]);
    expect(groups[0].count).toBe(2);
    expect(groups[0].models.map((m) => m.model)).toEqual(["11-280", "15-1515"]);
  });
});

describe("chapterGapTotalsOf", () => {
  const entry = (model: string, fields: string[]) => ({ model, fields, sources: [], checked_at: null });

  it("v98: счётчик моделей с метками — итог по всем группам главы", () => {
    // три группы (3+/2/1 поля на четыре модели) — итог считает все четыре
    const totals = chapterGapTotalsOf({
      models: [
        entry("20-002", ["inner"]),
        entry("20-001", ["inner", "tie_down_devices", "bogie_wheelbase_mm"]),
        entry("20-004", ["door"]),
        entry("20-003", ["inner", "door"]),
      ],
      closed_percent: 95.2,
    });
    expect(totals.models_with_labels).toBe(4);
    // общий процент закрытия главы — как в сводке by_chapter
    expect(totals.closed_percent).toBe(95.2);
  });

  it("v98: глава без остатка — ноль моделей с метками, процент закрытия из сводки", () => {
    expect(chapterGapTotalsOf({ models: [], closed_percent: 100 })).toEqual({
      models_with_labels: 0,
      closed_percent: 100,
    });
  });
});

describe("compareByChapterClosure", () => {
  // сводка главы нужна только тремя полями-ключами; остальное — нейтральные значения
  const cov = (closed_percent: number, gaps: number, models_remaining: number): ChapterGapCoverage => ({
    closed_percent,
    gaps,
    models_remaining,
    fields: [],
    covered: gaps === 0,
    models: [],
    models_covered: 0,
    models_with_labels: models_remaining,
    norm_point: "",
    citation: "",
    failure_codes: [],
  });

  it("v99: по проценту закрытия — сначала самые незакрытые (меньше закрыто)", () => {
    expect(compareByChapterClosure(cov(33.3, 1, 2), cov(66.7, 3, 1))).toBeLessThan(0);
    expect(compareByChapterClosure(cov(66.7, 3, 1), cov(33.3, 1, 2))).toBeGreaterThan(0);
  });

  it("v99: при равном проценте выше глава с большим числом полей остатка", () => {
    expect(compareByChapterClosure(cov(75, 2, 1), cov(75, 1, 1))).toBeLessThan(0);
    expect(compareByChapterClosure(cov(75, 1, 1), cov(75, 2, 1))).toBeGreaterThan(0);
  });

  it("v99: равный процент и поля — выше глава с большим числом моделей остатка", () => {
    expect(compareByChapterClosure(cov(75, 2, 2), cov(75, 2, 1))).toBeLessThan(0);
    expect(compareByChapterClosure(cov(75, 2, 1), cov(75, 2, 2))).toBeGreaterThan(0);
    // все ключи равны — исходный порядок (сортировка стабильная)
    expect(compareByChapterClosure(cov(75, 2, 1), cov(75, 2, 1))).toBe(0);
  });
});

describe("sourcesOfSearched", () => {
  it("пустая/отсутствующая строка — источников нет", () => {
    expect(sourcesOfSearched(undefined)).toEqual([]);
    expect(sourcesOfSearched("")).toEqual([]);
  });

  it("неизвестные источники не попадают в список", () => {
    expect(sourcesOfSearched("какие-то источники")).toEqual([]);
  });

  it("регистр и полные домены не дублируются", () => {
    const s = sourcesOfSearched("A gonta.com, AGONTA.COM и agonta");
    expect(s).toEqual([{ name: "agonta.com", url: "https://agonta.com" }]);
  });
});

describe("buildExpertisePacket", () => {
  it("собирает пакет: протокол, dxf, срез статуса, сводка истории, чек-лист", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      fallbackEdition: "ЦМ-943 изм. 23.10.2017",
      signature: { expert: "Иванов И.И.", date: "2026-11-29" },
      wagon: coveredWagon,
      manifestUrl: "/v1/plans/p-42/manifest",
      state,
      revisions,
      gaps,
      lastAudit: auditRow,
      history: [historyEntry],
      compared: true,
    });
    expect(packet.packet).toBe("expertise-packet");
    expect(packet.version).toBe(1);
    expect(packet.plan_id).toBe("p-42");
    expect(packet.wagon_id).toBe("11-217");
    expect(typeof packet.exported_at).toBe("string");
    expect(packet.protocol.protocol).toBe("norms-verification");
      // редакция норм одним полем в шапке пакета — документ сверки назван
      expect(packet.norms_edition).toBe("ЦМ-943 изм. 23.10.2017");
    expect(packet.protocol.signature).toEqual({ expert: "Иванов И.И.", date: "2026-11-29" });
    expect(packet.dxf.insunits).toBe("MM");
    expect(packet.project_status?.catalog_models_total).toBe(694);
    expect(packet.passport_gaps?.total).toBe(648);
    expect(packet.passport_gaps?.models_total).toBe(694);
    expect(packet.passport_gaps?.by_field).toEqual({ volume_m3: 10 });
    // остатка нет — все главы закрыты, по каждой закрыты все 694 модели
    expect(packet.passport_gaps?.by_chapter["глава 1"]).toEqual({
      gaps: 0,
      fields: [],
      covered: true,
      models_remaining: 0,
      models: [],
      models_covered: 694,
      closed_percent: 100,
      models_with_labels: 0,
      norm_point: CHAPTER_NORM_POINT["глава 1"],
      citation: chapterCitationOf("глава 1", "ЦМ-943 изм. 23.10.2017"),
      failure_codes: failureCodesOfChapter("глава 1"),
    });
    expect(packet.history_summary.total).toBe(1);
    expect(packet.checklist.map((i) => i.status)).toEqual(["ready", "ready", "ready", "ready"]);
    // цитаты в чек-листе с редакцией из fallbackEdition
    expect(packet.checklist[0].citation).toContain("ЦМ-943 изм. 23.10.2017");
    expect(packet.checklist[0].citation).toContain("гл. 11");
  });

  it("без подписи и данных: чек-лист pending, project_status null, подписи в протоколе нет", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      manifestUrl: "/m",
      history: [],
      compared: false,
    });
    expect(packet.protocol.signature).toBeUndefined();
    expect(packet.project_status).toBeNull();
    expect(packet.passport_gaps).toBeNull();
    expect(packet.dxf.wagon_inner_mm).toBeNull();
    expect(packet.checklist.map((i) => i.status)).toEqual(["pending", "pending", "ready", "pending"]);
    // без второго плана пункт сравнения не называет план — только «нужен второй план»
    expect(packet.checklist[0].note).toBe("нужен второй план для сравнения");
    // без fallbackEdition цитата в чек-листе без редакции, но с пунктом
    expect(packet.checklist[0].citation).toContain("гл. 11");
    expect(packet.checklist[0].citation).not.toContain("изм.");
    expect(packet.history_summary.total).toBe(0);
    // редакции норм из API нет — пакет честно несёт null, а не выдуманную
    expect(packet.norms_edition).toBeNull();
  });

  it("подпись с пустым ФИО — чек-лист «протокол эксперта» pending", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      signature: { expert: "   ", date: "2026-11-29" },
      manifestUrl: "/m",
      history: [],
      compared: false,
    });
    expect(packet.checklist[1].status).toBe("pending");
  });

  it("второй план для сравнения — вывод по главам ТУ в пакете", () => {
    const current = makePlan();
    current.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
    ];
    const other = makePlan({ plan_id: "p-7" });
    other.norms.norms_status = "VIOLATION";
    other.norms.checks = [
      { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
    ];
    const packet = buildExpertisePacket({
      plan: current,
      fallbackEdition: "ЦМ-943 изм. 23.10.2017",
      manifestUrl: "/m",
      history: [],
      compared: true,
      comparePlan: other,
    });
    // «было» — план с нарушением, «стало» — чистый; вердикт сдвинулся к лучшему
    // планы сравнения названы id, причины расхождения — в compare_reasons
    expect(packet.verdict_chapters?.before_plan).toBe("p-7");
    expect(packet.verdict_chapters?.after_plan).toBe(current.plan_id);
    // планы различаются только результатом расчёта — причин в метаданных нет
    expect(packet.compare_reasons).toEqual([]);
    expect(packet.verdict_chapters?.before_verdict).toBe("REJECTED");
    expect(packet.verdict_chapters?.after_verdict).toBe("ACCEPTED");
    expect(packet.verdict_chapters?.shift).toBe("better");
    // главы с изменившимися пунктами — по имени, у каждой проверки свой пункт нормы
    expect(packet.verdict_chapters?.chapters).toEqual([
      {
        chapter: "глава 10",
        checks: [{ check: "CT_HEIGHT", point: "ЦМ-943 гл. 10 п. 10.4.1" }],
      },
      { chapter: "глава 11", checks: [{ check: "gate1", point: "ЦМ-943 гл. 11 п. 11.2" }] },
    ]);
    // сводка по главам ТУ с числом изменившихся проверок в каждой + общий счётчик
    expect(packet.verdict_chapters?.changed_checks).toBe(2);
    expect(packet.verdict_chapters?.by_chapter).toEqual({ "глава 10": 1, "глава 11": 1 });
    // проверки только одного протокола названы — след правки данных норм виден по пакету
    expect(packet.verdict_chapters?.only_before).toEqual([]);
    expect(packet.verdict_chapters?.only_after).toEqual([]);
    // пункт чек-листа «эталонная сверка» называет план сравнения и масштаб правки
    expect(packet.checklist[0].note).toContain("(с планом p-7)");
    expect(packet.checklist[0].note).toContain("изменилось проверок: 2");
    // итоговый счётчик затронутых глав — охват правки по нормам одним числом
    expect(packet.verdict_chapters?.chapters_count).toBe(2);
    expect(packet.checklist[0].note).toContain("затронуто глав ТУ: 2");
    // затронутые проверки, а не только главы — масштаб правки в пунктах норм
    expect(packet.checklist[0].note).toMatch(
      /всего затронутых проверок с учётом новых и исчезнувших пунктов:\s+\d+/,
    );
    // три категории названы числами: появившиеся и исчезнувшие пункты не сливаются
    // с изменившимися — иначе аудитор вычитает их вручную
    expect(packet.checklist[0].note).toMatch(/появилось пунктов:\s+\d+/);
    expect(packet.checklist[0].note).toMatch(/исчезло пунктов:\s+\d+/);
    // сами затронутые проверки, а не только их число: пункт называет, какие
    // пункты норм двигались (здесь — обе изменившиеся проверки), подписями для
    // человека, а не машинными ключами, и с пунктом нормы каждой изменившейся
    // проверки — по пакету видно, какое место документа сдвинулось
    expect(packet.checklist[0].note).toMatch(
      /затронутые проверки: изменились — высота центра тяжести над уровнем головки рельса \(не выше 2300 мм\) \(ЦМ-943 гл\. 10 п\. 10\.4\.1\), размещение и нагрузки/,
    );
    expect(packet.checklist[0].note).not.toContain("CT_HEIGHT");
    // те же затронутые проверки по направлению изменения каждой: что правка
    // улучшила, что ухудшила и что поменялось без последствий для результата —
    // подписи для человека с пунктом нормы
    expect(packet.checklist[0].note).toMatch(
      /затронутые проверки по итогу правки: улучшение — размещение и нагрузки \(ЦМ-943 гл\. 11 п\. 11\.2\)/,
    );
    expect(packet.checklist[0].note).toMatch(
      /без смены результата — высота центра тяжести над уровнем головки рельса \(не выше 2300 мм\) \(ЦМ-943 гл\. 10 п\. 10\.4\.1\)/,
    );
    // рубрика сравнения названа словами в самом пакете: вердикт сверки и его
    // направление — аудит §11 читает пакет без экрана, на экране этой строки
    // недостаточно. Здесь «было» — отклонённый план p-7, «стало» — принятый
    expect(packet.checklist[0].note).toContain("вердикт сверки: отклонена → принята (стало лучше)");
    // та же сводка сравнения одним объектом в пакете: аудит §11 не собирает её
    // по полям verdict_chapters и примечания чек-листа вручную
    expect(packet.compare_summary).not.toBeNull();
    expect(packet.compare_summary?.verdict).toEqual({
      before: "отклонена",
      after: "принята",
      direction: "better",
      direction_label: "стало лучше",
    });
    // затронутые проверки по направлению изменения каждой — подписи для человека
    // с пунктом нормы (фолбэк на «было» сделан в выводе сравнения)
    expect(packet.compare_summary?.affected_checks.better).toHaveLength(1);
    // подпись для человека и пункт нормы — раздельными полями: печатный вид
    // (таблица на экране) и текстовая фраза собираются одной записью
    expect(packet.compare_summary?.affected_checks.better[0].label).not.toContain("_");
    expect(packet.compare_summary?.affected_checks.better[0].point).toBe("ЦМ-943 гл. 11 п. 11.2");
    expect(packet.compare_summary?.affected_checks.same).toHaveLength(1);
    // числа появившихся и исчезнувших пунктов и счётчик затронутых глав — той же
    // сводкой, а не вычитанием из only_before/only_after
    expect(packet.compare_summary?.appeared_points).toBe(0);
    expect(packet.compare_summary?.disappeared_points).toBe(0);
    expect(packet.compare_summary?.affected_chapters).toBe(2);
    // планы сравнения по id, число изменившихся проверок и охват сверки обеих
    // сторон — сводка одним объектом читается без экрана целиком
    expect(packet.compare_summary?.plans).toEqual({ before_plan: "p-7", after_plan: current.plan_id });
    expect(packet.compare_summary?.changed_checks).toBe(2);
    expect(packet.compare_summary?.coverage.before_percent).toBe(50);
    expect(packet.compare_summary?.coverage.after_percent).toBe(100);
    // печатный вид той же сводки готовыми строками и группами — аудит §11 читает
    // пакет без экрана и не собирает вид из полей сам
    expect(packet.compare_print_view).not.toBeNull();
    expect(packet.compare_print_view?.title).toBe("Сводка сравнения протоколов");
    expect(packet.compare_print_view?.verdict_line).toBe("отклонена → принята (стало лучше)");
    expect(packet.compare_print_view?.plans_line).toContain(`Планы сравнения: p-7 → ${current.plan_id}`);
    // числа появившихся и исчезнувших пунктов и счётчик затронутых глав — строкой
    // итога печатного вида
    expect(packet.compare_print_view?.totals_line).toMatch(
      /Появилось пунктов норм: \d+ · исчезло пунктов норм: \d+ · затронуто глав ТУ: \d+/,
    );
    // итоговый процент охвата сверки одной строкой для обоих протоколов
    expect(packet.compare_print_view?.coverage_line).toBe("общий охват сверки: было 50% → стало 100%");
    // итог правки по нормам ОДНОЙ строкой в самом виде: числа пунктов, счётчик
    // затронутых глав и охват сверки обоих протоколов — аудиту не нужно склеивать
    // части самому
    expect(packet.compare_print_view?.summary_line).toBe(
      "Появилось пунктов норм: 0 · исчезло пунктов норм: 0 · затронуто глав ТУ: 2" +
        " · общий охват сверки: было 50% → стало 100%",
    );
    // колонки таблицы затронутых проверок названы в виде по порядку
    expect(packet.compare_print_view?.columns).toEqual(["Направление", "Проверка", "Пункт нормы"]);
    // затронутые проверки сгруппированы по направлению изменения каждой; пустых
    // рубрик в виде нет
    const groups = packet.compare_print_view?.groups ?? [];
    expect(groups.map((g) => g.direction_label)).toEqual(["улучшение", "без смены результата"]);
    const better = groups.find((g) => g.direction_label === "улучшение");
    expect(better?.count).toBe(1);
    expect(better?.rows[0].label).not.toContain("_");
    expect(better?.rows[0].point).toBe("ЦМ-943 гл. 11 п. 11.2");
    // общий охват сверки одной строкой — пункт называет не только масштаб правки,
    // но и то, насколько сверка покрыта в целом
    expect(packet.checklist[0].note).toContain("общий охват сверки:");
    // охват назван для обоих протоколов: без стороны «было» непонятно, вырос он
    // после правки или упал
    expect(packet.checklist[0].note).toMatch(/общий охват сверки: было\s+\d+(?:,\d+)?\s*%\s*→\s*стало\s+\d+(?:,\d+)?\s*%/);
  });

  it("сводка охвата по главам уходит в пакет §11 — число проверок, закрытых и процент", () => {
    // машинный пакет несёт ту же сводку, что и экран: по каждой главе — число
    // проверок, число закрытых и процент охвата
    const current = makePlan();
    current.norms.checks = [
      { name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2100, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" },
      { name: "CT_LONG", status: "FAILED", norm_point: "ЦМ-943 гл. 10 п. 10.4.2" },
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
    ];
    const other = makePlan({ plan_id: "p-7" });
    other.norms.checks = [{ name: "CT_HEIGHT", status: "ПРОВЕРЕНО", value_mm: 2400, norm_point: "ЦМ-943 гл. 10 п. 10.4.1" }];
    const packet = buildExpertisePacket({
      plan:
current,
manifestUrl:
"/m",
history:
[],
compared:
true,
comparePlan:
other,
    });
    expect((packet as unknown as { verdict_chapters?: { chapter_coverage?: unknown } }).verdict_chapters?.chapter_coverage).toEqual([
      { chapter:"глава 10", checks: 2, closed: 1, not_applicable: 0, percent: 50 },
      { chapter:"глава 11", checks: 1, closed: 1, not_applicable: 0, percent: 100 },
    ]);
    // вторая сторона сравнения — охват по главам протокола «было»
    expect((packet as unknown as { verdict_chapters?: { chapter_coverage_before?: unknown } }).verdict_chapters?.chapter_coverage_before).toEqual([
      { chapter: "глава 10", checks: 1, closed: 1, not_applicable: 0, percent: 100 },
    ]);
    // итог охвата по всем главам — суммы и тот же процент без неприменимых
    expect((packet as unknown as { verdict_chapters?: { coverage_total?: unknown } }).verdict_chapters?.coverage_total).toEqual({
      checks: 3, closed: 2, not_applicable: 0, percent: 66.7,
    });
    // итог назван и для «было» — вторая сторона сравнения уходит в пакет
    expect((packet as unknown as { verdict_chapters?: { coverage_total_before?: unknown } }).verdict_chapters?.coverage_total_before).toEqual({
      checks: 1, closed: 1, not_applicable: 0, percent: 100,
    });
  });

  it("пункт только одного протокола — своя глава в сводке пакета и полный счётчик", () => {
    // пункт исчез или добавился данными норм: среди изменившихся строк diff его нет,
    // но содержание норм по его главе менялось — сводка по главам обязана это named
    const current = makePlan();
    current.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "fresh", status: "PASSED", norm_point: "ЦМ-943 гл. 2 п. 2.1" },
    ];
    const other = makePlan({ plan_id: "p-7" });
    other.norms.checks = [
      { name: "gate1", status: "FAILED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "gone", status: "PASSED", norm_point: "ЦМ-943 гл. 1 п. 1.1" },
    ];
    const packet = buildExpertisePacket({
      plan:
current,
manifestUrl:
"/m",
history:
[],
compared:
true,
comparePlan:
other,
    });
    // главы с появившимся/исчезнувшим пунктом названы отдельно, с пометкой
    expect((packet as unknown as { verdict_chapters?: { one_sided_chapters?: unknown } }).verdict_chapters?.one_sided_chapters).toEqual([
      { chapter:"глава 1", checks:[{ check:"gone", point:"ЦМ-943 гл. 1 п. 1.1", change:"removed" }] },
      { chapter:"глава 2", checks:[{ check:"fresh", point:"ЦМ-943 гл. 2 п. 2.1", change:"added" }] },
    ]);
    // полный охват: три главы затронуты (изменившаяся + две односоставные)
    expect((packet as unknown as { verdict_chapters?: { affected_chapters_count?: number } }).verdict_chapters?.affected_chapters_count).toBe(3);
    // сводка полного охвата называет все три главы с числом затронутых пунктов —
    // по ней аудитор видит охват, не складывая by_chapter с one_sided_chapters
    expect((packet as unknown as { verdict_chapters?: { affected_by_chapter?: Record<string, number> } }).verdict_chapters?.affected_by_chapter).toEqual({
      "глава 1": 1,
      "глава 2": 1,
      "глава 11": 1,
    });
    expect((packet as unknown as { verdict_chapters?: { affected_checks_count?: number } }).verdict_chapters?.affected_checks_count).toBe(3);
    // процент охвата по главам: сколько затронуто от всех проверок главы — три
    // пункта из трёх и три из сорока выглядят в перечне одинаково
    expect((packet as unknown as { verdict_chapters?: { affected_chapter_share?: Record<string, unknown> } }).verdict_chapters?.affected_chapter_share).toEqual({
      "глава 1": { affected: 1, total: 1, percent: 100 },
      "глава 2": { affected: 1, total: 1, percent: 100 },
      "глава 11": { affected: 1, total: 1, percent: 100 },
    });
    // чек-лист называет и его
    expect(packet.checklist[0].note).toContain("всего затронутых глав с учётом новых и исчезнувших пунктов: 3");
  });

  it("проверка только в одном плане — пакет называет её в only_before/only_after", () => {
    const current = makePlan();
    current.norms.checks = [{ name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" }];
    const other = makePlan({ plan_id: "p-7" });
    other.norms.checks = [
      { name: "gate1", status: "PASSED", norm_point: "ЦМ-943 гл. 11 п. 11.2" },
      { name: "gone", status: "PASSED", norm_point: "ЦМ-943 гл. 1 п. 1.1" },
    ];
    const packet = buildExpertisePacket({
      plan: current,
      manifestUrl: "/m",
      history: [],
      compared: true,
      comparePlan: other,
    });
    // «gone» была только в старом протоколе — изменившихся строк нет, но пакет её назвал
    expect(packet.verdict_chapters?.changed_checks).toBe(0);
    expect(packet.verdict_chapters?.only_before).toEqual(["gone"]);
    expect(packet.verdict_chapters?.only_after).toEqual([]);
  });

  it("неполное размещение и сцеп названы в протоколе пакета (v126)", () => {
    // аудитор видел только вердикт «принята с замечаниями» без списка остатка,
    // а у длинномера — без числа вагонов сцепа: контекст сверки терялся
    const current = makePlan();
    current.unplaced = [
      { type_id: "box-600x400x400", quantity: 5, reason: "не вместилось" },
      { type_id: "box-1200x800x600", quantity: 2 },
    ];
    current.coupling_wagons = 2;
    const packet = buildExpertisePacket({
      plan: current,
      manifestUrl: "/m",
      history: [],
      compared: false,
    });
    expect(packet.protocol.unplaced).toEqual([
      { type_id: "box-600x400x400", quantity: 5, reason: "не вместилось" },
      { type_id: "box-1200x800x600", quantity: 2 },
    ]);
    expect(packet.protocol.coupling_wagons).toBe(2);
  });

  it("полное размещение на одиночном вагоне — unplaced пуст, сцепа в протоколе нет", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      manifestUrl: "/m",
      history: [],
      compared: false,
    });
    expect(packet.protocol.unplaced).toEqual([]);
    expect(packet.protocol.coupling_wagons).toBeUndefined();
  });

  it("чек-лист без сравнения масштаб правки не называет — только «нужен второй план»", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      manifestUrl: "/m",
      history: [],
      compared: false,
    });
    expect(packet.checklist[0].note).toBe("нужен второй план для сравнения");
    expect(packet.checklist[0].note).not.toContain("изменилось проверок");
  });

  it("сравнение без изменившихся проверок — масштаб назван нулём, а не опущен", () => {
    // идентичные протоколы: пункт сверки обязан сказать «изменилось проверок: 0»,
    // иначе по пакету не отличить «не сравнивали» от «сравнили и ничего не сдвинулось»
    const current = makePlan();
    const other = makePlan({ plan_id: "p-7" });
    const packet = buildExpertisePacket({
      plan: current,
      manifestUrl: "/m",
      history: [],
      compared: true,
      comparePlan: other,
    });
    expect(packet.verdict_chapters?.changed_checks).toBe(0);
    // и глав тоже ноль — по пакету видно, что сравнивали, но ничего не сдвинулось
    expect(packet.verdict_chapters?.chapters_count).toBe(0);
    expect(packet.checklist[0].note).toContain("изменилось проверок: 0");
    expect(packet.checklist[0].note).toContain("затронуто глав ТУ: 0");
  });

  it("без второго плана сравнение в пакет не идёт — verdict_chapters, compare_reasons и сводка null", () => {
    const packet = buildExpertisePacket({
      plan: makePlan(),
      manifestUrl: "/m",
      history: [],
      compared: false,
    });
    expect(packet.verdict_chapters).toBeNull();
    expect(packet.compare_reasons).toBeNull();
    // сводка сравнения — той же парой планов: без второго плана её нет, иначе
    // аудит прочитал бы пустую сводку как факт отсутствия расхождений
    expect(packet.compare_summary).toBeNull();
    // печатный вид живёт той же парой планов — без второго плана его тоже нет
    expect(packet.compare_print_view).toBeNull();
  });

  it("причины расхождения протоколов называют правку плана (сид, вход, нормы)", () => {
    const current = makePlan();
    current.versions = { seed: 2, input_hash: "bbb", norms: "ред. 2" };
    const other = makePlan({ plan_id: "p-7" });
    other.versions = { seed: 1, input_hash: "aaa", norms: "ред. 1" };
    const packet = buildExpertisePacket({
      plan: current,
      manifestUrl: "/m",
      history: [],
      compared: true,
      comparePlan: other,
    });
    expect(packet.compare_reasons?.map((r) => r.field)).toEqual(["seed", "input_hash", "norms"]);
    expect(packet.compare_reasons?.[0]).toEqual({
      field: "seed",
      label: "другой сид расчёта",
      before: "1",
      after: "2",
    });
  });
});

describe("packetFileName", () => {
  it("имя файла пакета с plan_id", () => {
    expect(packetFileName("p-42")).toBe("пакет-экспертизы-p-42.json");
  });
});

describe("коды отказа сервера по главам ТУ (v100)", () => {
  it("failureCodeChapter: код главы — её ключ сводки, неизвестный код — «общие (прочее)»", () => {
    expect(failureCodeChapter("ЗАЗОР_МЕЖДУ_ШТАБЕЛЯМИ")).toBe("глава 2");
    expect(failureCodeChapter("КРЕПЛЕНИЕ_КОНТЕЙНЕРОВ_НЕ_ПО_ГЛ_9")).toBe("глава 9");
    expect(failureCodeChapter("МЕСТО_ЗАБЛОКИРОВАНО")).toBe("глава 11");
    // наливные и предрасчёт главой ЦМ-943 не покрыты, срок службы — вне TU
    expect(failureCodeChapter("ПЕРЕЛИВ_ЦИСТЕРНЫ")).toBe(OTHER_BUCKET);
    expect(failureCodeChapter("NO_PLAN")).toBe(OTHER_BUCKET);
    expect(failureCodeChapter("СРОК_СЛУЖБЫ_ИСТЁК")).toBe(NON_TU_BUCKET);
    // код вне словаря глав не молча теряется — уходит в «общие (прочее)»
    expect(failureCodeChapter("НОВЫЙ_КОД_СЕРВЕРА")).toBe(OTHER_BUCKET);
  });

  it("failureCodesOfChapter: коды главы с подписями из словаря панели, по алфавиту кода", () => {
    const codes = failureCodesOfChapter("глава 2");
    const names = codes.map((c) => c.code);
    expect(names).toEqual([...names].sort());
    // лесоматериалы гл. 2: зазор между штабелями и порядок штабелей — свои коды
    expect(names).toContain("ЗАЗОР_МЕЖДУ_ШТАБЕЛЯМИ");
    expect(names).toContain("ПОРЯДОК_ШТАБЕЛЕЙ_НЕ_ПО_ГЛ_2");
    // подпись человекочитаемая — из общего словаря панели, а не сырой код
    const gap = codes.find((c) => c.code === "ЗАЗОР_МЕЖДУ_ШТАБЕЛЯМИ");
    expect(gap?.text).toContain("Зазор между штабелями");
    // код другой главы в список гл. 2 не попадает
    expect(names).not.toContain("МАССЫ_КОНТЕЙНЕРОВ_РАЗЛИЧАЮТСЯ");
  });

  it("сводка by_chapter: у каждой главы — её коды отказа с подписями", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // контейнеры на открытом ПС — отказы по норме гл.
    for (const code of ["ЗАЗОР_МЕЖДУ_КОНТЕЙНЕРАМИ", "КРЕПЛЕНИЕ_КОНТЕЙНЕРОВ_НЕ_ПО_ГЛ_9", "МАССЫ_КОНТЕЙНЕРОВ_РАЗЛИЧАЮТСЯ"]) {
      expect(s?.by_chapter["глава 9"].failure_codes.map((c) => c.code)).toContain(code);
      // подпись каждого кода — непустой текст из словаря панели
      const entry = s?.by_chapter["глава 9"].failure_codes.find((c) => c.code === code);
      expect(entry?.text.trim()).not.toBe("");
      // подпись совпадает со словарем панели, а не выдумана в пакете
      expect(entry?.text).toBe(FAILURE_TEXT[code]);
    }
    // дверной проём крытого вагона — отказ по норме гл.
    expect(s?.by_chapter["глава 11"].failure_codes.map((c) => c.code)).toContain("МЕСТО_ЗАБЛОКИРОВАНО");
    // срок службы вагона — вне глав ЦМ-943, в бакете «вне TU»
    expect(s?.by_chapter[NON_TU_BUCKET].failure_codes.map((c) => c.code)).toContain("СРОК_СЛУЖБЫ_ИСТЁК");
    // наливные грузы главой не покрыты — «общие (прочее)»
    expect(s?.by_chapter[OTHER_BUCKET].failure_codes.map((c) => c.code)).toContain("ПЕРЕЛИВ_ЦИСТЕРНЫ");
    // закрытая глава (остатка нет) — список возможных отказов всё равно есть
    expect(s?.by_chapter["глава 2"].covered).toBe(true);
    expect(s?.by_chapter["глава 2"].failure_codes.length).toBeGreaterThan(0);
    // у всех глав сводки коды отсортированы по алфавиту и подписаны словарём панели
    for (const cov of Object.values(s?.by_chapter ?? {})) {
      const names = cov.failure_codes.map((f) => f.code);
      expect(names).toEqual([...names].sort());
      for (const f of cov.failure_codes) expect(f.text).toBe(FAILURE_TEXT[f.code]);
    }
  });

  it("v101: chaptersByFailureCode без запроса — сводка по главам без изменений", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // пустой запрос (и одни пробелы) — та же сводка со всеми 14 ключами
    expect(chaptersByFailureCode(s!.by_chapter, "")).toBe(s!.by_chapter);
    expect(Object.keys(chaptersByFailureCode(s!.by_chapter, "   "))).toHaveLength(14);
  });

  it("v101: chaptersByFailureCode по коду отказа — только главы, где он возможен", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // дверной проём проверяется только нормой гл. 11; регистр запроса не важен
    expect(Object.keys(chaptersByFailureCode(s!.by_chapter, "МЕСТО_ЗАБЛОКИРОВАНО"))).toEqual(["глава 11"]);
    expect(Object.keys(chaptersByFailureCode(s!.by_chapter, "место_заблокировано"))).toEqual(["глава 11"]);
    // наливные грузы главой не покрыты — остаётся бакет «общие (прочее)»
    expect(Object.keys(chaptersByFailureCode(s!.by_chapter, "ПЕРЕЛИВ_ЦИСТЕРНЫ"))).toEqual([OTHER_BUCKET]);
    // срок службы вагона — вне глав ЦМ-943
    expect(Object.keys(chaptersByFailureCode(s!.by_chapter, "СРОК_СЛУЖБЫ_ИСТЁК"))).toEqual([NON_TU_BUCKET]);
    // глава осталась своей: счётчики и коды отказа не потерялись
    const shown = chaptersByFailureCode(s!.by_chapter, "МЕСТО_ЗАБЛОКИРОВАНО");
    expect(shown["глава 11"]).toBe(s!.by_chapter["глава 11"]);
  });

  it("v101: chaptersByFailureCode по подписи отказа — главы с таким отказом", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // подпись из словаря панели находит свою главу (поиск не только по коду)
    const shown = Object.keys(chaptersByFailureCode(s!.by_chapter, "Зазор между штабелями"));
    expect(shown).toEqual(["глава 2"]);
    // общая по смыслу подпись собирает все главы, где такой отказ возможен
    const wind = Object.keys(chaptersByFailureCode(s!.by_chapter, "наветренная поверхность"));
    expect(wind.length).toBeGreaterThan(1);
    expect(wind).toContain("глава 6");
    expect(wind).toContain("глава 7");
  });

  it("v101: chaptersByFailureCode по запросу вне словаря сервера — глав не остаётся", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    expect(chaptersByFailureCode(s!.by_chapter, "такого отказа нет")).toEqual({});
  });

  it("v102: failureCodeFilterCounts без запроса — остались все главы сводки", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // пустой запрос и одни пробелы фильтром не считаются — все 14 ключей сводки
    expect(failureCodeFilterCounts(s!.by_chapter, "")).toEqual({ remaining: 14, total: 14 });
    expect(failureCodeFilterCounts(s!.by_chapter, "   ")).toEqual({ remaining: 14, total: 14 });
  });

  it("v102: failureCodeFilterCounts по коду отказа — сколько глав отсечения оставило", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // отказ одной главы — из всех ключей сводки остаётся один
    expect(failureCodeFilterCounts(s!.by_chapter, "МЕСТО_ЗАБЛОКИРОВАНО")).toEqual({ remaining: 1, total: 14 });
    // регистр запроса на счётчик не влияет
    expect(failureCodeFilterCounts(s!.by_chapter, "место_заблокировано")).toEqual({ remaining: 1, total: 14 });
    // наливные грузы главой не покрыты — остаётся бакет «общие (прочее)»
    expect(failureCodeFilterCounts(s!.by_chapter, "ПЕРЕЛИВ_ЦИСТЕРНЫ")).toEqual({ remaining: 1, total: 14 });
    // срок службы вагона вне глав ЦМ-943 — бакет «вне TU»
    expect(failureCodeFilterCounts(s!.by_chapter, "СРОК_СЛУЖБЫ_ИСТЁК")).toEqual({ remaining: 1, total: 14 });
  });

  it("v102: failureCodeFilterCounts по подписи отказа — счётчик совпадает со списком глав", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // подпись из словаря панели собирает несколько глав — счётчик равен их числу
    const wind = failureCodeFilterCounts(s!.by_chapter, "наветренная поверхность");
    expect(wind.remaining).toBe(Object.keys(chaptersByFailureCode(s!.by_chapter, "наветренная поверхность")).length);
    expect(wind.remaining).toBeGreaterThan(1);
    expect(wind.total).toBe(14);
    // подпись одного отказа — своя глава
    expect(failureCodeFilterCounts(s!.by_chapter, "Зазор между штабелями")).toEqual({ remaining: 1, total: 14 });
  });

  it("v102: failureCodeFilterCounts по запросу вне словаря сервера — глав не остаётся", () => {
    const s = passportGapsSummaryOf({ total: 0, by_field: {}, gaps: [], filtered: false });
    // ни одной главы не прошла фильтр — счётчик остатка нулевой при живом общем числе
    expect(failureCodeFilterCounts(s!.by_chapter, "такого отказа нет")).toEqual({ remaining: 0, total: 14 });
  });

  it("сторож: каждый код FAILURE_TEXT имеет главу в сводке by_chapter", () => {
    // новый код сервера без главы и устаревшая запись удалённого кода — падение теста
    expect(Object.keys(FAILURE_CODE_CHAPTER).sort()).toEqual(Object.keys(FAILURE_TEXT).sort());
    // все значения — существующие ключи сводки by_chapter
    const buckets = new Set([...TU_CHAPTERS, NON_TU_BUCKET, OTHER_BUCKET]);
    for (const [code, chapter] of Object.entries(FAILURE_CODE_CHAPTER)) {
      expect(buckets.has(chapter), `${code} → ${chapter}`).toBe(true);
    }
  });
});
