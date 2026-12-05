// Пакет экспертизы §11 одним машиночитаемым файлом: протокол сверки с подписью,
// метаданные DXF для проверки в САПР, срез состояния проекта и чек-лист открытых
// пунктов экспертизы (roadmap-v2 §3.4 п. 3). Эксперт/аудитор получает один JSON.
import type { CatalogState, PassportGapsResponse, Plan, RevisionsResponse, WagonInfo } from "../api/types";
import { FAILURE_TEXT } from "../components/reasons";
import {
  affectedCheckGroups,
  affectedChecksPhrase,
  affectedChecksShiftsPhrase,
  buildProtocol,
  citationText,
  explainProtocols,
  summarizeHistory,
  verdictChaptersOf,
  VERDICT_LABEL,
  VERDICT_SHIFT_LABEL,
  type ExpertSignature,
  type HistorySummary,
  type PlanReason,
  type ProtocolReport,
  type SignedProtocolEntry,
  type AffectedCheckGroups,
  type AffectedCheckEntry,
  type AffectedCheckShifts,
  type TrendDirection,
  type VerdictChapterReport,
} from "./normsChecks";

/** Строка аудит-трейла: факт последнего прогона гейтов в срезе состояния проекта. */
export interface AuditRowLite {
  plan_id: string;
  wagon_id: string;
  created: string;
  result_status: string;
}

/** Метаданные DXF для проверки чертежа в САПР (те же поля, что на экране выгрузки). */
export interface DxfMeta {
  units: "мм";
  /** $INSUNITS в заголовке DXF. */
  insunits: "MM";
  wagon_inner_mm: { length: number; width: number; height?: number } | null;
  door: { width: number; height: number | null; position: string } | null;
  place_numbers: number[];
  plan_ref: string;
  manifest_url: string;
  /** Грузоподъёмность и тара модели, т — массовые подписи чертежа сверяются с ними. */
  payload_t?: number;
  tare_t?: number;
  /** Число вагонов сцепа (длинномер): чертёж одного вагона, а проверка — по всей связке. */
  coupling_wagons?: number;
}

/** Номера мест погрузки по порядку — для сверки слоёв DXF с планом. */
export function placeNumbersOf(plan: Plan): number[] {
  return plan.placed.map((p) => p.index).sort((a, b) => a - b);
}

/** Метаданные DXF из плана и карточки вагона; wagon не загрузился — габариты null. */
export function dxfMetaOf(plan: Plan, wagon: WagonInfo | undefined, manifestUrl: string): DxfMeta {
  const inner = wagon?.inner;
  return {
    units: "мм",
    insunits: "MM",
    wagon_inner_mm: inner
      ? { length: inner.length, width: inner.width, ...(inner.height !== undefined ? { height: inner.height } : {}) }
      : null,
    door: wagon?.door ? { width: wagon.door.width, height: wagon.door.height, position: wagon.door.position } : null,
    place_numbers: placeNumbersOf(plan),
    plan_ref: plan.plan_id,
    manifest_url: manifestUrl,
    // массовые подписи чертежа сверяются с паспортом модели — без них проверка
    // в САПР остаётся без точки отсчёта по массе
    ...(wagon?.payload_t !== undefined ? { payload_t: wagon.payload_t } : {}),
    ...(wagon?.tare_t !== undefined ? { tare_t: wagon.tare_t } : {}),
    // сцеп назван числом вагонов чертёж одного вагона, а проверка — по связке
    ...(plan.coupling_wagons && plan.coupling_wagons > 1 ? { coupling_wagons: plan.coupling_wagons } : {}),
  };
}

// --- Чек-лист открытых пунктов экспертизы §11: чем покрыт каждый пункт ---

export type ChecklistStatus = "ready" | "pending";

export interface ChecklistItem {
  /** Пункт экспертизы §11 плана. */
  item: string;
  /** Артефакт, которым пункт закрывается. */
  artifact: string;
  status: ChecklistStatus;
  note: string;
  /** Пункт ТУ ЦМ-943, к которому относится пункт экспертизы (глава — из плана §11). */
  norm_point: string;
  /** Готовая цитата на первоисточник: документ + редакция + пункт. */
  citation: string;
}

export interface ChecklistInput {
  /** Протокол подписан (ФИО эксперта введено). */
  signed: boolean;
  /** Есть сравнение протоколов с другим планом. */
  compared: boolean;
  /** Срез состояния проекта из API доступен. */
  hasStatus: boolean;
  /** Редакция ТУ ЦМ-943 из /v1/norms/revisions — для цитат в чек-листе. */
  edition?: string;
  /** План, с которым сравнили (id) — пункт «эталонная сверка» называет его в пакете. */
  comparePlanId?: string;
  /** Сколько проверок изменилось между протоколами — пункт сверки называет масштаб. */
  changedChecks?: number;
  /** Итого затронутых глав ТУ среди изменившихся пунктов. */
  chaptersCount?: number;
  /** Итого затронутых глав ТУ любыми изменениями (с учётом появившихся/исчезнувших
   *  пунктов) — полный охват правки по нормам. */
  affectedChaptersCount?: number;
  /** Итого затронутых проверок любыми изменениями (изменившиеся + появившиеся и
   *  исчезнувшие): пункт сверки называет масштаб правки в пунктах норм, а не только
   *  в главах. */
  affectedChecksCount?: number;
  /** Затронутые проверки по категориям изменений с подписями для человека —
   *  пункт сверки называет сами проверки, а не только их число и главы, и говорит,
   *  какой пункт сдвинулся, а какой добавился данными норм. */
  affectedCheckGroups?: AffectedCheckGroups;
  /** Затронутые проверки по направлению изменения каждой (улучшение, ухудшение,
   *  изменение без смены результата) — подписи для человека с пунктом нормы:
   *  по пакету видно, что правка улучшила, а что сломала. */
  affectedCheckShifts?: AffectedCheckShifts;
  /** Вердикт сверки двух протоколов и его направление словами: пункт называет
   *  рубрику сравнения (улучшение вердикта / ухудшение / без смены), а аудит
   *  читает пакет без экрана — на экране этой строки недостаточно. */
  verdictShift?: { before: string; after: string; direction: TrendDirection };
  /** Сколько пунктов норм появилось в данных сервера (есть только в «стало») —
   *  раздельный счётчик: без него appeared/disappeared сливаются в один итог и
   *  аудитор вычитает категории вручную. */
  appearedChecksCount?: number;
  /** Сколько пунктов норм исчезло из данных сервера (есть только в «было»). */
  disappearedChecksCount?: number;
  /** Общий процент охвата сверки по всем главам без неприменимых правил — пункт
   *  «эталонная сверка» называет его одной строкой, как экран и пакет. */
  coveragePercent?: number | null;
  /** Общий процент охвата сверки протокола «было» — вторая сторона сравнения:
   *  без неё пункт называет охват только «стало» и не показывает динамику. */
  coveragePercentBefore?: number | null;
}

/** Пункты ТУ ЦМ-943 для открытых пунктов экспертизы §11 плана (задачи 1.7, 2.3/2.6, 5.2, 7.x). */
const CHECKLIST_NORM_POINTS = [
  "гл. 11 (типовые схемы размещения и крепления грузов в крытых вагонах)",
  "гл. 1 (общие требования к размещению и креплению грузов)",
  "гл. 1 (габаритные размеры груза и вагона при размещении)",
  "весь документ (все главы)",
] as const;

/** Чек-лист четырёх открытых пунктов экспертизы §11: состояние покрытия + цитата на
 *  первоисточник (пункт ТУ + редакция) в каждом пункте, чтобы эксперт начал с готового списка. */
