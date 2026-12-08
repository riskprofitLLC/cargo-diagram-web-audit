// Экран сверки схемы погрузки с нормативом (экспертиза §11 плана, roadmap-v2 §3.4 п. 3):
// по каждому проверяемому пункту ТУ ЦМ-943 — факт, порог, результат и цитата на
// первоисточник (документ + редакция + пункт) в каждой строке, чтобы эксперт подписывал
// протокол не лезя в код и не покидая экран. Выгрузка протокола: JSON + печать.
// Сравнение протоколов двух планов (до/после правки) — diff по проверкам.
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { loadOfflinePlans } from "../api/offline";
import type { Plan, ResultStatus } from "../api/types";
import {
  affectedCheckGroups,
  affectedChecksPhrase,
  affectedChecksShiftsPhrase,
  TU_DOC_FILE,
  buildProtocol,
  checkView,
  citationText,
  diffProtocols,
  explainProtocols,
  exportHistory,
  filterHistoryByDateRange,
  historyFileName,
  loadSignature,
  loadSignedHistory,
  protocolFileName,
  recordSignedProtocol,
  rowReason,
  sortSignedHistory,
  saveSignature,
  todayStr,
  trendOf,
  verdictChaptersOf,
  verdictOf,
  VERDICT_LABEL,
  VERDICT_SHIFT_LABEL,
  type ExpertSignature,
  type HistoryDateRange,
  type NormCheckView,
  type ProtocolChange,
  type ProtocolDiffRow,
  type ProtocolField,
  type SignedProtocolEntry,
} from "./normsChecks";
import {
  buildExpertisePacket,
  checklistOf,
  comparePrintViewOf,
  compareSummaryOf,
  packetFileName,
  statusSnapshotOf,
} from "./expertisePacket";
import { COMPLIANCE_LABEL, GATE_STATUS_LABEL, NORMS_STATUS_LABEL, statusChip } from "../components/status";
import { cargoNameOf, failureChip, failureReasonNote, unplacedAction, unplacedChip } from "../components/reasons";
import { Hint } from "../components/Hint";
import { DataTable, EmptyState, Panel } from "../components/ui";
import type { Column } from "../components/ui";

interface Props {
  plan: Plan | null;
  onOpenCalc: () => void;
}

/** Строка аудит-трейла: для списка планов, с которыми можно сравнить протокол. */
interface AuditRow {
  plan_id: string;
  wagon_id: string;
  created: string;
  result_status: ResultStatus;
}

/** План для сравнения: сначала офлайн-кэш браузера, иначе — сервер по plan_id. */
/** Откуда брать план для сравнения: список показывает один план двумя
 *  вариантами — «(сервер)» и «(офлайн)», и выбор пользователя обязан что-то
 *  значить. Раньше источник игнорировался и кэш побеждал всегда: серверный
 *  вариант молча подставлял сохранённую копию, и сравнение шло против
 *  устаревшего плана, подписанного как серверный. */
export type ComparePlanSource = "server" | "offline";

export async function loadComparePlan(
  planId: string,
  source: ComparePlanSource = "offline",
): Promise<Plan> {
  if (source === "offline") {
    const local = loadOfflinePlans().find((p) => p.plan_id === planId);
    if (local) return local;
  }
  return api.planById(planId);
}

/** Подпись поля изменения в таблице diff (все поля diff перечислены). */
const DIFF_FIELD_LABEL: Record<ProtocolField, string> = {
  status: "результат",
  fact: "факт",
  limit: "порог",
  note: "примечание",
  norm_point: "пункт",
};

/** Заголовок шага экрана норм с номером; номер вне текста — подписи не меняются. */
function StepHead({ num, title }: { num?: number; title?: string }) {
  return (
    <div className="norms-step-head">
      {num !== undefined && (
        <span className="norms-step-num" aria-hidden="true">
          {num}
        </span>
      )}
      <h3 className="step-title">{title}</h3>
    </div>
  );
}

/** Свёрнутый блок экрана норм: заголовок с номером на виду, тело раскрывается по запросу.
 * Тело остаётся в DOM — протокол на бумаге печатается целиком (print.css его раскрывает). */
