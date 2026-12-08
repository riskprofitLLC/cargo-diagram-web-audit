// Представление проверок нормативного гейта для экрана сверки с ТУ ЦМ-943 и протокола
// экспертизы §11: по каждому пункту — фактическое значение, порог (допуск) и результат.
// checks в плане неоднородны (гейты, трассировки формул, нарушения, NOT_CHECKED) —
// приводим к одной карточке, не выдумывая полей.
import { checkLabel, checkStatusText, checkStatusHint } from "../components/status";
import { normRefText, normsDocLabel } from "../components/labels";
import type { Plan } from "../api/types";

/** Файл данных сервера с текстовой базой ТУ ЦМ-943 (см. /v1/norms/revisions). */
export const TU_DOC_FILE = "tu_cm943.json";

export interface NormCheckView {
  key: string;
  /** Имя проверки словами или формула трассировки. */
  title: string;
  /** Сырое имя/формула с сервера — для сверки в подсказке. */
  titleHint?: string;
  /** Пункт норматива человеческим языком. */
  normPoint?: string;
  /** Редакция нормативного документа. */
  edition?: string;
  /** Фактическое значение (value_mm / value) с единицей. */
  fact?: string;
  /** Порог/допуск по таблице норм (result_mm трассировок). */
  limit?: string;
  /** Входные данные трассировки формул. */
  inputs?: string;
  /** Результат проверки словами (undefined у трассировок — у них нет статуса). */
  status?: string;
  statusHint?: string;
  /** Причина неприменимости или пояснение. */
  note?: string;
}

/** Числовое значение с единицей «мм», если пришло конечное число. Дробный
 *  результат расчёта округляем до десятых: иначе на экран и в протокол уходит
 *  шум плавающей точки («175.77499999999998 мм» вместо «175.8 мм») — то же
 *  правило, что в статус-баре плана. */
function mmText(v: unknown): string | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  return `${Math.round(v *  10) /  10} мм`;
}

/** result_mm трассировок: число (мм) или пара {l_mm, b_mm}. */
function resultText(v: unknown): string | undefined {
  const mm = mmText(v);
  if (mm) return mm;
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const parts = Object.entries(v as Record<string, unknown>).map(([k, val]) => `${k}: ${String(val)}`);
    if (parts.length > 0) return parts.join(", ");
  }
  return undefined;
}