export function checklistOf(input: ChecklistInput): ChecklistItem[] {
  const items: Omit<ChecklistItem, "norm_point" | "citation">[] = [
    {
      item: "Эталонная сверка схем с экспертом",
      artifact: "сравнение протоколов двух планов (diff по проверкам)",
      status: input.compared ? "ready" : "pending",
      note: input.compared
        ? `diff и вывод по главам ТУ построены на экране` +
          (input.comparePlanId ? ` (с планом ${input.comparePlanId})` : "") +
          // масштаб правки числом: по пакету видно, сравнивались ли один пункт или десять
          (input.changedChecks !== undefined ? `, изменилось проверок: ${input.changedChecks}` : "") +
          // три категории названы числами: появившиеся и исчезнувшие пункты не
          // сливаются с изменившимися — иначе их вычитают вручную
          (input.appearedChecksCount !== undefined
            ? `, появилось пунктов: ${input.appearedChecksCount}`
            : "") +
          (input.disappearedChecksCount !== undefined
            ? `, исчезло пунктов: ${input.disappearedChecksCount}`
            : "") +
          // итоговый счётчик затронутых глав — охват правки по нормам одним числом
          (input.chaptersCount !== undefined ? `, затронуто глав ТУ: ${input.chaptersCount}` : "") +
          // полный охват: главы с появившимися/исчезнувшими пунктами тоже затронуты
          (input.affectedChaptersCount !== undefined
            ? `, всего затронутых глав с учётом новых и исчезнувших пунктов: ${input.affectedChaptersCount}`
            : "") +
          // затронутые проверки, а не только главы: по пакету видно, сколько
          // пунктов норм двигалось в целом
          (input.affectedChecksCount !== undefined
            ? `, всего затронутых проверок с учётом новых и исчезнувших пунктов: ${input.affectedChecksCount}`
            : "") +
          // сами затронутые проверки по категориям: по пакету видно, какие
          // пункты норм сдвинулись, а какие добавились или исчезли из данных
          // тот же текст, что и на экране сверки: затронутые проверки подписями
          // для человека, с пунктом нормы каждой изменившейся проверки
          (input.affectedCheckGroups ? `, ${affectedChecksPhrase(input.affectedCheckGroups)}` : "") +
          // те же проверки по направлению изменения каждой: что правка улучшила,
          // что ухудшила и что поменялось без последствий для результата
          (input.affectedCheckShifts ? `, ${affectedChecksShiftsPhrase(input.affectedCheckShifts)}` : "") +
          // вердикт сверки и его направление словами: рубрика сравнения названа в
          // пакете, а не только на экране — аудит §11 читает пакет сам
          (input.verdictShift
            ? `, вердикт сверки: ${input.verdictShift.before} → ${input.verdictShift.after} (` +
              `${VERDICT_SHIFT_LABEL[input.verdictShift.direction]})`
            : "") +
          // общий охват сверки одной строкой: без него пункт называет масштаб
          // правки, но не говорит, насколько сверка покрыта в целом. Назван для
          // обоих протоколов — иначе непонятно, вырос охват после правки или упал
          (input.coveragePercent != null
            ? `, общий охват сверки: ` +
              (input.coveragePercentBefore != null
                ? `было ${input.coveragePercentBefore}% → стало ${input.coveragePercent}%`
                : `${input.coveragePercent}%`)
            : "")
        : "нужен второй план для сравнения",
    },
    {
      item: "Протокол эксперта",
      artifact: "протокол сверки с нормативом (JSON) с подписью эксперта",
      status: input.signed ? "ready" : "pending",
      note: input.signed ? "протокол подписан, подпись попала в пакет" : "введите ФИО эксперта — протокол подпишется",
    },
    {
      item: "Проверка DXF в САПР",
      artifact: "DXF + метаданные: единицы мм ($INSUNITS=MM), габариты вагона, номера мест, ссылка на план",
      status: "ready",
      note: "блок dxf в пакете; чертёж скачивается на вкладке «Выгрузка»",
    },
    {
      item: "Независимый аудит",
      artifact: "срез состояния проекта: модели каталога, расхождения редакций, остаток меток, последний прогон гейтов",
      status: input.hasStatus ? "ready" : "pending",
      note: input.hasStatus ? "срез project_status в пакете" : "данные состояния проекта недоступны",
    },
  ];
  return items.map((it, i) => {
    const normPoint = CHECKLIST_NORM_POINTS[i];
    return { ...it, norm_point: normPoint, citation: citationText(normPoint, input.edition) };
  });
}

// --- Срез состояния проекта для пакета (живые цифры из API, как на странице статуса) ---

export interface ProjectStatusSnapshot {
  catalog_models_total: number | null;
  revisions_ok: boolean | null;
  revisions_date: string | null;
  passport_gaps_total: number | null;
  last_audit: AuditRowLite | null;
}

/** Срез состояния проекта; все источники недоступны — null (чек-лист отметит «ожидает»). */
export function statusSnapshotOf(
  state: CatalogState | undefined,
  revisions: RevisionsResponse | undefined,
  gaps: PassportGapsResponse | undefined,
  lastAudit: AuditRowLite | undefined,
): ProjectStatusSnapshot | null {
  if (!state && !revisions && !gaps && !lastAudit) return null;
  return {
    catalog_models_total: state?.total ?? null,
    revisions_ok: revisions?.report.ok ?? null,
    revisions_date: revisions?.report.date ?? null,
    passport_gaps_total: gaps?.total ?? null,
    last_audit: lastAudit ?? null,
  };
}

// --- Машинная сводка по паспортным меткам «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА» ---

/** Первоисточник каталога: каноническое имя, подсказка-основa в строке `searched` и ссылка. */
export interface GapSource {
  name: string;
  url: string | null;
}

/** Проверенные источники каталога (список — в AGENTS.md корня репо): имя → стем для
 *  поиска в строке `searched` + ссылка. Стем — домен без зоны, чтобы ловить и
 *  «карточке модели vagon», и полный «vagon.by». */
const KNOWN_SOURCES: { name: string; stem: string; url: string }[] = [
  { name: "agonta.com", stem: "agonta", url: "https://agonta.com" },
  { name: "vagon.by", stem: "vagon", url: "https://vagon.by" },
  { name: "myrailway.ru", stem: "myrailway", url: "https://myrailway.ru" },
  { name: "wiki.nashtransport.ru", stem: "nashtransport", url: "https://wiki.nashtransport.ru" },
  { name: "pzdt.ru", stem: "pzdt", url: "https://pzdt.ru" },
  { name: "garantts.ru", stem: "garantts", url: "https://garantts.ru" },
  { name: "ts-gk.ru", stem: "ts-gk", url: "https://ts-gk.ru" },
  { name: "transport.in.ua", stem: "transport.in.ua", url: "https://transport.in.ua" },
  { name: "mc-trans.com", stem: "mc-trans", url: "https://mc-trans.com" },
  { name: "uniwagon.com", stem: "uniwagon", url: "https://uniwagon.com" },
  { name: "scbist.com", stem: "scbist", url: "https://scbist.com" },
  { name: "intecs-log.ru", stem: "intecs-log", url: "https://intecs-log.ru" },
];

/** Последняя (максимальная) из двух дат проверки источника; пустая строка — как null. */
export function maxChecked(a: string | null, b: string | null): string | null {
  if (!b) return a || null;
  if (!a) return b;
  return b > a ? b : a;
}

/** v88: порядок моделей с метками по давности проверки источника: сначала те, что
 *  давно не перепроверялись — сперва без даты (ни разу не проверялись), затем по
 *  возрастанию даты последней проверки (ISO-даты сравниваются как строки). */
export function compareByCheckedRecency(a: { checked_at: string | null }, b: { checked_at: string | null }): number {
  if (!a.checked_at && !b.checked_at) return 0;
  if (!a.checked_at) return -1;
  if (!b.checked_at) return 1;
  return a.checked_at < b.checked_at ? -1 : a.checked_at > b.checked_at ? 1 : 0;
}