function NormsFold({
  num,
  title,
  open,
  onToggle,
  children,
}: {
  num?: number;
  title?: string;
  open?: boolean;
  onToggle?: () => void;
  children?: ReactNode;
}) {
  return (
    <section className={`norms-fold${open ? " open" : ""}`}>
      <div className="norms-fold-head">
        <StepHead num={num} title={title} />
        <button
          type="button"
          className="btn ghost sm norms-fold-toggle"
          aria-expanded={open}
          onClick={onToggle}
        >
          {open ? "Свернуть" : "Раскрыть"}
        </button>
      </div>
      <div className={`norms-fold-body${open ? "" : " collapsed"}`}>{children}</div>
    </section>
  );
}
export function NormsVerification({ plan, onOpenCalc }: Props) {
  // редакция ТУ ЦМ-943 из /v1/norms/revisions — фолбэк для проверок без своей редакции
  const revisionsQ = useQuery({ queryKey: ["revisions"], queryFn: () => api.revisions() });
  const fallbackEdition = revisionsQ.data?.documents?.[TU_DOC_FILE];
  // plans, с которыми можно сравнить: серверный аудит + офлайн-кэш браузера
  const auditQ = useQuery({ queryKey: ["audit"], queryFn: () => api.audit() });
  // данные для пакета экспертизы §11: габариты вагона и срез состояния проекта
  // (ключи запросов общие с экранами выгрузки и статуса — кэш react-query общий)
  const wagonQ = useQuery({
    queryKey: ["wagon", plan?.wagon_id ?? ""],
    queryFn: () => api.wagon(plan!.wagon_id),
    enabled: !!plan,
  });
  const stateQ = useQuery({ queryKey: ["catalog-state"], queryFn: () => api.catalogState() });
  const gapsQ = useQuery({ queryKey: ["passport-gaps"], queryFn: () => api.passportGaps() });
  // выбранный для сравнения план вместе с источником: один и тот же план бывает
  // и на сервере, и в офлайн-кэше — выбор варианта должен что-то значить
  const [compareSel, setCompareSel] = useState<{ id: string; source: ComparePlanSource } | null>(null);
  // подпись эксперта: из localStorage, по умолчанию дата сегодня; попадает в JSON и печать
  const [signature, setSignature] = useState<ExpertSignature>(
    () => loadSignature() ?? { expert: "", date: todayStr() },
  );
  // история подписанных протоколов: подхватываем из localStorage при открытии экрана
  const [history, setHistory] = useState<SignedProtocolEntry[]>(() => loadSignedHistory());
  // отбор истории по диапазону дат подписи: эксперт оставляет период разбора
  const [range, setRange] = useState<HistoryDateRange>({ from: "", to: "" });
  // чек-лист §11 и история протоколов свёрнуты по умолчанию: эксперт открывает их по запросу
  const [openChecklist, setOpenChecklist] = useState(false);
  const [openHistory, setOpenHistory] = useState(false);
  // показываем сначала последние протоколы; динамика и выгрузка считаются по хронологии записи
  const shownHistory = useMemo(() => sortSignedHistory(filterHistoryByDateRange(history, range)), [history, range]);
  // период задан — есть что сбрасывать и над чем показывать счётчик отобранного
  const rangeActive = range.from !== "" || range.to !== "";
  // динамика вердиктов по волнам — из истории
  const trend = useMemo(() => trendOf(history), [history]);
  const updateSignature = (patch: Partial<ExpertSignature>) =>
    setSignature((prev) => {
      const next = { ...prev, ...patch };
      saveSignature(next);
      // протокол подписан (ФИО введено) — записываем в историю сразу, в обработчике
      if (plan && next.expert.trim() !== "") {
        setHistory(recordSignedProtocol(plan, next));
      }
      return next;
    });
  // выбранный для сравнения план: сначала ищем в офлайн-кэше, иначе — на сервере
  const otherQ = useQuery({
    queryKey: ["compare-plan", compareSel?.id ?? "", compareSel?.source ?? ""],
    queryFn: () => loadComparePlan(compareSel!.id, compareSel!.source),
    enabled: !!compareSel,
  });

  // хуки до раннего возврата: views считаем и для null-плана (пустой список)
  const views = useMemo(() => {
    const checks = plan && Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
    return checks.map((c, i) => checkView(c as Record<string, unknown>, i, fallbackEdition));
  }, [plan, fallbackEdition]);

  const auditRows = Array.isArray(auditQ.data) ? (auditQ.data as AuditRow[]) : [];
  const offlinePlans = loadOfflinePlans();
  // выпадающий список: текущий план исключён, офлайн-планы помечены
  // вариант несёт источник: значение option уникально (id + источник), иначе два
  // варианта одного плана неразличимы в select
  const compareOptions = [
    ...auditRows
      .filter((r) => r.plan_id !== plan?.plan_id)
      .map((r) => ({ id: r.plan_id, source: "server" as ComparePlanSource, label: `${r.plan_id} · ${r.wagon_id} (сервер)` })),
    ...offlinePlans
      .filter((p) => p.plan_id !== plan?.plan_id)
      .map((p) => ({ id: p.plan_id, source: "offline" as ComparePlanSource, label: `${p.plan_id} · ${p.wagon_id} (офлайн)` })),
  ];
  const compare = useMemo(() => {
    if (!plan || !compareSel || !otherQ.data) return null;
    const beforeP = buildProtocol(otherQ.data, fallbackEdition);
    const afterP = buildProtocol(plan, fallbackEdition, signature);
    const chapters = verdictChaptersOf(beforeP, afterP);
    return {
      diff: diffProtocols(beforeP, afterP),
      reasons: explainProtocols(beforeP, afterP),
      chapters,
      // затронутые проверки подписями для человека с пунктом нормы каждой — тем
      // же текстом, что уходит в пакет §11 (один источник на экран и пакет)
      phrase: affectedChecksPhrase(affectedCheckGroups(chapters)),
      // те же проверки по направлению изменения каждой: что правка улучшила,
      // что ухудшила и что поменялось без последствий для результата
      shiftsPhrase: affectedChecksShiftsPhrase(chapters.affected_check_shifts),
      // сводка сравнения одним объектом — тем же сборщиком, что уходит в пакет
      // §11 полем compare_summary (единый источник состава)
      summary: compareSummaryOf(chapters),
      // печатный вид той же сводки готовыми строками и группами — карточка на
      // экране и пакет §11 показывают один и тот же вид
      printView: comparePrintViewOf(compareSummaryOf(chapters)!),
    };
  }, [plan, compareSel, otherQ.data, fallbackEdition, signature]);

  // охват по главам протокола «было» — вторая сторона сравнения на экране
  const beforeCoverage = useMemo(
    () => new Map((compare?.chapters.chapter_coverage_before ?? []).map((c) => [c.chapter, c])),
    [compare],
  );

  if (!plan) {
    return (
      <div className="workspace">
        <div className="empty center">
          <EmptyState title="План ещё не рассчитан — не с чем сверяться с нормативом">
            <div className="muted">
              Сначала постройте схему погрузки на вкладке «Расчёт» или откройте сохранённый план в «Истории».
            </div>
            <p className="norms-toolbar">
              <button className="btn" onClick={onOpenCalc}>
                К расчёту
              </button>
            </p>
          </EmptyState>
        </div>
      </div>
    );
  }

  // итоговый вердикт по схеме — автоматический подсчет по результатам пунктов (план уже не null)
  const verdict = verdictOf(plan);

  // номера шагов по фактическому составу экрана: без нарушений или без
  // невошедших мест дырки в нумерации не появляется
  const hasViolations = plan.failure_reason.length >  0;
  const hasUnplaced = plan.unplaced.length >  0;
  const stepVerdict =  1;
  const stepViolations = hasViolations ? stepVerdict +  1 : undefined;
  const stepUnplaced = hasUnplaced ? stepVerdict + (hasViolations ?  2 :  1) : undefined;
  const stepCompare = stepVerdict + (hasViolations ?  1 :  0) + (hasUnplaced ?  1 :  0) +  1;
  const stepChecks = stepCompare +  1;
  const stepChecklist = stepChecks +  1;
  const stepHistory = stepChecklist +  1;

  // срез состояния проекта и чек-лист §11 — общие для пакета экспертизы и показа на экране
  const statusSnap = statusSnapshotOf(stateQ.data, revisionsQ.data, gapsQ.data, auditRows[0]);
  const checklist = checklistOf({
    signed: signature.expert.trim() !== "",
    compared: !!compare,
    hasStatus: statusSnap !== null,
    edition: fallbackEdition,
    // пункт «эталонная сверка» называет план сравнения и масштаб правки — на
    // экране тем же текстом, что уйдёт в пакет экспертизы
    comparePlanId: compare ? compare.diff.before_plan : undefined,
    changedChecks: compare ? compare.chapters.changed_checks : undefined,
    chaptersCount: compare ? compare.chapters.chapters_count : undefined,
    // затронутые проверки, а не только главы — масштаб правки в пунктах норм
    affectedChecksCount: compare ? compare.chapters.affected_checks_count : undefined,
    // и сами ключи затронутых проверок — пункт называет, какие пункты норм
    // двигались, а не только сколько их и в каких главах
    // затронутые проверки подписями для человека и по категориям изменений —
    // тем же текстом, что уйдёт в пакет экспертизы
    affectedCheckGroups: compare ? affectedCheckGroups(compare.chapters) : undefined,
    // те же проверки по направлению изменения каждой — экран и пакет §11
    // получают примечание пункта из одного места
    affectedCheckShifts: compare ? compare.chapters.affected_check_shifts : undefined,
    // рубрика сравнения словами: вердикт сверки и его направление — на экране
    // тем же текстом, что уйдёт в пакет экспертизы
    verdictShift: compare
      ? {
          before: VERDICT_LABEL[compare.chapters.before_verdict],
          after: VERDICT_LABEL[compare.chapters.after_verdict],
          direction: compare.chapters.shift,
        }
      : undefined,
    // раздельные счётчики появившихся и исчезнувших пунктов — три категории
    // изменений названы числами, а не одним итогом
    appearedChecksCount: compare ? compare.chapters.only_after.length : undefined,
    disappearedChecksCount: compare ? compare.chapters.only_before.length : undefined,
    // общий охват сверки одной строкой — тем же текстом, что уйдёт в пакет.
    // Назван для обоих протоколов: без стороны «было» непонятно, вырос охват
    // после правки или упал
    coveragePercent: compare ? (compare.chapters.coverage_total?.percent ?? null) : null,
    coveragePercentBefore: compare ? (compare.chapters.coverage_total_before?.percent ?? null) : null,
    affectedChaptersCount: compare ? compare.chapters.affected_chapters_count : undefined,
  });

  // пакет экспертизы §11 одним JSON: протокол + DXF-метаданные + срез статуса + чек-лист
  const downloadPacket = () => {
    const packet = buildExpertisePacket({
      plan,
      fallbackEdition,
      signature,
      wagon: wagonQ.data,
      manifestUrl: api.manifestUrl(plan.plan_id),
      state: stateQ.data,
      revisions: revisionsQ.data,
      gaps: gapsQ.data,
      lastAudit: auditRows[0],
      history,
      compared: !!compare,
      comparePlan: otherQ.data,
    });
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = packetFileName(plan.plan_id);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // вся история протоколов — одним JSON-файлом (собирается на клиенте)
  const downloadHistory = () => {
    const blob = new Blob([JSON.stringify(exportHistory(history), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = historyFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // протокол собирается из плана на клиенте — отдельного запроса и ключа не нужно
  const downloadProtocol = () => {
    const blob = new Blob([JSON.stringify(buildProtocol(plan, fallbackEdition, signature), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = protocolFileName(plan.plan_id);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // колонки таблиц экрана описываем данными единой базой DataTable
  const checkColumns: Column<NormCheckView>[] = [
    { key: "title", header: "Проверка", cell: (v) => <span title={v.titleHint}>{v.title}</span> },
    {
      key: "point",
      header: "Пункт норматива (цитата)",
      // цитата на первоисточник в каждой строке: документ + редакция + пункт
      cell: (v) => <span title={v.normPoint}>{citationText(v.normPoint, v.edition) ?? v.normPoint ?? "—"}</span>,
    },
    {
      key: "fact",
      header: "Факт",
      cell: (v) => (
        <>
          {v.fact ?? "—"}
          {v.inputs && <div className="muted small">входные: {v.inputs}</div>}
        </>
      ),
    },
    { key: "limit", header: "Порог (допуск)", cell: (v) => v.limit ?? "—" },
    {
      key: "status",
      header: "Результат",
      cell: (v) => <span title={v.statusHint}>{v.status ?? "трассировка формулы"}</span>,
    },
    { key: "note", header: "Примечание", cell: (v) => v.note ?? "—" },
  ];
  const historyColumns: Column<SignedProtocolEntry>[] = [
    { key: "plan", header: "План", cell: (h) => <span className="mono">{h.plan_id}</span> },
    { key: "wagon", header: "Вагон", cell: (h) => <span className="mono">{h.wagon_id}</span> },
    {
      key: "verdict",
      header: "Вердикт",
      cell: (h) => VERDICT_LABEL[h.verdict as keyof typeof VERDICT_LABEL] ?? h.verdict,
    },
    { key: "expert", header: "Эксперт", cell: (h) => h.expert },
    { key: "date", header: "Дата", cell: (h) => h.date },
  ];
  // строка diff — пара «проверка + изменение поля»; плоский список для единой таблицы
  const diffColumns: Column<{ row: ProtocolDiffRow; change: ProtocolChange }>[] = [
    { key: "check", header: "Проверка", cell: (x) => x.row.title },
    { key: "field", header: "Поле", cell: (x) => DIFF_FIELD_LABEL[x.change.field] },
    { key: "before", header: "Было", cell: (x) => x.change.before ?? "—" },
    { key: "after", header: "Стало", cell: (x) => x.change.after ?? "—" },
    { key: "why", header: "Почему", cell: (x) => rowReason(x.row, compare?.reasons ?? []) },
  ];

  return (
    <div className="workspace">
      {/* на бумаге шапка приложения скрыта — у протокола свой заголовок листа */}
      <div className="print-head">
        <b>Протокол сверки схемы погрузки с нормативом (ТУ ЦМ-943)</b> · план {plan.plan_id} · вагон {plan.wagon_id} ·{" "}
        вердикт: {verdict.label} · эксперт: {signature.expert.trim() !== "" ? signature.expert : "________________"} ·
        дата подписи: {signature.date}
      </div>
      <Panel
        className="norms-verification"
        title="Сверка схемы погрузки с нормативом"
        actions={
          <span className="muted">
            план <span className="mono">{plan.plan_id}</span> · вагон{" "}
            <span className="mono">{plan.wagon_id}</span>
          </span>
        }
      >
        {/* шаг 1 — вердикт сверки: то, чем эксперт подписывает протокол */}
        <section className="form-step norms-step" aria-label="Вердикт сверки">
          <StepHead num={stepVerdict} title="Вердикт сверки" />
          <p>
            {/* статусы гейтов и норм — словами через общие словари, коды — в подсказках */}
            <span className="chip" title={`гейт 1: ${plan.gate1_status}`}>
              {statusChip(GATE_STATUS_LABEL, plan.gate1_status).text}
            </span>{" "}
            <span className="chip" title={`гейт 2: ${plan.gate2_status}`}>
              {statusChip(GATE_STATUS_LABEL, plan.gate2_status).text}
            </span>{" "}
            <span className="chip" title={`нормативный гейт: ${plan.norms.norms_status}`}>
              {statusChip(NORMS_STATUS_LABEL, plan.norms.norms_status).text}
            </span>{" "}
            <span className="chip" title={`вид схемы: ${plan.norms.compliance_status}`}>
              {statusChip(COMPLIANCE_LABEL, plan.norms.compliance_status).text}
            </span>{" "}
            {/* итоговый вердикт по схеме — отдельным чипом, причины ниже */}
            <span className="chip" title={`вердикт: ${verdict.verdict} — ${verdict.reasons.join("; ")}`}>
              вердикт: {verdict.label}
            </span>
          </p>
          {verdict.reasons.length > 0 && <p className="muted small">Причины вердикта: {verdict.reasons.join("; ")}</p>}
          <p className="muted small">
            Проверено пунктов: {views.length}.{" "}
            <Hint text="По каждому пункту: факт, порог (допуск), результат и цитата на первоисточник (документ + редакция + пункт). Строки без статуса — трассировки формул. Протокол скачивается в JSON или печатается; ниже — сравнение с другим планом (до/после правки)." />
          </p>
          <p className="norms-toolbar">
            <button className="btn" onClick={downloadProtocol}>
              Скачать протокол (JSON)
            </button>{" "}
            <button className="btn ghost" onClick={downloadPacket}>
              Скачать пакет экспертизы (JSON)
            </button>{" "}
            <button className="btn ghost" onClick={() => window.print()}>
              Печать протокола
            </button>
          </p>
          {/* подпись эксперта прямо на экране — протокол подписывается без экспорта вовне */}
          <p className="norms-sign">
            <label>
              Эксперт (ФИО):{" "}
              <input
                aria-label="ФИО эксперта"
                value={signature.expert}
                onChange={(e) => updateSignature({ expert: e.target.value })}
                placeholder="Фамилия Имя Отчество"
              />
            </label>{" "}
            <label>
              Дата подписи:{" "}
              <input
                aria-label="Дата подписи"
                type="date"
                value={signature.date}
                onChange={(e) => updateSignature({ date: e.target.value })}
              />
            </label>
          </p>
        </section>

        {/* шаг 2 — нарушения: то, что блокирует выдачу плана */}
        {plan.failure_reason.length > 0 && (
          <section className="form-step norms-step" aria-label="Нарушения">
            <StepHead num={stepViolations} title="Нарушения (блокируют выдачу плана)" />
            <ul>
              {plan.failure_reason.map((f) => {
                // причина отказа словами (v298): код говорит ЧТО не так, reason — ПОЧЕМУ
                const note = failureReasonNote(f.reason);
                return (
                  <li key={f.code} title={f.code}>
                    {failureChip(f.code).text}
                    {f.value !== undefined && f.value !== null ? ` — значение: ${f.value}` : ""}
                    {note && <div className="muted small">Причина: {note}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* шаг 3 — невошедшие места: протокол и пакет §11 несут их списком (v127), но на
            экране сверки эксперт видел только вердикт «принята с замечаниями» —
            подписывать протокол, не видя, что именно не поместилось, нельзя */}
        {plan.unplaced.length > 0 && (
          <section className="form-step norms-step" aria-label="Не вошло">
            <StepHead num={stepUnplaced} title="Не вошло (не поместилось)" />
            <ul>
              {plan.unplaced.map((u, i) => (
                <li key={i} title={u.reason ?? ""}>
                  <b title={u.type_id}>{cargoNameOf(u.type_id)}</b>: {u.quantity} шт — {unplacedChip(u.reason).text}
                  {/* причина названа — рядом практический шаг, что изменить */}
                  <span className="muted small"> Что сделать: {unplacedAction(u.reason)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* шаг 4 — сравнение протоколов двух планов: что дала правка */}
        <section className="form-step norms-step" aria-label="Сравнение протоколов">
          <StepHead num={stepCompare} title="Сравнение протоколов (до/после правки)" />
          {compareOptions.length > 0 ? (
            <p className="norms-toolbar">
              <label>
                Сравнить с планом:{" "}
                <select
                  aria-label="План для сравнения протоколов"
                  value={compareSel ? `${compareSel.source}:${compareSel.id}` : ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!v) { setCompareSel(null); return; }
                    const [source, ...rest] = v.split(":");
                    setCompareSel({ id: rest.join(":"), source: source as ComparePlanSource });
                  }}
                >
                  <option value="">— не выбран —</option>
                  {compareOptions.map((o) => (
                    <option key={`${o.source}:${o.id}`} value={`${o.source}:${o.id}`}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </p>
          ) : (
            <EmptyState title="Других планов пока нет — сравним, когда появится второй расчёт." />
          )}
          {compareSel && otherQ.isPending && <p className="muted">Загрузка второго плана…</p>}
          {compareSel && otherQ.isError && (
            <p className="error" role="alert">
              Второй план недоступен
            </p>
          )}
          {compare && (
            <div>
              <p>
                Было: <span className="mono">{compare.diff.before_plan}</span> → стало:{" "}
                <span className="mono">{compare.diff.after_plan}</span> · изменено проверок: {compare.diff.rows.length},
                только в «было»: {compare.diff.only_before.length}, только в «стало»: {compare.diff.only_after.length}
              </p>
              {/* сводка сравнения одной карточкой — тот же состав, что уходит в
                  пакет §11 полем compare_summary */}
              {compare.printView &&
                (() => {
                  // печатный вид берём локальной константой: внутри таблицы
                  // обращение к полю сравнения не сужается и падает типами
                  const printView = compare.printView;
                  return (
                    <section className="panel compare-summary" aria-label={printView.title}>
                  {/* заголовок несёт рубрику сравнения: вердикт «было» → «стало» и
                      направление сдвига — по печатному виду её видно без чтения тела */}
                  <div className="head">
                    <h4>
                      {printView.title}: {printView.verdict_line}
                    </h4>
                  </div>
                  <div className="body pad">
                    <p className="muted small">{printView.plans_line}</p>
                    {/* итог правки по нормам одной строкой: числа появившихся и
                        исчезнувших пунктов, счётчик затронутых глав и общий охват
                        сверки для ОБОИХ протоколов — без стороны «было» непонятно,
                        вырос охват после правки или упал */}
                    <p className="muted small">{printView.summary_line}</p>
                    {/* печатный вид затронутых проверок таблицей, сгруппированной по
                        направлению изменения каждой: у рубрики свой подзаголовок с
                        числом проверок, у проверки — подпись для человека и пункт
                        нормы отдельными колонками. Пустая рубрика не печатается */}
                    <table className="data">
                      <thead>
                        <tr>
                          {printView.columns.map((col) => (
                            <th key={col} scope="col">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      {printView.groups.map((group) => (
                        <tbody key={group.direction_label}>
                          <tr className="group-head">
                            <th scope="rowgroup" colSpan={3}>
                              {group.direction_label} — проверок: {group.count}
                            </th>
                          </tr>
                          {group.rows.map((entry) => (
                            <tr key={`${group.direction_label}:${entry.label}:${entry.point ?? ""}`}>
                              <td>{group.direction_label}</td>
                              <td>{entry.label}</td>
                              <td>{entry.point ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      ))}
                    </table>
                  </div>
                    </section>
                  );
                })()}
              {/* вывод по главам ТУ: какие главы изменили вердикт между протоколами */}
              {/* вердикт сверки и его направление названы карточкой сводки выше —
                  повторять их строкой здесь значило бы дублировать одну рубрику */}
              <h4>Какие главы ТУ изменили вердикт</h4>
              {/* сводка по главам ТУ с числом изменившихся проверок в каждой и
                  итоговым счётчиком затронутых глав */}
              <p className="muted small">
                Изменилось проверок: {compare.chapters.changed_checks} · затронуто глав ТУ:{" "}
                {compare.chapters.chapters_count}
                {Object.keys(compare.chapters.by_chapter).length > 0 &&
                  ` (по главам ТУ: ${Object.entries(compare.chapters.by_chapter)
                    .map(([ch, n]) => `${ch} — ${n}`)
                    .join("; ")})`}
                {/* затронутые проверки словами с пунктом нормы каждой — тот же
                    текст, что уйдёт в пакет экспертизы §11 */}
                {compare.phrase !== "" && `; ${compare.phrase}`}
                {compare.shiftsPhrase !== "" && `; ${compare.shiftsPhrase}`}
              </p>
              {compare.chapters.chapters.length > 0 ? (
                <ul>
                  {compare.chapters.chapters.map((c) => (
                    <li key={c.chapter}>
                      {c.chapter}:{" "}
                      {c.checks.map((x) => (x.point ? `${x.check} — ${x.point}` : x.check)).join(", ")}
                    </li>
                  ))}
                </ul>
              ) : compare.chapters.one_sided_chapters.length > 0 ? (
                /* изменившихся строк нет, но пункты появились или исчезли в данных норм —
                   «пункты не изменились» врало бы при таком списке ниже */
                <p className="muted">
                  Изменившихся пунктов нет, но в данных норм пункты появились или исчезли — вердикт между
                  протоколами не двигался.
                </p>
              ) : (
                <p className="muted">Пункты проверок не изменились — вердикт между протоколами не двигался.</p>
              )}
              {compare.chapters.chapters.length > 0 && compare.chapters.shift === "same" && (
                <p className="muted small">Вердикт при этом не изменился — правки не задели блокирующие пункты.</p>
              )}
              {/* пункты только одного протокола: главы, где норма добавилась или
                  исчезла — их нет среди изменившихся строк diff, но содержание норм
                  по этим главам менялось */}
              {compare.chapters.one_sided_chapters.length > 0 && (
                <>
                  <h4>Пункты только в одном протоколе</h4>
                  <ul>
                    {compare.chapters.one_sided_chapters.map((c) => (
                      <li key={c.chapter}>
                        {c.chapter}:{" "}
                        {c.checks
                          .map((x) =>
                            x.change === "added"
                              ? `появился ${x.point ? `${x.check} — ${x.point}` : x.check}`
                              : `исчез ${x.point ? `${x.check} — ${x.point}` : x.check}`,
                          )
                          .join(", ")}
                      </li>
                    ))}
                  </ul>
                  <p className="muted small">
                    Итого затронуто глав ТУ с учётом появившихся и исчезнувших пунктов:{" "}
                    {compare.chapters.affected_chapters_count}
                    {Object.keys(compare.chapters.affected_by_chapter).length > 0 &&
                      ` (по главам ТУ с учётом появившихся и исчезнувших пунктов: ${Object.entries(
                        compare.chapters.affected_chapter_share,
                      )
                        // процент охвата главы берём из сводки долей: три пункта из
                        // трёх и три из сорока — разный масштаб правки, а в перечне
                        // выглядят одинаково
                        .map(([ch, share]) => `${ch} — ${share.affected} из ${share.total} (${share.percent}%)`)
                        .join("; ")})`}
                    {`, всего затронутых проверок: ${compare.chapters.affected_checks_count}`}
                  </p>
                </>
              )}
              {/* сводка полного охвата по главам ТУ: по каждой главе — число
                  проверок, число закрытых и процент охвата. Полнота сверки видна
                  на экране, а не только в машинном пакете §11 */}
              {compare.chapters.chapter_coverage.length > 0 && (
                <>
                  <h4>Охват сверки по главам ТУ</h4>
                  <ul>
                    {compare.chapters.chapter_coverage.map((c) => {
                      // охват той же главы в протоколе «было»: сравнение двух
                      // протоколов показывает обе стороны, иначе непонятно,
                      // выросла покрытая доля после правки или упала
                      const was = beforeCoverage.get(c.chapter);
                      return (
                        <li key={c.chapter}>
                          {c.chapter}: проверок {c.checks}, закрыто {c.closed}
                          {c.not_applicable > 0 && ` (неприменимых ${c.not_applicable})`} — охват {c.percent}%
                          {was ? ` (было ${was.percent}%)` : " (главы не было в «было»)"}
                        </li>
                      );
                    })}
                  </ul>
                  {/* главы, исчезнувшие из протокола целиком: среди строк
                      покрытия их не видно (перечислен только протокол «стало»),
                      хотя пункты норм по ним тоже пропали */}
                  {(() => {
                    const afterChapters = new Set(
                      compare.chapters.chapter_coverage.map((c) => c.chapter),
                    );
                    const gone = compare.chapters.chapter_coverage_before.filter(
                      (c) => !afterChapters.has(c.chapter),
                    );
                    return gone.length > 0 ? (
                      <p className="muted small">
                        Глав нет в протоколе {"«"}стало{"»"} (исчезли вместе со своими пунктами):{" "}
                        {gone.map((c) => `${c.chapter} — охват был ${c.percent}%`).join("; ")}
                      </p>
                    ) : null;
                  })()}
                  {/* итог охвата по всем главам: перечень глав не отвечает,
                      насколько сверка покрыта в целом */}
                  {compare.chapters.coverage_total && (
                    <p className="muted small">
                      Итого по всем главам: проверок {compare.chapters.coverage_total.checks}, закрыто{" "}
                      {compare.chapters.coverage_total.closed}
                      {compare.chapters.coverage_total.not_applicable >  0 &&
                        ` (неприменимых ${compare.chapters.coverage_total.not_applicable})`}{" "}
                      — охват {compare.chapters.coverage_total.percent}%
                      {/* итог назван и для «было»: без него непонятно, вырос общий
                          охват после правки или упал */}
                      {compare.chapters.coverage_total_before
                        ? ` (было ${compare.chapters.coverage_total_before.percent}%)`
                        : " (протокол «было» без проверок)"}
                    </p>
                  )}
                  <p className="muted small">
                    Итого затронуто глав ТУ: {compare.chapters.affected_chapters_count}
                  </p>
                </>
              )}
              {/* почему изменилось: различия метаданных планов (вагон, сид, хэш входа, редакция норм) */}
              {compare.reasons.length > 0 ? (
                <div>
                  <h4>Почему изменилось:</h4>
                  <ul>
                    {compare.reasons.map((r) => (
                      <li key={r.field}>
                        <b>{r.label}</b>
                        {` (было: ${r.before ?? "—"} → стало: ${r.after ?? "—"})`}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="muted">Входные параметры планов совпадают — различия только в результате расчёта.</p>
              )}
              {compare.diff.rows.length > 0 ? (
                <DataTable
                  columns={diffColumns}
                  rows={compare.diff.rows.flatMap((r) => r.changes.map((change) => ({ row: r, change })))}
                  rowKey={(x) => `${x.row.check}:${x.change.field}`}
                />
              ) : (
                <EmptyState title="Проверки не изменились." />
              )}
              {compare.diff.only_before.length > 0 && (
                <p className="muted small">Только в «было»: {compare.diff.only_before.join(", ")}</p>
              )}
              {compare.diff.only_after.length > 0 && (
                <p className="muted small">Только в «стало»: {compare.diff.only_after.join(", ")}</p>
              )}
            </div>
          )}
        </section>
        {/* поштучные проверки протокола: факт, порог, результат и цитата в каждой строке */}
        <section className="form-step norms-step" aria-label="Проверки протокола">
          <StepHead num={stepChecks} title="Проверки протокола" />
          {views.length > 0 ? (
            <DataTable columns={checkColumns} rows={views} rowKey={(v) => v.key} />
          ) : (
            <EmptyState title="Сервер не передал поштучных проверок для этого плана." />
          )}
        </section>

        {/* чек-лист §11 свёрнут по умолчанию: эксперт раскрывает его по запросу */}
        <NormsFold
          num={stepChecklist}
          title="Чек-лист экспертизы §11"
          open={openChecklist}
          onToggle={() => setOpenChecklist((v) => !v)}
        >
          <ul>
            {checklist.map((c) => (
              <li key={c.item}>
                <span className="chip" title={c.artifact}>
                  {c.status === "ready" ? "готово" : "ожидает"}
                </span>{" "}
                {c.item} — {c.artifact}. <span className="muted small">{c.note}</span>
                {/* цитата на первоисточник в каждом пункте чек-листа: документ + редакция + пункт ТУ */}
                <div className="muted small">Первоисточник: {c.citation}</div>
              </li>
            ))}
          </ul>
        </NormsFold>

        {/* история подписанных протоколов свёрнута по умолчанию: раскрывается по запросу */}
        <NormsFold
          num={stepHistory}
          title="История подписанных протоколов"
          open={openHistory}
          onToggle={() => setOpenHistory((v) => !v)}
        >
          <p className="muted small">
            Сначала последние: по дате подписи свежее выше, при равной дате — худший вердикт выше.
          </p>
          {/* отбор истории по диапазону дат подписи: эксперт оставляет период разбора */}
          <p className="norms-toolbar">
            <label>
              Дата подписи с{" "}
              <input
                aria-label="Дата истории с"
                type="date"
                value={range.from}
                onChange={(e) => setRange((prev) => ({ ...prev, from: e.target.value }))}
              />
            </label>{" "}
            <label>
              по{" "}
              <input
                aria-label="Дата истории по"
                type="date"
                value={range.to}
                onChange={(e) => setRange((prev) => ({ ...prev, to: e.target.value }))}
              />
            </label>{" "}
            {rangeActive && (
              <button className="btn ghost" onClick={() => setRange({ from: "", to: "" })}>
                Сбросить период
              </button>
            )}
          </p>
          {history.length > 0 && (
            <p className="muted small">
              Показано {shownHistory.length} из {history.length} протоколов
              {rangeActive ? " за выбранный период" : ""}.
            </p>
          )}
          <p className="norms-toolbar">
            <button className="btn ghost" onClick={downloadHistory} disabled={history.length === 0}>
              Скачать историю протоколов (JSON)
            </button>
          </p>
          {history.length === 0 && (
            <EmptyState title="Подписанных протоколов пока нет — подпишите текущий, и он появится здесь." />
          )}
          {history.length > 0 && shownHistory.length === 0 && (
            <EmptyState title="За выбранный период протоколов нет — измените даты или сбросьте период." />
          )}
          {shownHistory.length > 0 && (
            <DataTable
              columns={historyColumns}
              rows={shownHistory}
              rowKey={(h, i) => `${h.plan_id}:${h.at}:${i}`}
            />
          )}
          {history.length >= 2 ? (
            <div>
              <h4>Динамика вердиктов по волнам</h4>
              <ul>
                {trend.map((s, i) => (
                  <li key={`${s.from.plan_id}→${s.to.plan_id}:${i}`}>
                    <span className="mono">{s.from.plan_id}</span> (
                    {VERDICT_LABEL[s.from.verdict as keyof typeof VERDICT_LABEL] ?? s.from.verdict}) →{" "}
                    <span className="mono">{s.to.plan_id}</span> (
                    {VERDICT_LABEL[s.to.verdict as keyof typeof VERDICT_LABEL] ?? s.to.verdict}):{" "}
                    <b>{VERDICT_SHIFT_LABEL[s.direction]}</b>
                    {s.changed_count > 0 && (
                      <span>
                        {" "}
                        · изменилось пунктов: {s.changed_count}
                        {Object.keys(s.chapters).length > 0 && (
                          <span>
                            {" "}
                            (по главам:{" "}
                            {Object.entries(s.chapters)
                              .map(([ch, n]) => `${ch} — ${n}`)
                              .join("; ")}
                            )
                          </span>
                        )}
                        {": "}
                        {s.changed.map((c) => `${c.check}: ${c.before} → ${c.after}`).join("; ")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            history.length === 1 && (
              <p className="muted">Нужен минимум второй подписанный протокол, чтобы видеть динамику вердиктов.</p>
            )
          )}
        </NormsFold>

      </Panel>
    </div>
  );
}