/** Входные данные трассировки: объект → «ключ: значение, …». */
function inputsText(v: unknown): string | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const parts = Object.entries(v as Record<string, unknown>).map(([k, val]) => `${k}: ${String(val)}`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/** Одна проверка плана → карточка: факт и порог раздельно, все поля опциональны.
 *  fallbackEdition — редакция документа по умолчанию (/v1/norms/revisions), если у
 *  проверки своей редакции нет: цитата должна быть у КАЖДой строки протокола. */
export function checkView(c: Record<string, unknown>, index: number, fallbackEdition?: string): NormCheckView {
  const name = typeof c.name === "string" && c.name !== "" ? c.name : undefined;
  const formula = typeof c.formula === "string" && c.formula !== "" ? c.formula : undefined;
  const status = typeof c.status === "string" && c.status !== "" ? c.status : undefined;
  const normPoint = normRefText(typeof c.norm_point === "string" ? c.norm_point : undefined);
  const note = [c.reason, c.not_applicable].filter((v): v is string => typeof v === "string" && v !== "").join("; ");
  return {
    key: name ?? formula ?? `check-${index}`,
    title: name ? checkLabel(name) : (formula ?? "проверка правил перевозки"),
    titleHint: name ?? formula,
    normPoint: normPoint || undefined,
    edition: (typeof c.edition === "string" && c.edition !== "" ? c.edition : undefined) ?? fallbackEdition,
    fact: mmText(c.value_mm) ?? (c.value !== undefined && c.value !== null ? String(c.value) : undefined),
    limit: resultText(c.result_mm),
    inputs: inputsText(c.inputs),
    status: status ? checkStatusText(status) : undefined,
    statusHint: status ? checkStatusHint(status) : undefined,
    note: note || undefined,
  };
}

// --- Протокол сверки (экспертиза §11): машиночитаемая выгрузка из данных плана ---

/** Строка протокола: сырые коды сервера + человекочитаемый текст рядом. */
export interface ProtocolRow {
  check: string;
  title: string;
  norm_point?: string;
  norm_point_text?: string;
  edition?: string;
  /** Готовая цитата на первоисточник: документ + редакция + пункт. */
  citation?: string;
  fact?: string;
  limit?: string;
  inputs?: string;
  status?: string;
  status_text?: string;
  note?: string;
}

export interface ProtocolReport {
  protocol: "norms-verification";
  version: 1;
  plan_id: string;
  wagon_id: string;
  result_status: string;
  gate1_status: string;
  gate2_status: string;
  norms_status: string;
  compliance_status: string;
  /** Версии/хеш входа плана (seed, input_hash, solver, norms) — для «почему» в diff. */
  versions: Record<string, unknown>;
  checks: ProtocolRow[];
  // v298: reason — причина отказа словами (почему), код отвечает что не так
  violations: { code: string; objects: string[]; value?: number | null; reason?: string | null }[];
  warnings: { code: string; objects: string[]; value?: number | null }[];
  /** Невошедшие места с причиной сервера: по пакету видно, что схема неполная
   *  и почему (цель «максимум вместимого» это допускает, но экспертиза обязана
   *  назвать остаток). Причина у мультивагона сервер не сообщает. */
  unplaced: { type_id: string; quantity: number; reason?: string | null }[];
  /** Число вагонов сцепа (длинномер, ЦМ-943 гл. 10): один вагон — поле отсутствует. */
  coupling_wagons?: number;
  /** Подпись эксперта, если протокол подписан на экране. */
  signature?: { expert: string; date: string };
  /** Итоговый вердикт по схеме с причинами. */
  verdict: VerdictResult;
}

/** Протокол сверки по плану: нормализованные проверки + нарушения и предупреждения.
 *  fallbackEdition — редакция ТУ ЦМ-943 из /v1/norms/revisions для проверок без своей.
 *  signature — подпись эксперта с экрана (ФИО + дата), попадает в выгружаемый протокол. */
export function buildProtocol(
  plan: Plan,
  fallbackEdition?: string,
  signature?: { expert: string; date: string },
): ProtocolReport {
  const checks = Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
  const report: ProtocolReport = {
    protocol: "norms-verification",
    version: 1,
    plan_id: plan.plan_id,
    wagon_id: plan.wagon_id,
    result_status: plan.result_status,
    gate1_status: plan.gate1_status,
    gate2_status: plan.gate2_status,
    norms_status: plan.norms.norms_status,
    compliance_status: plan.norms.compliance_status,
    versions: plan.versions ?? {},
    verdict: verdictOf(plan),
    checks: checks.map((c, i) => {
      const raw = c as Record<string, unknown>;
      const v = checkView(raw, i, fallbackEdition);
      const row: ProtocolRow = { check: String(raw.name ?? raw.formula ?? `check-${i}`), title: v.title };
      if (typeof raw.norm_point === "string" && raw.norm_point !== "") row.norm_point = raw.norm_point;
      if (v.normPoint) row.norm_point_text = v.normPoint;
      if (v.edition) row.edition = v.edition;
      const citation = citationText(v.normPoint, v.edition);
      if (citation) row.citation = citation;
      if (v.fact) row.fact = v.fact;
      if (v.limit) row.limit = v.limit;
      if (v.inputs) row.inputs = v.inputs;
      if (typeof raw.status === "string" && raw.status !== "") {
        row.status = raw.status;
        row.status_text = v.status;
      }
      if (v.note) row.note = v.note;
      return row;
    }),
    violations: plan.failure_reason.map((f) => ({
      code: f.code,
      objects: f.objects,
      ...(f.value !== undefined ? { value: f.value } : {}),
      // v298: причина отказа словами доходит до протокола и пакета экспертизы
      ...(f.reason ? { reason: f.reason } : {}),
    })),
    warnings: (plan.warnings ?? []).map((f) => ({
      code: f.code,
      objects: f.objects,
      ...(f.value !== undefined ? { value: f.value } : {}),
    })),
    // неполное размещение named в протоколе и пакете §11 — иначе аудитор видел
    // только вердикт «принята с замечаниями» без списка остатка
    unplaced: (plan.unplaced ?? []).map((u) => ({
      type_id: u.type_id,
      quantity: u.quantity,
      ...(u.reason ? { reason: u.reason } : {}),
    })),
    // сцеп named числом вагонов — у длинномера это контекст всей сверки
    ...(plan.coupling_wagons && plan.coupling_wagons > 1 ? { coupling_wagons: plan.coupling_wagons } : {}),
  };
  if (signature && (signature.expert.trim() !== "" || signature.date !== "")) {
    report.signature = { expert: signature.expert.trim(), date: signature.date };
  }
  return report;
}

/** Имя файла протокола: в папке загрузок видно, что внутри. */
export function protocolFileName(planId: string): string {
  return `протокол-сверки-${planId}.json`;
}

/** Готовая цитата на первоисточник для строки протокола: документ + редакция + пункт. */
export function citationText(normPoint: string, edition?: string): string;
export function citationText(normPoint?: string, edition?: string): string | undefined;
export function citationText(normPoint?: string, edition?: string): string | undefined {
  if (!normPoint) return undefined;
  // пункт называет СВОЙ документ (правила перевозки жидких грузов, ГОСТ, СМГС):
  // префикс ТУ ЦМ-943 сделал бы его частью документа, частью которого он не
  // является — панель сама называет такое основание «(не ЦМ-943)»
  if (/Правила перевозки|ГОСТ|СМГС|приказ|РД\s\d/i.test(normPoint)) return normPoint;
  const doc = normsDocLabel(TU_DOC_FILE);
  return edition ? `${doc}, ${edition} — ${normPoint}` : `${doc} — ${normPoint}`;
}

// --- Сравнение протоколов двух планов (до/после правки, экспертиза §11) ---

export type ProtocolField = "status" | "fact" | "limit" | "note" | "norm_point";

export interface ProtocolChange {
  field: ProtocolField;
  before?: string;
  after?: string;
}

export interface ProtocolDiffRow {
  check: string;
  title: string;
  changes: ProtocolChange[];
}

export interface ProtocolDiff {
  before_plan: string;
  after_plan: string;
  rows: ProtocolDiffRow[];
  only_before: string[];
  only_after: string[];
}

const DIFF_FIELDS: { field: ProtocolField; get: (r: ProtocolRow) => string | undefined }[] = [
  { field: "status", get: (r) => r.status_text ?? r.status },
  { field: "fact", get: (r) => r.fact },
  { field: "limit", get: (r) => r.limit },
  { field: "note", get: (r) => r.note },
  { field: "norm_point", get: (r) => r.norm_point_text ?? r.norm_point },
];

/** Сравнение протоколов «было → стало» по ключу проверки: что изменилось по каждому пункту. */
export function diffProtocols(before: ProtocolReport, after: ProtocolReport): ProtocolDiff {
  const beforeByKey = new Map(before.checks.map((r) => [r.check, r]));
  const afterByKey = new Map(after.checks.map((r) => [r.check, r]));
  const rows: ProtocolDiffRow[] = [];
  const onlyBefore: string[] = [];
  const onlyAfter: string[] = [];
  for (const [key, b] of beforeByKey) {
    const a = afterByKey.get(key);
    if (!a) {
      onlyBefore.push(key);
      continue;
    }
    const changes: ProtocolChange[] = [];
    for (const { field, get } of DIFF_FIELDS) {
      const bv = get(b);
      const av = get(a);
      if (bv !== av) changes.push({ field, before: bv, after: av });
    }
    if (changes.length > 0) rows.push({ check: key, title: a.title, changes });
  }
  for (const key of afterByKey.keys()) {
    if (!beforeByKey.has(key)) onlyAfter.push(key);
  }
  return {
    before_plan: before.plan_id,
    after_plan: after.plan_id,
    rows,
    only_before: onlyBefore,
    only_after: onlyAfter,
  };
}

// --- Какие главы ТУ изменили вердикт: вывод по сравнению двух протоколов ---

/** Проверка главы в выводе сравнения: ключ и пункт нормы, который изменился. */
export interface VerdictChapterCheck {
  /** Ключ проверки как в diff. */
  check: string;
  /** Пункт нормы из протокола «стало»; undefined у проверки без пункта («общие»). */
  point?: string;
}

/** Проверка, которая есть только в одном протоколе: пункт добавился или исчез
 *  в данных норм. Среди изменившихся строк diff её нет — содержание норм по её
 *  главе всё равно менялось. */
export interface OneSidedChapterCheck extends VerdictChapterCheck {
  /** added — пункт появился в «стало», removed — исчез из «было». */
  change: "added" | "removed";
}

/** Глава ТУ с пунктами только одного протокола. */
export interface OneSidedChapter {
  chapter: string;
  checks: OneSidedChapterCheck[];
}

/** Направление изменения одной проверки между протоколами: нарушение ушло,
 *  нарушение появилось или результат тот же (изменились факт, порог, примечание
 *  или пункт нормы). */
export type CheckShift = "better" | "worse" | "same";

/** Затронутая проверка выводa сравнения: подпись для человека и её пункт нормы.
 *  Раздельными полями — печатный вид (таблица) берёт колонки отсюда, а текстовая
 *  фраза собирается той же записью; строка «подпись (пункт» обратно не разбирается. */
export interface AffectedCheckEntry {
  /** Подпись из словаря панели; ключ без словаря остаётся собой. */
  label: string;
  /** Пункт нормы этой проверки; undefined у проверки без пункта («общие»). */
  point?: string;
}

/** Затронутая проверка одной строкой для человека: подпись и пункт нормы в скобках.
 *  Проверка без пункта остаётся одной подписью — пустые скобки выглядели бы как
 *  потерянное значение. */
export function affectedCheckEntryText(entry: AffectedCheckEntry): string {
  return entry.point ? `${entry.label} (${entry.point})` : entry.label;
}

/** Затронутые проверки по направлению изменения каждой — подписи для человека с
 *  пунктом нормы. Плоский список не отвечает, что правка улучшила, а что
 *  сломала: эксперт вычитывает это по одной строке на проверку. */
export interface AffectedCheckShifts {
  /** Нарушение устранено между протоколами. */
  better: AffectedCheckEntry[];
  /** Нарушение появилось между протоколами. */
  worse: AffectedCheckEntry[];
  /** Результат тот же — изменились факт, порог, примечание или пункт нормы. */
  same: AffectedCheckEntry[];
}

/** Нарушение в результате проверки: код контракта сервера (FAILED/VIOLATION).
 *  Статусы вне оценки (не проводилась, не применялась) нарушением не считаются —
 *  переход в них не делает результат лучше или хуже. */
export function isViolationStatus(status?: string): boolean {
  if (!status) return false;
  const head = status.split("(")[0].trim().toUpperCase();
  return head === "FAILED" || head === "VIOLATION";
}

/** Направление изменения одной проверки между протоколами. */
export function checkShiftOf(before?: string, after?: string): CheckShift {
  const was = isViolationStatus(before);
  const now = isViolationStatus(after);
  if (was && !now) return "better"; // нарушение устранено
  if (!was && now) return "worse"; // нарушение появилось
  return "same"; // результат тот же или обе стороны вне оценки
}

/** Охват сверки по главе ТУ: сколько проверок в главе, сколько закрыто
 *  (пройдено) и процент охвата. Полнота сверки видна по главам, а не только
 *  изменившиеся пункты. */
export interface ChapterCoverage {
  chapter: string;
  /** Всего проверок главы в протоколе «стало». */
  checks: number;
  /** Из них закрыто — статус «пройдена» (PASSED/OK/ПРОВЕРЕНО). */
  closed: number;
  /** Неприменимых к этому вагону и грузу (NOT_APPLLICABLE): правило к данному
   *  случаю не относится и в знаменателе процента не участвует — иначе глава с
   *  неприменимыми правилами выглядела бы непокрытой. */
  not_applicable: number;
  /** Процент охвата: закрытые от применимых (checks − not_applicable), один знак
   *  после запятой. Все проверки неприменимы — охват полный. */
  percent: number;
}

/** Итог сводки охвата по всем главам: суммы и процент без неприменимых правил.
 *  Перечень глав сам по себе не отвечает, насколько сверка покрыта в целом. */
export interface CoverageTotal {
  checks: number;
  closed: number;
  not_applicable: number;
  /** Процент охвата: закрытые от применимых (checks − not_applicable). */
  percent: number;
}

/** Охват главы сравнением двух протоколов: сколько проверок главы затронуло
 *  сравнение и в каком проценте от всех проверок главы. Перечень пунктов сам по
 *  себе не говорит, много ли это для главы — три пункта из трёх и три из сорока
 *  выглядят в сводке одинаково. */
export interface ChapterShare {
  /** Затронутых проверок главы любыми изменениями (изменившиеся + появившиеся + исчезнувшие). */
  affected: number;
  /** Всего проверок главы в обоих протоколах (объединение ключей). */
  total: number;
  /** Процент охвата: affected / total, один знак после запятой. */
  percent: number;
}

/** Глава ТУ в выводе сравнения: её изменившиеся пункты между протоколами с номерами норм. */
export interface VerdictChapter {
  chapter: string;
  /** Проверки главы, изменившиеся между протоколами, каждая со своим пунктом нормы. */
  checks: VerdictChapterCheck[];
}

/** Вывод сравнения двух протоколов по главам ТУ: вердикт и главы, где он мог измениться. */
export interface VerdictChapterReport {
  /** План протокола «было» — со своим id вывод читается без экрана (аудит §11). */
  before_plan: string;
  /** План протокола «стало». */
  after_plan: string;
  before_verdict: ProtocolVerdict;
  after_verdict: ProtocolVerdict;
  /** Направление изменения вердикта между протоколами. */
  shift: TrendDirection;
  /** Главы с изменившимися пунктами — по ним видно, что двигало вердикт. */
  chapters: VerdictChapter[];
  /** Всего изменившихся проверок между протоколами (столько же, сколько строк в diff). */
  changed_checks: number;
  /** Итого затронутых глав ТУ среди изменившихся пунктов. */
  chapters_count: number;
  /** Главы с пунктами только одного протокола (добавились/исчезли): их нет
   *  среди изменившихся строк diff, но содержание норм по ним тоже менялось. */
  one_sided_chapters: OneSidedChapter[];
  /** Итого затронутых глав ТУ любыми изменениями: изменившиеся пункты +
   *  добавившиеся/исчезнувшие — полный охват правки по нормам. */
  affected_chapters_count: number;
  /** Сводка по главам ТУ с числом изменившихся проверок в каждой (глава → число). */
  by_chapter: Record<string, number>;
  /** Сводка по главам ТУ с числом ВСЕХ затронутых проверок в каждой: изменившиеся
   *  + появившиеся и исчезнувшие (глава → число). По одной этой сводке аудитор
   *  видит полный охват правки по нормам, не складывая by_chapter с
   *  one_sided_chapters вручную. */
  affected_by_chapter: Record<string, number>;
  /** Сводка полного охвата по главам ТУ с процентом охвата каждой главы:
   *  глава → затронуто / всего проверок главы / процент. Процент отвечает,
   *  много ли затронуто для главы: три пункта из трёх и три из сорока — разный
   *  масштаб правки, а в перечне выглядят одинаково. */
  affected_chapter_share: Record<string, ChapterShare>;
  /** Всего затронутых проверок любыми изменениями (изменившиеся + появившиеся +
   *  исчезнувшие) — тот же охват одним числом. */
  affected_checks_count: number;
  /** Сводка полного охвата по главам ТУ протокола «стало»: по каждой главе —
   *  число проверок, число закрытых и процент охвата. На экране и в пакете §11
   *  видна полнота сверки, а не только изменившиеся пункты. */
  chapter_coverage: ChapterCoverage[];
  /** Сводка полного охвата по главам ТУ протокола «было» — вторая сторона
   *  сравнения: видно, выросла покрытая доля главы после правки или упала. */
  chapter_coverage_before: ChapterCoverage[];
  /** Итог сводки охвата по всем главам (суммы и процент без неприменимых);
   *  протокол без проверок — null. */
  coverage_total: CoverageTotal | null;
  /** Итог сводки охвата по всем главам протокола «было» — вторая сторона
   *  сравнения: видно, вырос общий охват после правки или упал. */
  coverage_total_before: CoverageTotal | null;
  /** Проверки, которые были только в протоколе «было» — пункт исчез из данных норм. */
  only_before: string[];
  /** Проверки, которые есть только в протоколе «стало» — пункт добаввился в данные норм. */
  only_after: string[];
  /** Затронутые проверки по направлению изменения каждой (улучшение, ухудшение,
   *  изменение без смены результата) — подписи для человека с пунктом нормы. */
  affected_check_shifts: AffectedCheckShifts;
}

/** Статус проверки означает «неприменимо»: правило к этому вагону и грузу не
 *  относится (NOT_APPLLICABLE). В знаменателе процента охвата не участвует. */
function isNotApplicableStatus(status?: string): boolean {
  if (!status) return false;
  const head = status.split("(")[0].trim().toUpperCase();
  return head === "NOT_APPLICABLE";
}

/** Процент части от целого с одним знаком после запятой; нулевое целое — полный
 *  охват (делить не на что), а не деление на ноль. */
function percentOf(part: number, whole: number): number {
  if (whole <=  0) return  100;
  return Math.round((part / whole) *  1000) /  10;
}
/** Статус проверки означает «закрыта»: пройдена (PASSED/OK/ПРОВЕРЕНО). */
function isClosedStatus(status?: string): boolean {
  if (!status) return false;
  const head = status.split("(")[0].trim().toUpperCase();
  return head === "PASSED" || head === "OK" || head === "ПРОВЕРЕНО";
}

/** Сводка полного охвата по главам ТУ протокола: по каждой главе — число
 *  проверок, число закрытых и процент охвата. Главы идут по имени для
 *  стабильного вывода; пустой протокол даёт пустую сводку. */
export function chapterCoverageOf(protocol: ProtocolReport): ChapterCoverage[] {
  const byChapter = new Map<string, { checks: number; closed: number; not_applicable: number }>();
  for (const row of protocol.checks) {
    const chapter = chapterOf(row.norm_point ?? "");
    const cur = byChapter.get(chapter) ?? { checks: 0, closed: 0, not_applicable: 0 };
    cur.checks += 1;
    if (isClosedStatus(row.status)) cur.closed += 1;
    if (isNotApplicableStatus(row.status)) cur.not_applicable += 1;
    byChapter.set(chapter, cur);
  }
  return [...byChapter]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([chapter, { checks, closed, not_applicable }]) => ({
      chapter,
      checks,
      closed,
      not_applicable,
      // применимые — все проверки главы минус неприменимые; все неприменимы —
      // охват полный (делить не на что)
      percent: percentOf(closed, checks - not_applicable),
    }));
}