/** v96: порядок моделей с метками в раскрытой главе ТУ — по числу незаполненных
 *  полей: сначала самые незакрытые (больше всего не закрыто), при равенстве — по имени. */
export function compareByGapFields(a: GapModelEntry, b: GapModelEntry): number {
  return b.fields.length - a.fields.length || a.model.localeCompare(b.model);
}

// --- Группировка моделей главы по числу незаполненных полей ---

/** Порядок групп по числу незаполненных полей: сначала самые незакрытые модели. */
const GAP_FIELD_GROUP_LABELS = ["3+ поля", "2 поля", "1 поле"] as const;

/** v97: подпись группы по числу незаполненных полей модели: 1 поле / 2 поля / 3+ поля. */
export function gapFieldGroupLabel(fieldsCount: number): string {
  if (fieldsCount >= 3) return GAP_FIELD_GROUP_LABELS[0];
  return fieldsCount === 2 ? GAP_FIELD_GROUP_LABELS[1] : GAP_FIELD_GROUP_LABELS[2];
}

/** v97: группа моделей с метками по числу незаполненных полей: подпись группы,
 *  сколько моделей в группе и сами модели (внутри группы — по имени). */
export interface GapFieldGroup {
  label: string;
  count: number;
  models: GapModelEntry[];
}

/** v97: группировка моделей с метками по числу незаполненных полей — от самых
 *  незакрытых (3+) к однопольным; пустых групп в результате нет, модели внутри
 *  группы идут по имени (compareByGapFields). */
export function gapFieldGroupsOf(models: GapModelEntry[]): GapFieldGroup[] {
  return GAP_FIELD_GROUP_LABELS.map((label) => ({
    label,
    models: models.filter((m) => gapFieldGroupLabel(m.fields.length) === label).sort(compareByGapFields),
  }))
    .filter((g) => g.models.length > 0)
    .map((g) => ({ label: g.label, count: g.models.length, models: g.models }));
}

/** v98: итог раскрытой главы ТУ: счётчик моделей с метками по всем группам и общий
 *  процент закрытия главы — одной строкой под списком групп. */
export interface ChapterGapTotals {
  /** Моделей с метками остатка по главе: итог по всем группам (сумма счётчиков групп). */
  models_with_labels: number;
  /** Общий процент закрытия главы (как в сводке by_chapter). */
  closed_percent: number;
}

/** v98: итог раскрытой главы ТУ из её сводки: сколько моделей с метками во всех
 *  группах (группы по числу незаполненных полей покрывают все модели главы) и
 *  общий процент закрытия главы. */
export function chapterGapTotalsOf(cov: Pick<ChapterGapCoverage, "models" | "closed_percent">): ChapterGapTotals {
  return {
    models_with_labels: gapFieldGroupsOf(cov.models).reduce((sum, g) => sum + g.count, 0),
    closed_percent: cov.closed_percent,
  };
}

/** v99: порядок глав в сводке by_chapter — по проценту закрытия: сначала самые
 *  незакрытые (меньше закрыто), при равенстве — где больше полей остатка, затем
 *  где больше моделей остатка; полное равенство — 0 (сортировка стабильная). */
export function compareByChapterClosure(a: ChapterGapCoverage, b: ChapterGapCoverage): number {
  return a.closed_percent - b.closed_percent || b.gaps - a.gaps || b.models_remaining - a.models_remaining;
}

/** Источники, в которых искалась метка: из строки `searched` достаём известные
 *  первоисточники (и полные домены в скобках, и сокращённые «альбоме myrailway»).
 *  Ссылка известна для всех проверенных источников; чужое имя — url null. */
export function sourcesOfSearched(searched: string | undefined): GapSource[] {
  const text = (searched ?? "").toLowerCase();
  if (!text) return [];
  const out: GapSource[] = [];
  for (const s of KNOWN_SOURCES) {
    if (text.includes(s.name) || text.includes(s.stem)) out.push({ name: s.name, url: s.url });
  }
  return out;
}

// --- Разбивка остатка по главам ТУ ЦМ-943 ---

/** Все главы ТУ ЦМ-943 (номенклатура каталога, server/docs/catalog.md §2): в сводке
 *  эксперт видит и закрытые полностью главы (covered: true), и те, где остаток. */
export const TU_CHAPTERS: string[] = Array.from({ length: 12 }, (_, i) => `глава ${i + 1}`);

/** Остаток вне глав ЦМ-943: годы выпуска — срок службы по РД 32 ЦВ-202, а не глава размещения. */
export const NON_TU_BUCKET = "вне TU (срок службы)";
/** Поле без привязки к главе. */
export const OTHER_BUCKET = "общие (прочее)";

/** Пункт нормы для каждой главы ТУ ЦМ-943 (названия глав — как в номенклатуре
 *  грузов, server/norms/recommend.py): эксперт открывает первоисточник по этой ссылке. */
export const CHAPTER_NORM_POINT: Record<string, string> = {
  "глава 1": "ТУ ЦМ-943, гл. 1 (общие положения: габариты, нагрузки, смещение ЦТ — табл. 6–11)",
  "глава 2": "ТУ ЦМ-943, гл. 2 (лесоматериалы)",
  "глава 3": "ТУ ЦМ-943, гл. 3 (металлопродукция)",
  "глава 4": "ТУ ЦМ-943, гл. 4 (железобетонные изделия)",
  "глава 5": "ТУ ЦМ-943, гл. 5 (открытый подвижной состав)",
  "глава 6": "ТУ ЦМ-943, гл. 6 (грузы цилиндрической формы)",
  "глава 7": "ТУ ЦМ-943, гл. 7 (техника на колёсном ходу)",
  "глава 8": "ТУ ЦМ-943, гл. 8 (техника на гусеничном ходу)",
  "глава 9": "ТУ ЦМ-943, гл. 9 (контейнеры)",
  "глава 10": "ТУ ЦМ-943, гл. 10 (длинномеры и сцепы)",
  "глава 11": "ТУ ЦМ-943, гл. 11 (крытый вагон)",
  "глава 12": "ТУ ЦМ-943, гл. 12 (грузы в универсальных контейнерах)",
  [NON_TU_BUCKET]: "РД 32 ЦВ-202 (срок службы вагона по годам выпуска)",
  [OTHER_BUCKET]: "ТУ ЦМ-943, весь документ (общие требования)",
};

/** Пункт нормы для главы/бакета остатка; неизвестная глава — весь документ. */
export function normPointOfChapter(chapter: string): string {
  return CHAPTER_NORM_POINT[chapter] ?? "ТУ ЦМ-943, весь документ";
}

/** v93: готовая ссылка на пункт нормы прямо в строку главы — документ + редакция + пункт
 *  (как citation в чек-листе), эксперт видит норму и остаток одним взглядом.
 *  Пункты глав уже начинаются с «ТУ ЦМ-943, », поэтому citationText получает «голый» пункт
 *  без дубля названия документа; прочий документ (РД 32 ЦВ-202) — с пометкой редакции. */
export function chapterCitationOf(chapter: string, edition?: string): string {
  const point = normPointOfChapter(chapter);
  if (!edition) return point;
  return point.startsWith("ТУ ЦМ-943, ")
    ? citationText(point.slice("ТУ ЦМ-943, ".length), edition)
    : `${point}, ред. ${edition}`;
}

/** Поле паспорта → глава ТУ, где это значение нормативно проверяется. */
const FIELD_CHAPTER: Record<string, string> = {
  inner: "глава 1", // габаритные размеры вагона при размещении
  door: "глава 11", // крытый вагон: дверной проём и ограждение двери
  "axle_load_t/wheels": "глава 1", // осевая нагрузка и масса брутто
  bogie_wheelbase_mm: "глава 1", // база тележек: нагрузки на тележки и смещение ЦТ
  tie_down_devices: "глава 1", // увязочные устройства — общие требования к креплению
  "boiler_diameter/length": "глава 1", // габарит котла цистерны — общие положения
  production_years: NON_TU_BUCKET,
};