/** Итог сводки охвата: суммы по всем главам и процент без неприменимых правил.
 *  Пустая сводка — null (итог по нулю глав выглядел бы как факт). */
export function coverageTotalOf(coverage: ChapterCoverage[]): CoverageTotal | null {
  if (coverage.length ===  0) return null;
  const checks = coverage.reduce((n, c) => n + c.checks,  0);
  const closed = coverage.reduce((n, c) => n + c.closed,  0);
  const not_applicable = coverage.reduce((n, c) => n + c.not_applicable,  0);
  return { checks, closed, not_applicable, percent: percentOf(closed, checks - not_applicable) };
}

/** Направление изменения вердикта между протоколами (ранг как в динамике истории). */
function verdictShift(before: ProtocolVerdict, after: ProtocolVerdict): TrendDirection {
  if (before === after) return "same";
  return verdictRank(after) > verdictRank(before) ? "better" : "worse";
}

/** Вывод сравнения двух протоколов по главам ТУ: какие главы изменили вердикт.
 *  Сам вердикт плана считается целиком (гейты, нормы, нарушения), поэтому привязка к
 *  главе — по её изменившимся пунктам в diff; главы идут по имени для стабильного вывода,
 *  у каждой проверки главы указан её пункт нормы — видно, что внутри главы сдвинулось.
 *  Попутно — сводка by_chapter с числом изменившихся проверок в каждой главе, общий
 *  счётчик changed_checks и итоговый chapters_count (затронутых глав): эксперт видит
 *  масштаб правки по нормам одним взглядом. */
export function verdictChaptersOf(before: ProtocolReport, after: ProtocolReport): VerdictChapterReport {
  const diff = diffProtocols(before, after);
  // пункт главы берём из «стало», а утратил его там — из «было»: у КАЖДОЙ
  // затронутой проверки адрес в документе должен быть назван, иначе пакет §11
  // отдаёт подпись без пункта и эксперт ищет норму вручную
  const points = new Map(after.checks.map((r) => [r.check, r.norm_point]));
  for (const r of before.checks) {
    const known = points.get(r.check);
    if (known === undefined || known === "") points.set(r.check, r.norm_point);
  }
  const byChapter = new Map<string, VerdictChapterCheck[]>();
  for (const row of diff.rows) {
    const point = points.get(row.check);
    const chapter = chapterOf(point ?? "");
    byChapter.set(chapter, [
      ...(byChapter.get(chapter) ?? []),
      point ? { check: row.check, point } : { check: row.check },
    ]);
  }
  const chapters = [...byChapter]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([chapter, checks]) => ({ chapter, checks }));
  // пункты только одного протокола: добавляем и исчезнувшие. Их нет среди
  // изменившихся строк diff, но содержание норм по их главам менялось — сводка по
  // главам без них неполна (пункт из «было» для removed, из «стало» для added)
  const oneSided = new Map<string, OneSidedChapterCheck[]>();
  const addOneSided = (keys: string[], source: ProtocolReport, change: "added" | "removed") => {
    const points = new Map(source.checks.map((r) => [r.check, r.norm_point]));
    for (const key of keys) {
      const point = points.get(key);
      const chapter = chapterOf(point ?? "");
      oneSided.set(chapter, [
        ...(oneSided.get(chapter) ?? []),
        point ? { check: key, point, change } : { check: key, change },
      ]);
    }
  };
  addOneSided(diff.only_before, before, "removed");
  addOneSided(diff.only_after, after, "added");
  const one_sided_chapters = [...oneSided]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([chapter, checks]) => ({ chapter, checks }));
  // итоговый счётчик затронутых глав — по всем главам любых изменений
  const affectedChapters = new Set([...chapters.map((c) => c.chapter), ...one_sided_chapters.map((c) => c.chapter)]);
  // направление изменения каждой затронутой проверки: нарушение ушло — улучшение,
  // появилось — ухудшение, всё остальное (факт, порог, примечание, пункт нормы при
  // том же результате) — изменение без смены результата
  const statusBefore = new Map(before.checks.map((r) => [r.check, r.status]));
  const statusAfter = new Map(after.checks.map((r) => [r.check, r.status]));
  const better: AffectedCheckEntry[] = [];
  const worse: AffectedCheckEntry[] = [];
  const unchanged: AffectedCheckEntry[] = [];
  const pushShifted = (dir: CheckShift, entry: AffectedCheckEntry) => {
    if (dir === "better") better.push(entry);
    else if (dir === "worse") worse.push(entry);
    else unchanged.push(entry);
  };
  for (const ch of chapters.flatMap((c) => c.checks)) {
    pushShifted(checkShiftOf(statusBefore.get(ch.check), statusAfter.get(ch.check)), {
      label: checkLabel(ch.check, "") || ch.check,
      point: ch.point,
    });
  }
  for (const c of one_sided_chapters) {
    for (const ch of c.checks) {
      // пункт только одного протокола результатом не сравнивается — данных другой
      // стороны нет. Появившийся пункт сразу с нарушением — ухудшение новой схемы;
      // исчезнувший нельзя назвать улучшением: сервер перестал его проверять,
      // а эксперт прочитал бы это как устранённое нарушение
      const dir =
        ch.change === "added" ? checkShiftOf(undefined, statusAfter.get(ch.check)) : "same";
      pushShifted(dir, { label: checkLabel(ch.check, "") || ch.check, point: ch.point });
    }
  }
  return {
    before_plan: before.plan_id,
    after_plan: after.plan_id,
    before_verdict: before.verdict.verdict,
    after_verdict: after.verdict.verdict,
    shift: verdictShift(before.verdict.verdict, after.verdict.verdict),
    chapters,
    changed_checks: diff.rows.length,
    // итоговый счётчик затронутых глав — по нему видно масштаб правки, не пересчитывая
    // список глав на экране и в пакете
    chapters_count: chapters.length,
    one_sided_chapters,
    affected_chapters_count: affectedChapters.size,
    // затронутые проверки по направлению изменения каждой: подписи для человека с
    // пунктом нормы — пакет §11 отвечает, что стало лучше, что хуже и что
    // поменялось без последствий для результата
    affected_check_shifts: { better, worse, same: unchanged },
    // сводка по главам ТУ с числом изменившихся проверок в каждой
    by_chapter: Object.fromEntries(chapters.map((c) => [c.chapter, c.checks.length])),
    // сводка полного охвата: к изменившимся добавляем появившиеся и исчезнувшие —
    // иначе глава, которая только приобрела или потеряла пункт, в сводке не видна
    affected_by_chapter: Object.fromEntries(
      [...affectedChapters].sort((a, b) => a.localeCompare(b)).map((chapter) => [
        chapter,
        (chapters.find((c) => c.chapter === chapter)?.checks.length ?? 0) +
          (one_sided_chapters.find((c) => c.chapter === chapter)?.checks.length ?? 0),
      ]),
    ),
    affected_checks_count:
      diff.rows.length +
      one_sided_chapters.reduce((n, c) => n + c.checks.length, 0),
    // сводка полного охвата по главам протокола «стало»: сколько проверок в
    // каждой главе и сколько из них закрыто — процент охвата считаем от этого
    chapter_coverage: chapterCoverageOf(after),
    // охват по главам протокола «было» — вторая сторона сравнения: без неё
    // непонятно, выросла покрытая доля главы после правки или упала
    chapter_coverage_before: chapterCoverageOf(before),
    // итог охвата по всем главам: суммы и тот же процент без неприменимых —
    // перечень глав не отвечает, насколько сверка покрыта в целом
    coverage_total: coverageTotalOf(chapterCoverageOf(after)),
    // итог охвата по главам протокола «было» — та же сумма второй стороной
    // сравнения
    coverage_total_before: coverageTotalOf(chapterCoverageOf(before)),
    // процент охвата по главам: знаменатель — все проверки главы в обоих
    // протоколах (объединение ключей), чтобы исчезнувшая целиком глава давала
    // 100 %, а не деление на ноль
    affected_chapter_share: Object.fromEntries(
      [...affectedChapters].sort((a, b) => a.localeCompare(b)).map((chapter) => {
        const total = new Set(
          [...before.checks, ...after.checks]
            .filter((r) => chapterOf(r.norm_point ?? "") === chapter)
            .map((r) => r.check),
        ).size;
        const affected =
          (chapters.find((c) => c.chapter === chapter)?.checks.length ?? 0) +
          (one_sided_chapters.find((c) => c.chapter === chapter)?.checks.length ?? 0);
        return [
          chapter,
          {
            affected,
            total,
            // знаменатель не может быть нулём: глава попадает в сводку только с
            // проверками хотя бы одного протокола — ветка-страховка была бы
            // недостижимой и сводила бы покрытие ниже 100 %
            percent: Math.round((affected / total) *  1000) /  10,
          } satisfies ChapterShare,
        ];
      }),
    ),
    // проверки только одного протокола: их нет среди изменившихся строк diff,
    // но для сверки §11 это след правки данных норм — пункт исчез или добавился
    only_before: diff.only_before,
    only_after: diff.only_after,
  };
}