/** Глава ТУ для поля остатка: известное поле — его глава, прочее — «общие (прочее)». */
export function chapterOfField(field: string): string {
  return FIELD_CHAPTER[field] ?? OTHER_BUCKET;
}

// --- Коды отказа сервера по главам ТУ ЦМ-943 ---

/** v100: код отказа сервера → ключ сводки by_chapter, нормой которой этот отказ
 *  проверяется. Разбивка по модулям сервера (как комментарии в reasons.ts): движок
 *  размещения и общие нормы крепления — глава 1 «общие положения»; специализированные
 *  нормы — своей главе по их пункту ЦМ-943 (timber → 2, metal/coils/scrap → 3,
 *  rc → 4, open_ps → 5, cylinders → 6, wheeled → 7, tracked → 8, containers → 9,
 *  long_cargo/stability и место над зазором сцепа → 10, дверной проём → 11,
 *  container_inner → 12); наливные/насыпные и предрасчёт главой не покрыты —
 *  «общие (прочее)», срок службы вагона — «вне TU». Все коды словаря перечислены
 *  явно: сторож в тесте ловит новый код сервера без главы. */
export const FAILURE_CODE_CHAPTER: Record<string, string> = {
  // геометрия и нагрузки кузова — общие положения гл. 1 (движок размещения)
  OUT_OF_BOUNDS: "глава 1",
  OVERLAP: "глава 1",
  SUPPORT_VIOLATION: "глава 1",
  ЗАПРЕЩЁННАЯ_ЗОНА: "глава 1",
  КОСОСИММЕТРИЯ: "глава 1",
  НАГРУЗКА_ПОЛ: "глава 1",
  ПЕРЕГРУЗ_МАССА: "глава 1",
  ЦТ_ПОПЕРЕЧНОЕ: "глава 1",
  ЦТ_ПРОДОЛЬНОЕ: "глава 1",
  ЦТ_ТЕЛЕЖКИ: "глава 1",
  ШТАБЕЛИРОВАНИЕ_НАРУШЕНО: "глава 1",
  ЯРУСОВ_БОЛЕЕ_ДОПУЩЕНО: "глава 1",
  ОРИЕНТАЦИЯ_НЕ_ДОПУСТИМА: "глава 1",

  // крепление и ведомость крепления — общие требования гл. 1 (табл. 7, табл. 18, прил. 3 СМГС)
  ЗАЗОР_ТРЕБУЕТ_КРЕПЛЕНИЯ: "глава 1",
  НЕТ_ТОЧЕК_ПРИВЯЗКИ: "глава 1",
  КРЕПЁЖ_ИЗДЕЛИЯ: "глава 1",
  КРЕПЕЖ_НЕДОСТАТОЧНО: "глава 1",
  КРЕПЕЖ_НЕ_ПОМЕЩАЕТСЯ: "глава 1",
  БРУСКОВ_НА_СЕКЦИЮ_БОРТА: "глава 1",
  КУЗОВ_НЕ_ВЫДЕРЖИТ: "глава 1",

  // осевая нагрузка и масса брутто — общие положения гл. 1 (как поле axle_load_t/wheels)
  МАССА_БРУТТО_ПРЕВЫШЕНА: "глава 1",

  // лесоматериалы — norms/timber.py, ЦМ-943 гл. 2
  ВЫХОД_ЗА_КОНЦЕВУЮ_БАЛКУ: "глава 2",
  ЗАЗОР_МЕЖДУ_ШТАБЕЛЯМИ: "глава 2",
  ПОРЯДОК_ШТАБЕЛЕЙ_НЕ_ПО_ГЛ_2: "глава 2",
  СВЕЖЕОКОРЕННЫЕ_ВЫСОТА: "глава 2",
  УГОЛ_ОТКОСОВ_ШАПКИ: "глава 2",
  ШПАЛЫ_ТОЛЬКО_ОТКРЫТЫЙ_ПС: "глава 2",
  ВЫСОТА_СТОЕК_ПРЕВЫШЕНА: "глава 2",
  ОБЛЕДЕНЕНИЕ_ВЫСОТА: "глава 2",

  // металлопродукция и рулоны — norms/metal.py и norms/coils.py, ЦМ-943 гл. 3;
  // крупный лом — norms/scrap.py, ЦМ-943 гл. 3 п. 17
  ВЫХОД_ЕДИНИЦ_ИЗ_СВЯЗКИ: "глава 3",
  ВЫХОД_ЗА_КОНЦЕВЫЕ_БАЛКИ: "глава 3",
  УЛОЖЕНО_ВНАХЛЕСТ: "глава 3",
  ЗАЗОР_ПАЧКИ_БОЛЕЕ_80_ММ: "глава 3",
  ЗАЗОР_МЕЖДУ_РУЛОНАМИ: "глава 3",
  РУЛОН_В_КРАЙНЕЙ_СЕКЦИИ_МАЛЫЙ: "глава 3",
  ЧИСЛО_РУЛОНОВ_НА_РАМЕ: "глава 3",
  // v500 сервера: ряды рулонов по наружному диаметру — норма §15.1 той же главы 3
  РЯДОВ_РУЛОНОВ_БОЛЕЕ_ДОПУЩЕНА: "глава 3",
  КРУПНЫЙ_ЛОМ_У_ОБРЕШЕТКИ: "глава 3",

  // железобетонные изделия — norms/rc.py, ЦМ-943 гл. 4
  ВЕРХНИЙ_ЯРУС_БОЛЬШЕ: "глава 4",
  ТОЛЩИНА_ИЗДЕЛИЙ_НЕ_ОДИНАКОВА: "глава 4",
  ЯРУСЫ_НЕРАВНОМЕРНЫ: "глава 4",

  // открытый подвижной состав — norms/open_ps.py, ЦМ-943 гл. 5
  МАССА_МЕСТА_ПРЕВЫШЕНА: "глава 5",
  МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА: "глава 5",
  НЕДОПУСТИМАЯ_НАГРУЗКА_НА_УСТРОЙСТВО: "глава 5",
  НЕДОПУСТИМАЯ_ТОЧКА_ПРИВЯЗКИ: "глава 5",

  // грузы цилиндрической формы — norms/cylinders.py, ЦМ-943 гл. 6
  ДИАМЕТР_ЦИЛИНДРА_ВНЕ_ДИАПАЗОНА: "глава 6",
  ДЛИНА_ЦИЛИНДРА_ПРЕВЫШЕНА: "глава 6",
  МАССА_ЦИЛИНДРА_ПРЕВЫШЕНА: "глава 6",
  НАВЕТРЕННАЯ_ПОВЕРХНОСТЬ_ВАГОНА: "глава 6",
  ЦИЛИНДРЫ_В_ДВА_РЯДА_ЗАПРЕЩЕНЫ: "глава 6",
  ЦТ_ВЫШЕ_ОСИ_ЦИЛИНДРА: "глава 6",
  ЦТ_ЦИЛИНДРА_НЕ_ИЗМЕРЕН: "глава 6",

  // техника на колёсном ходу — norms/wheeled.py, ЦМ-943 гл. 7
  ЗАЗОР_МЕЖДУ_ЕДИНИЦАМИ_ТЕХНИКИ: "глава 7",
  МАССА_ЕДИНИЦЫ_ТЕХНИКИ: "глава 7",
  НАВЕТРЕННАЯ_ПОВЕРХНОСТЬ_ЕДИНИЦЫ: "глава 7",
  ОПОРА_ПОПЕРЕЧНАЯ_МАЛА: "глава 7",
  ОПОРА_ПРОДОЛЬНАЯ_МАЛА: "глава 7",
  ЦТ_ТЕХНИКИ_ВЫСОТА: "глава 7",

  // техника на гусеничном ходу — norms/tracked.py, ЦМ-943 гл. 8
  ЦТ_МАШИНЫ_ВЫСОТА: "глава 8",
  ВЫСТУП_ЗА_КОНЦЕВУЮ_БАЛКУ: "глава 8",
  МАССА_МАШИНЫ_ПРЕВЫШЕНА: "глава 8",
  НАВЕТРЕННАЯ_ПОВЕРХНОСТЬ_МАШИНЫ: "глава 8",
  МАССА_МАШИН_ПРЕВЫШЕНА: "глава 8",
  НЕИЗВЕСТНЫЙ_ТИП_МАШИНЫ: "глава 8",
  ЦТ_МАШИНЫ_НЕ_ИЗМЕРЕН: "глава 8",

  // контейнеры на открытом ПС — norms/containers.py, ЦМ-943 гл. 9
  ЗАЗОР_МЕЖДУ_КОНТЕЙНЕРАМИ: "глава 9",
  КРЕПЛЕНИЕ_КОНТЕЙНЕРОВ_НЕ_ПО_ГЛ_9: "глава 9",
  МАССЫ_КОНТЕЙНЕРОВ_РАЗЛИЧАЮТСЯ: "глава 9",

  // длинномеры и сцепы — norms/long_cargo.py, ЦМ-943 гл. 10; устойчивость и опрокидывание —
  // norms/stability.py, ЦМ-943 гл. 10 п. 10.4; место над зазором сцепа — гл. 10 §11
  ДЛИНА_ДЛИННОМЕРА_ПРЕВЫШЕНА: "глава 10",
  ДЛИНА_НА_СЦЕПЕ_ПРЕВЫШЕНА: "глава 10",
  НЕТ_НАДПИСИ_СЦЕП: "глава 10",
  РАЗНОВЫСОТНОСТЬ_АВТОСЦЕПОК: "глава 10",
  РЫЧАГИ_НЕ_ЗАФИКСИРОВАНЫ: "глава 10",
  СМЕЩЕНИЕ_ЦТ_СЦЕПА: "глава 10",
  ЦТ_НЕ_ПО_ЦЕНТРУ_СЦЕПА: "глава 10",
  // v473 сервера: высота ЦТ тары не размечена — пробел данных по сцепу (§11.7)
  ЦТ_ТАРЫ_НЕ_ИЗМЕРЕНА: "глава 11",
  МЕСТО_НАД_ЗАЗОРОМ_СЦЕПА: "глава 10",
  ТРЕБУЕТСЯ_ЗАКРЕПЛЕНИЕ_ОТ_ОПРОКИДЫВАНИЯ: "глава 10",
  УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8: "глава 10",

  // крытый вагон — дверной проём и ограждение двери (как поле door), ЦМ-943 гл. 11
  МЕСТО_ЗАБЛОКИРОВАНО: "глава 11",

  // груз внутри универсального контейнера — norms/container_inner.py, ЦМ-943 гл. 12
  НЕ_ВМЕЩАЕТСЯ_В_КОНТЕЙНЕР: "глава 12",
  НЕИЗВЕСТНЫЙ_КОНТЕЙНЕР: "глава 12",
  НЕ_ПРОХОДИТ_В_ДВЕРИ_КОНТЕЙНЕРА: "глава 12",

  // наливные (нормы перевозки жидких грузов наливом) и насыпные (паспорт ПС + плотность)
  // главой ЦМ-943 не покрыты — «общие (прочее)»
  НАПОЛНЕНИЕ_В_ЗАПРЕЩЁННОМ_ДИАПАЗОНЕ: OTHER_BUCKET,
  ПЕРЕЛИВ_ЦИСТЕРНЫ: OTHER_BUCKET,

  // предрасчёт и итог расчёта (engine/orchestrator.py) — вне глав ЦМ-943
  ПРЕДПРОВЕРКА: OTHER_BUCKET,
  INSUFFICIENT_DATA: OTHER_BUCKET,
  НАВЕТРЕННАЯ_ПОВЕРХНОСТЬ_ПРЕВЫШЕНА: OTHER_BUCKET,
  УСТОЙЧИВОСТЬ_ПОПЕРЕЧНАЯ_НЕ_ОБЕСПЕЧЕНА: OTHER_BUCKET,
  NO_PLAN: OTHER_BUCKET,
  НЕ_ВМЕЩАЕТСЯ: OTHER_BUCKET,
  ГРУЗ_НЕ_ДОПУСКАЕТСЯ_В_ВАГОН: OTHER_BUCKET,
  NO_SOLUTION: OTHER_BUCKET,

  // срок службы вагона — не глава размещения, а РД 32 ЦВ-202 (как поле production_years)
  СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ: NON_TU_BUCKET,
  СРОК_СЛУЖБЫ_ИСТЁК: NON_TU_BUCKET,

  // английские алиасы старых кодов — та же глава, что у канонического кода
  OVERLOAD: "глава 1",
  CT_OUT_OF_ZONE: "глава 1",
  BOGIE_IMBALANCE: "глава 1",
  STACK_LOAD_EXCEEDED: "глава 1",
  GAP_TOO_LARGE: "глава 1",
  DOOR_BLOCKED: "глава 11",
};