/** Ключи затронутых проверок вывода сравнения: изменившиеся (по порядку глав),
 *  затем появившиеся и исчезнувшие. Дубли не повторяем — проверка может быть и
 *  изменившейся, и односторонней только по одному полю, но ключ называем один раз. */
export function affectedCheckKeys(report: VerdictChapterReport): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  const add = (k: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    keys.push(k);
  };
  for (const c of report.chapters) for (const ch of c.checks) add(ch.check);
  for (const c of report.one_sided_chapters) for (const ch of c.checks) add(ch.check);
  return keys;
}

/** Те же затронутые проверки, но подписями для человека с пунктом нормы каждой:
 *  известным ключам — текст из словаря панели, незнакомым — сам ключ.
 *  Подставлять общее «проверка правил перевозки» значило бы потерять имя пункта
 *  в списке затронутых: пакет §11 читает эксперт, а «ct_height_above_rail» в
 *  перечне норм — жаргон. Пункт нормы назван у каждой — тот же состав, что и в
 *  категориях изменений, иначе два списка затронутых проверок расходятся. */
export function affectedCheckLabels(report: VerdictChapterReport): string[] {
  return affectedCheckEntries([
    ...report.chapters.flatMap((c) => c.checks),
    ...report.one_sided_chapters.flatMap((c) => c.checks),
  ]);
}

/** Затронутые проверки по категориям изменений, подписями для человека и с
 *  пунктом нормы каждой проверки. Плоский список не говорит, какой пункт
 *  сдвинулся, а какой добавился данными норм: категории видны только на экране,
 *  по пакету их приходится угадывать. Подпись без пункта нормы не отвечает,
 *  какое место документа изменилось, — эксперт листает ТУ в поисках строки. */
export interface AffectedCheckGroups {
  /** Изменившиеся между протоколами (есть в обоих, факт или статус сдвинулся). */
  changed: string[];
  /** Появившиеся в данных норм (есть только в «стало»). */
  appeared: string[];
  /** Исчезнувшие из данных норм (есть только в «было»). */
  disappeared: string[];
}