/** v100: ключ сводки by_chapter для кода отказа сервера; код вне словаря глав —
 *  «общие (прочее)» (сторож в тесте требует явной главы для каждого кода FAILURE_TEXT). */
export function failureCodeChapter(code: string): string {
  return FAILURE_CODE_CHAPTER[code] ?? OTHER_BUCKET;
}

/** v100: код отказа сервера с человекочитаемой подписью из словаря панели. */
export interface FailureCodeEntry {
  code: string;
  text: string;
}

/** v100: коды отказа сервера, возможные по главе ТУ, с подписями — эксперт видит,
 *  какие отказы сервер может выдать по норме этой главы. По алфавиту кода. */
export function failureCodesOfChapter(chapter: string): FailureCodeEntry[] {
  return Object.entries(FAILURE_TEXT)
    .filter(([code]) => failureCodeChapter(code) === chapter)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, text]) => ({ code, text }));
}

/** v101: сводка по главам, отфильтрованная по наличию кодов отказа сервера: поиск
 *  идёт по коду отказа и его подписи (регистр и пробелы по краям не важны) — остаются
 *  только главы, где такой отказ возможен (эксперт оставляет главы с возможными
 *  отказами вместо всех 14 ключей сводки); пустой запрос — сводка без изменений.
 *  Фильтровать по одному лишь факту наличия кодов бессмысленно: они есть у каждой
 *  главы и у обоих доп. бакетов, поэтому фильтр — по конкретному отказу. */
export function chaptersByFailureCode(
  byChapter: Record<string, ChapterGapCoverage>,
  query: string,
): Record<string, ChapterGapCoverage> {
  const q = query.trim().toLowerCase();
  if (!q) return byChapter;
  return Object.fromEntries(
    Object.entries(byChapter).filter(([, cov]) =>
      cov.failure_codes.some((f) => f.code.toLowerCase().includes(q) || f.text.toLowerCase().includes(q)),
    ),
  );
}

/** v102: счётчик глав под фильтром по отказу сервера: сколько ключей сводки
 *  осталось после фильтра и сколько было до него (пустой запрос — все главы).
 *  Эксперт видит масштаб отсечения, а не только сам список оставшихся глав. */
export function failureCodeFilterCounts(
  byChapter: Record<string, ChapterGapCoverage>,
  query: string,
): { remaining: number; total: number } {
  return {
    remaining: Object.keys(chaptersByFailureCode(byChapter, query)).length,
    total: Object.keys(byChapter).length,
  };
}