/** Затронутая проверка словами для человека: подпись из словаря панели и её
 *  пункт нормы в скобках. Проверка без пункта («общие») остаётся одной подписью —
 *  пустые скобки выглядели бы как потерянное значение. */
export function affectedCheckEntry(check: string, point?: string): string {
  const label = checkLabel(check, "") || check;
  return point ? `${label} (${point})` : label;
}

/** Подписи затронутых проверок без дублей: ключ называем один раз, даже если он
 *  попал в вывод дважды (ручная сборка отчёта), пункт берём у первого вхождения. */
export function affectedCheckEntries(checks: VerdictChapterCheck[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of checks) {
    if (seen.has(c.check)) continue;
    seen.add(c.check);
    out.push(affectedCheckEntry(c.check, c.point));
  }
  return out;
}
export function affectedCheckGroups(report: VerdictChapterReport): AffectedCheckGroups {
  return {
    changed: affectedCheckEntries(report.chapters.flatMap((c) => c.checks)),
    appeared: affectedCheckEntries(
      report.one_sided_chapters.flatMap((c) => c.checks.filter((x) => x.change === "added")),
    ),
    disappeared: affectedCheckEntries(
      report.one_sided_chapters.flatMap((c) => c.checks.filter((x) => x.change === "removed")),
    ),
  };
}

/** Затронутые проверки одной строкой по направлению изменения каждой: нарушение
 *  ушло — улучшение, появилось — ухудшение, остальное — изменение без смены
 *  результата. Пустая категория не печатается. Экран сверки и пакет §11 берут
 *  текст отсюда одинаково — иначе пакет и экран расходятся в формулировках. */
export function affectedChecksShiftsPhrase(shifts: AffectedCheckShifts): string {
  const text = (entries: AffectedCheckEntry[]) => entries.map(affectedCheckEntryText).join(", ");
  const parts: string[] = [];
  if (shifts.better.length >  0) parts.push(`улучшение — ${text(shifts.better)}`);
  if (shifts.worse.length >  0) parts.push(`ухудшение — ${text(shifts.worse)}`);
  if (shifts.same.length >  0) parts.push(`без смены результата — ${text(shifts.same)}`);
  return parts.length >  0 ? `затронутые проверки по итогу правки: ${parts.join("; ")}` : "";
}

/** Затронутые проверки одной строкой по категориям изменений, с подписями для
 *  человека и пунктом нормы каждой проверки. Плоский список не говорит, какой
 *  пункт сдвинулся, а какой добавился данными норм; пустая категория не
 *  печатается. Экран сверки и пакет §11 берут текст отсюда одинаково — иначе
 *  пакет и экран расходятся в формулировках. */
export function affectedChecksPhrase(groups: AffectedCheckGroups): string {
  const parts: string[] = [];
  if (groups.changed.length >  0) parts.push(`изменились — ${groups.changed.join(", ")}`);
  if (groups.appeared.length >  0) parts.push(`появились — ${groups.appeared.join(", ")}`);
  if (groups.disappeared.length >  0) parts.push(`исчезли — ${groups.disappeared.join(", ")}`);
  return parts.length >  0 ? `затронутые проверки: ${parts.join("; ")}` : "";
}

// --- «Почему» изменился протокол: сравнение метаданных двух планов ---

export interface PlanReason {
  /** Поле плана, которое изменилось. */
  field: string;
  /** Подпись поля словами. */
  label: string;
  before?: string;
  after?: string;
}

function ver(v: Record<string, unknown>, key: string): string | undefined {
  const val = v[key];
  return val === undefined || val === null ? undefined : String(val);
}

/** Причины различия протоколов: какая правка плана могла изменить проверки. */
export function explainProtocols(before: ProtocolReport, after: ProtocolReport): PlanReason[] {
  const out: PlanReason[] = [];
  if (before.wagon_id !== after.wagon_id) {
    out.push({ field: "wagon_id", label: "другая модель вагона", before: before.wagon_id, after: after.wagon_id });
  }
  const pairs: [string, string][] = [
    ["seed", "другой сид расчёта"],
    ["input_hash", "изменён вход расчёта (груз/параметры, хэш)"],
    ["norms", "другая редакция норм"],
    ["solver", "другой решатель"],
  ];
  for (const [key, label] of pairs) {
    const b = ver(before.versions, key);
    const a = ver(after.versions, key);
    if (b !== a) out.push({ field: key, label, before: b, after: a });
  }
  if (before.checks.length !== after.checks.length) {
    out.push({
      field: "checks_count",
      label: "изменилось число проверок",
      before: String(before.checks.length),
      after: String(after.checks.length),
    });
  }
  return out;
}

/** Почему изменилась конкретная строка diff: пункт сменился в данных норм или план пересчитан. */
export function rowReason(row: ProtocolDiffRow, reasons: PlanReason[]): string {
  if (row.changes.some((c) => c.field === "norm_point")) return "пункт норматива изменился в данных сервера";
  if (reasons.length > 0) return reasons.map((r) => r.label).join("; ");
  return "пересчёт плана без смены входных параметров";
}

// --- Итоговый вердикт по схеме: автоматический подсчёт по результатам пунктов ---

export type ProtocolVerdict = "ACCEPTED" | "ACCEPTED_WITH_NOTES" | "REJECTED";

export const VERDICT_LABEL: Record<ProtocolVerdict, string> = {
  ACCEPTED: "принята",
  ACCEPTED_WITH_NOTES: "принята с замечаниями",
  REJECTED: "отклонена",
};

/** Подпись направления вердикта между протоколами (все направления перечислены).
 *  Один источник для экрана сверки и пакета §11: иначе пакет и экран расходятся в
 *  формулировках, а пакет читают без экрана. */
export const VERDICT_SHIFT_LABEL: Record<TrendDirection, string> = {
  better: "стало лучше",
  worse: "стало хуже",
  same: "без изменений",
};

export interface VerdictResult {
  verdict: ProtocolVerdict;
  label: string;
  /** Причины вердикта: что именно повлияло на решение. */
  reasons: string[];
}

/** Статус проверки «нужны данные из первоисточника» — замечание, не отказ.
 *  Только про паспортный остаток: «ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ» (нормы
 *  устойчивости) — условие отчёта ТУ, а не пробел данных, и считать его в
 *  паспортный остаток значит врать в причине замечания. */
function needsDataStatus(status: unknown): boolean {
  return typeof status === "string" && /ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА/i.test(status);
}

/** Статус проверки «требуется расчёт устройств с дополнительными нагрузками»:
 *  условие отчёта ТУ на участке запаса устойчивости при жёстком креплении. */
function needsCalcStatus(status: unknown): boolean {
  return typeof status === "string" && /ТРЕБУЕТСЯ РАСЧЁТ/i.test(status);
}

/** Вердикт по плану: отклонена при нарушениях/проваленных гейтах, с замечаниями при
 *  предупреждениях, неполных данных или неполном размещении, иначе принята.
 *  Неполное размещение (PARTIALLY_PLACED с невошедшими местами) — замечание, а не
 *  молчаливая «принята»: цель «максимум вместимого» его допускает, но протокол
 *  экспертизы обязан назвать, что груз размещён не весь. */