/** Модель с метками остатка в списке по главам (и в общем списке моделей). */
export interface GapModelEntry {
  model: string;
  fields: string[];
  sources: GapSource[];
  /** v87: дата последней проверки источника метки (ISO-дата из реестра); неизвестна — null.
   *  Эксперт видит, какие метки давно не перепроверялись. */
  checked_at: string | null;
}

export interface ChapterGapCoverage {
  /** Незаполненных полей остатка в главе (по уникальным парам модель+поле). */
  gaps: number;
  /** Поля остатка в этой главе (уникальные, по алфавиту). */
  fields: string[];
  /** Глава закрыта полностью: остатка по ней нет. */
  covered: boolean;
  /** Моделей осталось по главе: уникальные модели с незаполненными полями этой главы. */
  models_remaining: number;
  /** Список моделей с метками остатка по этой главе: имя модели + её незаполненные
   *  поля, относящиеся к главе (по алфавиту), + источники, где искали эти метки
   *  (имя + ссылка, если источник известен) — эксперт сразу открывает первоисточник.
   *  v88: список отсортирован по давности проверки источника — сначала модели, давно
   *  не перепроверявшиеся (без даты — первыми), при равенстве — по имени модели.
   *  Эксперт видит конкретный остаток по главе, а не только счётчик.
   *  У каждой модели — дата последней проверки источника (checked_at). */
  models: GapModelEntry[];
  /** Моделей закрыто по главе: всего моделей в каталоге минус остаток; если всего
   *  каталога нет — среди моделей реестра остатка, закрытых по этой главе. */
  models_covered: number;
  /** v90: доля закрытых меток по главе в процентах — models_covered от всех моделей
   *  (каталога, а если total нет — реестра остатка), один знак после запятой;
   *  моделей совсем нет (знаменатель 0) — 100, остатка нет. */
  closed_percent: number;
  /** v92: число моделей с метками остатка по главе в абсолютных цифрах — рядом с
   *  процентом (равно models_remaining: сколько моделей ещё не закрыто по главе). */
  models_with_labels: number;
  /** Пункт нормы, по которому эта глава проверяется в первоисточнике (гл. ТУ ЦМ-943). */
  norm_point: string;
  /** v93: готовая ссылка на пункт нормы прямо в строке главы — документ + редакция + пункт
   *  (citation); эксперт видит норму и остаток одним взглядом. */
  citation: string;
  /** v100: коды отказа сервера, возможные по этой главе, с человекочитаемыми подписями
   *  (словарь панели) — эксперт видит, отказы какой нормы ему могут встретиться. */
  failure_codes: FailureCodeEntry[];
}

export interface PassportGapsSummary {
  total: number;
  /** Всего моделей в каталоге (из /v1/catalog/state); источник недоступен — null. */
  models_total: number | null;
  /** v91: общий процент закрытых меток по всему каталогу — модели без остатка от всех
   *  моделей (каталога, а если total нет — реестра остатка), один знак после запятой;
   *  моделей совсем нет (знаменатель 0) — 100, остатка нет. */
  closed_percent: number;
  by_field: Record<string, number>;
  /** Разбивка остатка по первоисточникам: имя → сколько моделей-меток можно закрыть
   *  прямо сейчас из этого источника (модель засчитывается, если источник в её `searched`) + ссылка. */
  by_source: Record<string, { count: number; url: string | null }>;
  /** Разбивка остатка по главам ТУ ЦМ-943: все 12 глав + «вне TU» + «прочее»;
   *  covered=true — глава закрыта полностью; по каждой главе — сколько моделей
   *  закрыто (models_covered) и сколько осталось (models_remaining), доля закрытых
   *  меток в процентах (closed_percent) и абсолютное число моделей с метками по
   *  главе (models_with_labels, v92), сам список моделей с метками остатка
   *  (models), пункт нормы (norm_point) и готовая ссылка на него с редакцией
   *  (citation, v93), коды отказа сервера по главе с подписями (failure_codes, v100).
   *  v99: ключи отсортированы по проценту закрытия — сначала
   *  главы, где меньше закрыто (closed_percent по возрастанию), при равенстве —
   *  где больше полей остатка и моделей остатка. */
  by_chapter: Record<string, ChapterGapCoverage>;
  /** Модели-метки: v88 — сначала по давности проверки источника (давно не
   *  перепроверялись первыми, без даты — в самом начале), затем по потенциальной
   *  отдаче: источник известен (есть ссылка) выше, затем больше незаполненных полей,
   *  затем имя. По каждой модели — незаполненные поля, источники, где уже искали,
   *  и дата последней проверки источника (checked_at). */
  models: GapModelEntry[];
}

/** Сводка остатка меток из /v1/catalog/passport-gaps: всего, общий процент закрытых
 *  меток по каталогу (closed_percent), по полям, по источникам, по главам и по моделям
 *  со ссылками на источники. catalogTotal — всего моделей в каталоге (для процентов);
 *  неизвестно — считаем среди моделей реестра. edition — редакция ТУ ЦМ-943 из
 *  /v1/norms/revisions, попадает в ссылку на пункт нормы каждой главы (citation, v93).
 *  Меток нет / запрос не удался — null. */
export function passportGapsSummaryOf(
  gaps: PassportGapsResponse | undefined,
  catalogTotal?: number | null,
  edition?: string,
): PassportGapsSummary | null {
  if (!gaps) return null;
  const total = typeof catalogTotal === "number" ? catalogTotal : null;
  const byModel = new Map<string, { fields: string[]; sources: GapSource[]; checked: string | null }>();
  for (const g of gaps.gaps ?? []) {
    const entry = byModel.get(g.model) ?? { fields: [], sources: sourcesOfSearched(g.searched), checked: null };
    for (const f of g.fields) {
      if (!entry.fields.includes(f)) entry.fields.push(f);
    }
    // дата последней проверки источника: из дублей модели берём максимальную
    entry.checked = maxChecked(entry.checked, g.checked ?? null);
    byModel.set(g.model, entry);
  }
  const bySource: Record<string, { count: number; url: string | null }> = {};
  for (const { sources } of byModel.values()) {
    for (const s of sources) {
      const cur = bySource[s.name] ?? { count: 0, url: s.url };
      cur.count += 1;
      bySource[s.name] = cur;
    }
  }
  // разбивка по главам: все главы присутствуют, закрытые — с covered=true
  const byChapter: Record<string, ChapterGapCoverage> = {};
  for (const key of [...TU_CHAPTERS, NON_TU_BUCKET, OTHER_BUCKET]) {
    byChapter[key] = { gaps: 0, fields: [], covered: true, models_remaining: 0, models: [], models_covered: 0, closed_percent: 100, models_with_labels: 0, norm_point: normPointOfChapter(key), citation: chapterCitationOf(key, edition), failure_codes: failureCodesOfChapter(key) };
  }
  for (const { fields } of byModel.values()) {
    for (const f of fields) {
      const cov = byChapter[chapterOfField(f)];
      cov.gaps += 1;
      if (!cov.fields.includes(f)) cov.fields.push(f);
    }
  }
  // знаменатель процентов: всего моделей каталога, иначе — моделей реестра остатка
  const denom = total ?? byModel.size;
  for (const [key, cov] of Object.entries(byChapter)) {
    cov.fields.sort();
    cov.covered = cov.gaps === 0;
    // конкретный остаток по главе: модели реестра с их полями этой главы и ссылками
    // на первоисточники меток (где источник известен), по имени модели
    cov.models = [...byModel.entries()]
      .filter(([, { fields }]) => fields.some((f) => chapterOfField(f) === key))
      .map(([model, { fields, sources, checked }]) => ({
        model,
        fields: fields.filter((f) => chapterOfField(f) === key).sort(),
        sources,
        checked_at: checked,
      }))
      // v88: сначала давно не перепроверенные (без даты — первыми), затем по имени
      .sort((a, b) => compareByCheckedRecency(a, b) || a.model.localeCompare(b.model));
    cov.models_remaining = cov.models.length;
    cov.models_covered = denom - cov.models_remaining;
    // v90: доля закрытых меток в процентах; нулевой знаменатель — остатка нет, 100
    cov.closed_percent = denom === 0 ? 100 : Math.round((cov.models_covered / denom) * 1000) / 10;
    // v92: абсолютное число моделей с метками по главе — рядом с процентом
    cov.models_with_labels = cov.models.length;
  }
  // порядок глав в объекте — по проценту закрытия: сначала самые незакрытые
  // (v99), при равенстве процента — по полям и моделям остатка; полное равенство —
  // исходный порядок (sort стабильный)
  const sortedChapter: Record<string, ChapterGapCoverage> = {};
  for (const key of Object.keys(byChapter).sort((a, b) => compareByChapterClosure(byChapter[a], byChapter[b]))) {
    sortedChapter[key] = byChapter[key];
  }
  return {
    total: gaps.total,
    models_total: total,
    // v91: общий процент закрытых меток по всему каталогу — без остатка остались
    // denom - byModel.size моделей; нулевой знаменатель — остатка нет, 100
    closed_percent: denom === 0 ? 100 : Math.round(((denom - byModel.size) / denom) * 1000) / 10,
    by_field: gaps.by_field ?? {},
    by_source: bySource,
    by_chapter: sortedChapter,
    models: [...byModel.entries()]
      .map(([model, { fields, sources, checked }]) => ({ model, fields, sources, checked_at: checked }))
      // v88: сначала давно не перепроверенные, затем потенциальная отдача:
      // известный источник выше, потом больше полей, затем имя
      .sort((a, b) =>
        compareByCheckedRecency(a, b) ||
        (b.sources.length > 0 ? 1 : 0) - (a.sources.length > 0 ? 1 : 0) ||
        b.fields.length - a.fields.length ||
        a.model.localeCompare(b.model)),
  };
}

// --- Пакет экспертизы целиком ---

/** Сводка сравнения двух протоколов одним объектом: рубрика вердикта словами,
 *  затронутые проверки по направлению изменения каждой (подписи для человека с
 *  пунктом нормы), числа появившихся и исчезнувших пунктов и счётчик затронутых
 *  глав. Без неё аудит §11 собирает сводку по пакету вручную из verdict_chapters
 *  и примечания чек-листа; null без второго плана. */
export interface CompareSummary {
  /** Вердикт сверки и его направление — рубрика сравнения названа в пакете,
   *  а не только на экране. */
  verdict: {
    before: string;
    after: string;
    direction: TrendDirection;
    /** Направление словами («стало лучше») — тот же источник, что у экрана. */
    direction_label: string;
  };
  /** Затронутые проверки по направлению изменения каждой — подписи для человека
   *  с пунктом нормы (фолбэк на «было» сделан в выводе сравнения). */
  affected_checks: AffectedCheckShifts;
  /** Сколько пунктов норм появилось в данных сервера (есть только в «стало»). */
  appeared_points: number;
  /** Сколько пунктов норм исчезло из данных сервера (есть только в «было»). */
  disappeared_points: number;
  /** Итого затронутых глав ТУ любыми изменениями. */
  affected_chapters: number;
  /** Планы сравнения по id — сводка читается без экрана и без поиска планов по
   *  полям verdict_chapters. */
  plans: { before_plan: string; after_plan: string };
  /** Сколько проверок изменилось между протоколами (строки diff). */
  changed_checks: number;
  /** Общий охват сверки обеих сторон: без стороны «было» непонятно, вырос он
   *  после правки или упал; null у протокола без проверок. */
  coverage: { before_percent: number | null; after_percent: number | null };
}

/** Сводка сравнения двух протоколов одним объектом — тот же состав, что уходит в
 *  пакет §11 полем compare_summary. Экран сверки и пакет собирают её здесь: иначе
 *  экран и пакет показывают разный состав одной сводки. */
export function compareSummaryOf(chapters: VerdictChapterReport | null): CompareSummary | null {
  if (!chapters) return null;
  return {
    verdict: {
      before: VERDICT_LABEL[chapters.before_verdict],
      after: VERDICT_LABEL[chapters.after_verdict],
      direction: chapters.shift,
      direction_label: VERDICT_SHIFT_LABEL[chapters.shift],
    },
    affected_checks: chapters.affected_check_shifts,
    appeared_points: chapters.only_after.length,
    disappeared_points: chapters.only_before.length,
    affected_chapters: chapters.affected_chapters_count,
    plans: { before_plan: chapters.before_plan, after_plan: chapters.after_plan },
    changed_checks: chapters.changed_checks,
    coverage: {
      before_percent: chapters.coverage_total_before?.percent ?? null,
      after_percent: chapters.coverage_total?.percent ?? null,
    },
  };
}

/** Рубрики печатного вида сводки сравнения: направление изменения → подпись для
 *  человека. Все направления перечислены — иначе в вид попал бы неизвестный ключ. */
export const COMPARE_SHIFT_LABELS: [keyof AffectedCheckShifts, string][] = [
  ["better", "улучшение"],
  ["worse", "ухудшение"],
  ["same", "без смены результата"],
];

/** Группа печатного вида: рубрика направления с числом проверок и её строки. */
export interface ComparePrintGroup {
  direction_label: string;
  count: number;
  rows: AffectedCheckEntry[];
}

/** Печатный вид сводки сравнения двух протоколов: заголовок с вердиктом «было» →
 *  «стало» и направлением сдвига, строки итога (планы сравнения, числа
 *  появившихся и исчезнувших пунктов, счётчик затронутых глав, охват сверки обоих
 *  протоколов) и группы затронутых проверок по направлению изменения каждой.
 *  Один сборщик на экран сверки и пакет §11: аудит получает готовый вид без
 *  экрана, а экран не расползается на отдельные строки. */
export interface ComparePrintView {
  title: string;
  /** Вердикт «было» → «стало» и направление сдвига словами. */
  verdict_line: string;
  /** Планы сравнения по id и число изменившихся проверок. */
  plans_line: string;
  /** Числа появившихся и исчезнувших пунктов норм и счётчик затронутых глав. */
  totals_line: string;
  /** Итоговый процент охвата сверки для обоих протоколов одной строкой. */
  coverage_line: string;
  /** Итог правки по нормам ОДНОЙ строкой: числа пунктов, счётчик затронутых глав
   *  и охват сверки обоих протоколов — аудиту не нужно склеивать части самому. */
  summary_line: string;
  /** Колонки таблицы затронутых проверок печатного вида по порядку. */
  columns: string[];
  /** Затронутые проверки по направлению изменения каждой; пустых рубрик нет. */
  groups: ComparePrintGroup[];
}