export function verdictOf(plan: Plan): VerdictResult {
  const reject: string[] = [];
  // отказ с размещёнными местами — не «план не построен»: раскладка есть, план не
  // выпускают нормы (думпкар с нарушенными нормами массы — приёмка зоны «думпкар»)
  if (plan.result_status === "NO_PLAN" || (plan.result_status === "FAILED" && plan.placed.length === 0)) {
    reject.push("план не построен");
  }
  if (plan.result_status === "FAILED" && plan.placed.length > 0) {
    reject.push("расчёт завершился отказом — план не выпущен нормами");
  }
  if (plan.gate1_status === "FAILED") reject.push("гейт 1 (размещение) не пройден");
  if (plan.gate2_status === "FAILED") reject.push("гейт 2 (крепление) не пройден");
  if (plan.norms.norms_status === "VIOLATION") reject.push("нормативный гейт: есть нарушения");
  if (plan.failure_reason.length > 0) reject.push(`нарушений, блокирующих выдачу: ${plan.failure_reason.length}`);
  if (reject.length > 0) return { verdict: "REJECTED", label: VERDICT_LABEL.REJECTED, reasons: reject };

  const notes: string[] = [];
  // груз размещён не весь: цель расчёта это допускает, вердикт — обязан назвать
  const unplaced = Array.isArray(plan.unplaced) ? plan.unplaced : [];
  const unplacedCount = unplaced.reduce((n, u) => n + (Number.isFinite(u.quantity) ? u.quantity : 0), 0);
  if (unplacedCount >  0) {
    notes.push(`груз размещён не весь — не разместилось мест: ${unplacedCount}`);
  }
  if (plan.norms.norms_status === "INSUFFICIENT_DATA" || plan.norms.norms_status === "ERROR") {
    notes.push("нормативный гейт проведён не полностью");
  }
  if (plan.warnings && plan.warnings.length > 0) notes.push(`предупреждений: ${plan.warnings.length}`);
  const checks = Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
  const needData = checks.filter((c) => needsDataStatus((c as Record<string, unknown>).status)).length;
  if (needData > 0) notes.push(`проверок требуют данных из первоисточника: ${needData}`);
  // расчёт устройств с доп. нагрузками — отдельная причина, её не путаем с остатком
  const needCalc = checks.filter((c) => needsCalcStatus((c as Record<string, unknown>).status)).length;
  if (needCalc > 0) notes.push(`проверок требуют расчёта устройств с дополнительными нагрузками: ${needCalc}`);
  if (notes.length > 0)
    return { verdict: "ACCEPTED_WITH_NOTES", label: VERDICT_LABEL.ACCEPTED_WITH_NOTES, reasons: notes };
  return { verdict: "ACCEPTED", label: VERDICT_LABEL.ACCEPTED, reasons: [] };
}

// --- Подпись эксперта на протоколе (хранится локально, попадает в JSON и печать) ---

export interface ExpertSignature {
  expert: string;
  date: string;
}

const SIGN_KEY = "norms-expert-signature";

/** Подпись из localStorage; повреждённый/чужой кэш — null (подпишем заново). */
export function loadSignature(): ExpertSignature | null {
  try {
    const raw = localStorage.getItem(SIGN_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<ExpertSignature>;
    if (p && typeof p.expert === "string" && typeof p.date === "string") return { expert: p.expert, date: p.date };
    return null;
  } catch {
    return null;
  }
}

/** Сохранить подпись; недоступный localStorage (приватный режим) — молча пропускаем. */
export function saveSignature(s: ExpertSignature): void {
  try {
    localStorage.setItem(SIGN_KEY, JSON.stringify(s));
  } catch {
    // подпись останется только на экране — протокол всё равно можно подписать
  }
}

/** Дата сегодня строкой ГГГГ-ММ-ДД для поля даты подписи. */
export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

// --- История подписанных протоколов: экспертиза не начинается с нуля каждый раз ---

export interface SignedProtocolEntry {
  plan_id: string;
  wagon_id: string;
  /** Код вердикта (ProtocolVerdict); из localStorage может прийти любой — проверяем. */
  verdict: string;
  expert: string;
  date: string;
  /** Момент записи (ISO). */
  at: string;
  /** Снапшот статусов проверок плана на момент подписи: ключ проверки → статус.
   *  Нужен для динамики вердиктов: на каких пунктах стало лучше/хуже. */
  checks: Record<string, string>;
  /** Снапшот пунктов норматива: ключ проверки → сырой norm_point (для разбивки по главам). */
  points: Record<string, string>;
}

const HISTORY_KEY = "norms-signed-history";
/** Сколько записей храним: история не должна расти бесконечно. */
const HISTORY_LIMIT = 50;

/** История подписанных протоколов из localStorage; битый кэш — пустой список. */
export function loadSignedHistory(): SignedProtocolEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw) as unknown;
    if (!Array.isArray(p)) return [];
    return p
      .filter(
        (e): e is SignedProtocolEntry =>
          !!e &&
          typeof e === "object" &&
          typeof (e as SignedProtocolEntry).plan_id === "string" &&
          typeof (e as SignedProtocolEntry).expert === "string" &&
          typeof (e as SignedProtocolEntry).date === "string" &&
          typeof (e as SignedProtocolEntry).verdict === "string" &&
          typeof (e as SignedProtocolEntry).wagon_id === "string" &&
          !!(e as SignedProtocolEntry).checks &&
          typeof (e as SignedProtocolEntry).checks === "object",
      )
      .map((e) => ({
        ...e,
        // старые записи без снапшота пунктов — с пустым points
        points: e.points && typeof e.points === "object" ? e.points : {},
      }));
  } catch {
    return [];
  }
}

/** Снапшот статусов проверок плана: ключ (имя/формула) → сырой статус. */
export function checksSnapshot(plan: Plan): Record<string, string> {
  const checks = Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
  const out: Record<string, string> = {};
  checks.forEach((c, i) => {
    const raw = c as Record<string, unknown>;
    const key = String(raw.name ?? raw.formula ?? `check-${i}`);
    out[key] = typeof raw.status === "string" ? raw.status : "";
  });
  return out;
}

/** Снапшот пунктов норматива: ключ проверки → сырой norm_point (для разбивки по главам). */
export function pointsSnapshot(plan: Plan): Record<string, string> {
  const checks = Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
  const out: Record<string, string> = {};
  checks.forEach((c, i) => {
    const raw = c as Record<string, unknown>;
    const key = String(raw.name ?? raw.formula ?? `check-${i}`);
    out[key] = typeof raw.norm_point === "string" ? raw.norm_point : "";
  });
  return out;
}