/** Собрать печатный вид сводки сравнения — тем же составом для экрана и пакета §11. */
export function comparePrintViewOf(summary: CompareSummary): ComparePrintView {
  const coverage =
    summary.coverage.before_percent != null || summary.coverage.after_percent != null
      ? `${summary.coverage.before_percent != null ? `было ${summary.coverage.before_percent}%` : "«было» без проверок"} → ${
          summary.coverage.after_percent != null ? `стало ${summary.coverage.after_percent}%` : "«стало» без проверок"
        }`
      : "оба протокола без проверок";
return {
    title: "Сводка сравнения протоколов",
    verdict_line: `${summary.verdict.before} → ${summary.verdict.after} (${summary.verdict.direction_label})`,
    plans_line:
      `Планы сравнения: ${summary.plans.before_plan} → ${summary.plans.after_plan}` +
      ` · изменилось проверок: ${summary.changed_checks}`,
    totals_line:
      `Появилось пунктов норм: ${summary.appeared_points} · исчезло пунктов норм:` +
      ` ${summary.disappeared_points} · затронуто глав ТУ: ${summary.affected_chapters}`,
    coverage_line: `общий охват сверки: ${coverage}`,
    summary_line:
      `Появилось пунктов норм: ${summary.appeared_points} · исчезло пунктов норм:` +
      ` ${summary.disappeared_points} · затронуто глав ТУ: ${summary.affected_chapters}` +
      ` · общий охват сверки: ${coverage}`,
    columns: ["Направление", "Проверка", "Пункт нормы"],
    groups: COMPARE_SHIFT_LABELS.flatMap(([dir, label]) => {
      const rows = summary.affected_checks[dir];
      return rows.length >  0 ? [{ direction_label: label, count: rows.length, rows }] : [];
    }),
};
}

export interface ExpertisePacket {
  packet: "expertise-packet";
  version: 1;
  exported_at: string;
  plan_id: string;
  wagon_id: string;
  /** Редакция ТУ ЦМ-943, по которой построены цитаты проверок (из
   *  /v1/norms/revisions); без неё аудитор не назвал бы документ сверки одним полем. */
  norms_edition: string | null;
  protocol: ProtocolReport;
  dxf: DxfMeta;
  project_status: ProjectStatusSnapshot | null;
  /** Машинная сводка остатка паспортных меток: сколько и по каким моделям. */
  passport_gaps: PassportGapsSummary | null;
  history_summary: HistorySummary;
  checklist: ChecklistItem[];
  /** Вывод сравнения двух протоколов по главам ТУ — если передан второй план: планы
   *  сравнения (before_plan/after_plan), главы с изменившимися пунктами, общий счётчик
   *  changed_checks и сводка by_chapter с числом изменившихся проверок в каждой главе.
   *  Полный охват правки по нормам — affected_by_chapter (глава → все затронутые
   *  проверки: изменившиеся + появившиеся и исчезнувшие) и affected_checks_count. */
  verdict_chapters: VerdictChapterReport | null;
  /** Почему протоколы различаются: правки метаданных планов (другая модель, сид, хэш
   *  входа, редакция норм, число проверок) — аудитор видит причину расхождения по
   *  пакету, не открывая экран сверки; null без второго плана. */
  compare_reasons: PlanReason[] | null;
  /** Печатный вид сводки сравнения двумя готовыми строками и группами проверок —
   *  тот же состав, что показывает карточка на экране сверки; null без второго плана. */
   compare_print_view: ComparePrintView | null;
   /** Сводка сравнения двух протоколов одним объектом — рубрика вердикта словами,
   *  затронутые проверки по направлению изменения каждой с подписями и пунктами
   *  нормы, числа появившихся/исчезнувших пунктов и счётчик затронутых глав.
   *  null без второго плана. */
  compare_summary: CompareSummary | null;
}

export interface ExpertisePacketArgs {
  plan: Plan;
  fallbackEdition?: string;
  signature?: ExpertSignature;
  wagon?: WagonInfo;
  manifestUrl: string;
  state?: CatalogState;
  revisions?: RevisionsResponse;
  gaps?: PassportGapsResponse;
  lastAudit?: AuditRowLite;
  history: SignedProtocolEntry[];
  compared: boolean;
  /** Второй план для сравнения протоколов (выбран на экране сверки). */
  comparePlan?: Plan;
}

/** Собрать пакет экспертизы §11 из плана, подписи, метаданных DXF и среза состояния проекта. */
export function buildExpertisePacket(args: ExpertisePacketArgs): ExpertisePacket {
  const status = statusSnapshotOf(args.state, args.revisions, args.gaps, args.lastAudit);
  // вывод сравнения считаем один раз на пакет: он нужен и блоком verdict_chapters,
  // и масштабом правки в чек-листе
  const chapters = args.comparePlan
    ? verdictChaptersOf(
        buildProtocol(args.comparePlan, args.fallbackEdition),
        buildProtocol(args.plan, args.fallbackEdition, args.signature),
      )
    : null;
  return {
    packet: "expertise-packet",
    version: 1,
    exported_at: new Date().toISOString(),
    plan_id: args.plan.plan_id,
    wagon_id: args.plan.wagon_id,
    // редакция норм одним полем: цитаты проверок несут свою, но документ сверки
    // должен называться в шапке пакета
    norms_edition: args.fallbackEdition ?? null,
    protocol: buildProtocol(args.plan, args.fallbackEdition, args.signature),
    dxf: dxfMetaOf(args.plan, args.wagon, args.manifestUrl),
    project_status: status,
    passport_gaps: passportGapsSummaryOf(args.gaps, args.state?.total, args.fallbackEdition),
    history_summary: summarizeHistory(args.history),
    // вывод сравнения двух протоколов по главам ТУ — только когда есть второй план
    verdict_chapters: chapters,
    // причины расхождения протоколов — той же парой планов, что и вывод по главам
    compare_reasons: args.comparePlan
      ? explainProtocols(
          buildProtocol(args.comparePlan, args.fallbackEdition),
          buildProtocol(args.plan, args.fallbackEdition, args.signature),
        )
      : null,
    // сводка сравнения одним объектом — тем же сборщиком, что и карточка на
    // экране сверки (единый источник состава)
    compare_summary: compareSummaryOf(chapters),
    // печатный вид той же сводки готовыми строками и группами — аудит §11 читает
    // пакет без экрана и не собирает вид из полей сам
    compare_print_view: chapters ? comparePrintViewOf(compareSummaryOf(chapters)!) : null,
    checklist: checklistOf({
      signed: !!args.signature && args.signature.expert.trim() !== "",
      compared: args.compared,
      hasStatus: status !== null,
      edition: args.fallbackEdition,
      // пункт «эталонная сверка» называет план сравнения и масштаб правки —
      // пакет читается без экрана
      comparePlanId: args.comparePlan?.plan_id,
      changedChecks: chapters?.changed_checks,
      chaptersCount: chapters?.chapters_count,
      affectedChaptersCount: chapters?.affected_chapters_count,
      affectedChecksCount: chapters?.affected_checks_count,
      // ключи затронутых проверок: изменившиеся (по порядку глав), затем
      // появившиеся и исчезнувшие — пункт сверки называет сами проверки
      // затронутые проверки подписями для человека и по категориям изменений:
      // пакет читает эксперт, жаргон в перечне норм недопустим
      affectedCheckGroups: chapters ? affectedCheckGroups(chapters) : undefined,
      // затронутые проверки по направлению изменения каждой — тем же текстом,
      // что на экране сверки (один источник на пакет и экран)
      affectedCheckShifts: chapters?.affected_check_shifts,
      // вердикт сверки и его направление — рубрика сравнения словами в пакете
      verdictShift: chapters
        ? {
            before: VERDICT_LABEL[chapters.before_verdict],
            after: VERDICT_LABEL[chapters.after_verdict],
            direction: chapters.shift,
          }
        : undefined,
      // раздельные счётчики появившихся и исчезнувших пунктов — три категории
      // изменений названы числами, а не одним итогом
      appearedChecksCount: chapters?.only_after.length,
      disappearedChecksCount: chapters?.only_before.length,
      // общий охват сверки одной строкой в пункте «эталонная сверка» — для
      // обоих протоколов, чтобы была видна динамика покрытия
      coveragePercent: chapters?.coverage_total?.percent ?? null,
      coveragePercentBefore: chapters?.coverage_total_before?.percent ?? null,
    }),
  };
}

/** Имя файла пакета: в папке загрузок видно, что внутри. */
export function packetFileName(planId: string): string {
  return `пакет-экспертизы-${planId}.json`;
}