/** Глава ТУ из пункта норматива: «ЦМ-943 гл. 10 п. 10.4.1» → «глава 10»; без главы — «общие». */
export function chapterOf(normPoint: string): string {
  const m = /гл\.\s*(\d+(?:\.\d+)*)/i.exec(normPoint);
  return m ? `глава ${m[1]}` : "общие";
}

/** Записать подписанный протокол в историю (последним); дубликат подряд не добавляем.
 *  Возвращает обновлённый список. */
export function recordSignedProtocol(plan: Plan, signature: ExpertSignature): SignedProtocolEntry[] {
  const expert = signature.expert.trim();
  if (expert === "") return loadSignedHistory();
  const entry: SignedProtocolEntry = {
    plan_id: plan.plan_id,
    wagon_id: plan.wagon_id,
    verdict: verdictOf(plan).verdict,
    expert,
    date: signature.date,
    at: new Date().toISOString(),
    checks: checksSnapshot(plan),
    points: pointsSnapshot(plan),
  };
  const history = loadSignedHistory().filter(
    (e) => !(e.plan_id === entry.plan_id && e.expert === entry.expert && e.date === entry.date),
  );
  history.push(entry);
  const trimmed = history.slice(-HISTORY_LIMIT);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // недоступный localStorage — история останется только в состоянии экрана
  }
  return trimmed;
}

/** Порядок показа истории: сначала последние протоколы — по дате подписи свежее выше,
 *  при равной дате худший вердикт выше (его разбирают первым), при равных дате и
 *  вердикте — более поздняя запись выше. Исходный список не меняется. */
export function sortSignedHistory(history: SignedProtocolEntry[]): SignedProtocolEntry[] {
  return [...history].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.verdict !== b.verdict) return verdictRank(a.verdict) - verdictRank(b.verdict);
    if (a.at !== b.at) return a.at < b.at ? 1 : -1;
    return 0;
  });
}

/** Диапазон дат подписи для отбора истории; пустая граница — без ограничения с этой стороны. */
export interface HistoryDateRange {
  from: string;
  to: string;
}

/** Отбор истории подписанных протоколов по диапазону дат подписи (границы включительно):
 *  эксперт оставляет только протоколы выбранного периода, остальные не удаляются.
 *  Исходный список не меняется. */
export function filterHistoryByDateRange(
  history: SignedProtocolEntry[],
  range: HistoryDateRange,
): SignedProtocolEntry[] {
  const from = range.from.trim();
  const to = range.to.trim();
  return history.filter((e) => (from === "" || e.date >= from) && (to === "" || e.date <= to));
}

// --- Динамика вердиктов по волнам: стало лучше или хуже, на каких пунктах ---

/** Ранг вердикта для сравнения: выше = лучше. */
function verdictRank(v: string): number {
  if (v === "REJECTED") return 0;
  if (v === "ACCEPTED") return 2;
  return 1; // ACCEPTED_WITH_NOTES и неизвестные — середина
}

export type TrendDirection = "better" | "worse" | "same";

export interface TrendChange {
  check: string;
  before: string;
  after: string;
}

export interface TrendStep {
  from: SignedProtocolEntry;
  to: SignedProtocolEntry;
  direction: TrendDirection;
  /** Пункты, статус которых изменился между волнами. */
  changed: TrendChange[];
  /** Сколько пунктов изменилось (changed.length). */
  changed_count: number;
  /** Разбивка изменившихся пунктов по главам ТУ: глава → число пунктов. */
  chapters: Record<string, number>;
}

/** Динамика по волнам (подряд идущим подписанным протоколам): направление вердикта
 *  и изменившиеся пункты. */
export function trendOf(history: SignedProtocolEntry[]): TrendStep[] {
  const steps: TrendStep[] = [];
  for (let i = 1; i < history.length; i++) {
    const from = history[i - 1];
    const to = history[i];
    const rf = verdictRank(from.verdict);
    const rt = verdictRank(to.verdict);
    const direction: TrendDirection = rt > rf ? "better" : rt < rf ? "worse" : "same";
    const changed: TrendChange[] = [];
    const chapters: Record<string, number> = {};
    const keys = new Set([...Object.keys(from.checks), ...Object.keys(to.checks)]);
    for (const k of keys) {
      const b = from.checks[k];
      const a = to.checks[k];
      if (b !== a) {
        changed.push({ check: k, before: b ?? "—", after: a ?? "—" });
        // глава пункта — из снапшота «было», если там пусто — из «стало»
        const point = from.points[k] || to.points[k] || "";
        const chapter = chapterOf(point);
        chapters[chapter] = (chapters[chapter] ?? 0) + 1;
      }
    }
    steps.push({ from, to, direction, changed, changed_count: changed.length, chapters });
  }
  return steps;
}

/** Машиночитаемая сводка истории для владельца: состояние экспертизы одним взглядом. */
export interface HistorySummary {
  total: number;
  by_verdict: Record<string, number>;
  first_verdict: string | null;
  last_verdict: string | null;
  /** Направление от первой волны к последней. */
  direction: TrendDirection | "none";
  /** Всего изменившихся пунктов по всем волнам. */
  changed_points: number;
  /** Разбивка всех изменившихся пунктов по главам ТУ. */
  chapters: Record<string, number>;
}

/** Сводка по истории подписанных протоколов. */
export function summarizeHistory(history: SignedProtocolEntry[]): HistorySummary {
  const byVerdict: Record<string, number> = {};
  for (const e of history) byVerdict[e.verdict] = (byVerdict[e.verdict] ?? 0) + 1;
  const trend = trendOf(history);
  // общее направление: от первой волны к последней; пустая история — «none»
  let direction: TrendDirection | "none" = "none";
  if (history.length > 0) {
    const rf = verdictRank(history[0].verdict);
    const rt = verdictRank(history[history.length - 1].verdict);
    direction = rt > rf ? "better" : rt < rf ? "worse" : "same";
  }
  const chapters: Record<string, number> = {};
  let changedPoints = 0;
  for (const s of trend) {
    changedPoints += s.changed_count;
    for (const [ch, n] of Object.entries(s.chapters)) chapters[ch] = (chapters[ch] ?? 0) + n;
  }
  return {
    total: history.length,
    by_verdict: byVerdict,
    first_verdict: history.length > 0 ? history[0].verdict : null,
    last_verdict: history.length > 0 ? history[history.length - 1].verdict : null,
    direction,
    changed_points: changedPoints,
    chapters,
  };
}

/** Экспорт всей истории протоколов одним машиночитаемым файлом (со сводкой для владельца). */
export function exportHistory(history: SignedProtocolEntry[]): {
  protocol: "signed-history";
  version: 1;
  exported_at: string;
  count: number;
  summary: HistorySummary;
  entries: SignedProtocolEntry[];
} {
  return {
    protocol: "signed-history",
    version: 1,
    exported_at: new Date().toISOString(),
    count: history.length,
    summary: summarizeHistory(history),
    entries: history,
  };
}

/** Имя файла экспорта истории. */
export function historyFileName(): string {
  return `история-протоколов-${todayStr()}.json`;
}
