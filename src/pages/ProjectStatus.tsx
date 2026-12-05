// Страница состояния проекта для владельца (экспертиза §11, roadmap-v2 §3.4 п. 3):
// живые цифры из API — моделей в каталоге, расхождения редакций нормативов,
// остаток меток «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА» и факт последнего прогона гейтов
// (статусы гейтов последнего рассчитанного плана из аудит-трейла).
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { ResultStatus } from "../api/types";
import { GATE_STATUS_LABEL, NORMS_STATUS_LABEL, STATUS_LABEL, statusChip } from "../components/status";
import { OPEN_KIND_SUMMARY_LABEL, PRODUCTION_STATUS_LABEL, wagonKindLabel } from "../components/labels";
import { formatAuditDate } from "./historyText";

/** Строка аудит-трейла: статус приходит кодом контракта. */
interface AuditRow {
  plan_id: string;
  wagon_id: string;
  created: string;
  result_status: ResultStatus;
}

/** Блок-обёртка с состояниями запроса: загрузка / отказ с повтором / содержимое. */
function QueryBlock(props: {
  title: string;
  query: { isPending: boolean; isError: boolean; refetch: () => void };
  children: React.ReactNode;
}) {
  return (
    <section className="panel" aria-label={props.title}>
      <div className="head">
        <h2>{props.title}</h2>
      </div>
      <div className="body pad">
        {props.query.isPending && <p className="muted">Загрузка…</p>}
        {props.query.isError && (
          <p className="error" role="alert">
            Данные недоступны
            <button className="btn ghost sm" onClick={() => props.query.refetch()} aria-label={`Повторить запрос: ${props.title}`}>
              Повторить
            </button>
          </p>
        )}
        {!props.query.isPending && !props.query.isError && props.children}
      </div>
    </section>
  );
}

export function ProjectStatus() {
  const stateQ = useQuery({ queryKey: ["catalog-state"], queryFn: () => api.catalogState() });
  const revisionsQ = useQuery({ queryKey: ["revisions"], queryFn: () => api.revisions() });
  const gapsQ = useQuery({ queryKey: ["passport-gaps"], queryFn: () => api.passportGaps() });
  const auditQ = useQuery({ queryKey: ["audit"], queryFn: () => api.audit() });

  // последний план аудит-трейла — по нему показываем факт последнего прогона гейтов
  const rows = Array.isArray(auditQ.data) ? (auditQ.data as AuditRow[]) : [];
  const latest = rows.length > 0 ? rows[0] : null;
  const planQ = useQuery({
    queryKey: ["plan", latest?.plan_id ?? ""],
    queryFn: () => api.planById(latest!.plan_id),
    enabled: !!latest,
  });

  const state = stateQ.data;
  const revisions = revisionsQ.data;
  const gaps = gapsQ.data;
  const plan = planQ.data;

  return (
    <div className="workspace">
      <QueryBlock title="Модели вагонов в каталоге" query={stateQ}>
        {state && (
          <p>
            Всего моделей: <b>{state.total}</b>{" "}
            ({Object.entries(state.by_type)
              // род парка словами, как в остальной панели: «covered: 50» владельцу
              // ничего не говорит, а словарь панели подпись уже несёт
              .map(([t, n]) => `${wagonKindLabel(t) || t}: ${n}`)
              .join(", ")});
            подтверждены вторым источником: {state.second_source_covered}/{state.second_source_total};
            годы выпуска известны: {state.years_known};
            статусы выпуска:{" "}
            {Object.entries(state.production_status)
              .map(([k, n]) => `${PRODUCTION_STATUS_LABEL[k] ?? k}: ${n}`)
              .join(", ")}.
            {/* открытый парк — по родам: «open: 206» не отвечало, сколько в нём
                платформ, полувагонов и думкаров */}
            {state.by_open_kind && Object.keys(state.by_open_kind).length > 0 && (
              <> Из них открытого подвижного состава:{" "}
                {Object.entries(state.by_open_kind)
                  .map(([k, n]) => `${OPEN_KIND_SUMMARY_LABEL[k] ?? k}: ${n}`)
                  .join(", ")}.</>
            )}
          </p>
        )}
      </QueryBlock>

      <QueryBlock title="Расхождения редакций нормативов" query={revisionsQ}>
        {revisions && (
          <>
            <p>
              Сверка редакций:{" "}
              <b>{revisions.report.ok ? "расхождений нет" : "есть расхождения — см. строки ниже"}</b>
              {revisions.report.date ? ` · дата прогона: ${revisions.report.date}` : ""}
            </p>
            <ul>
              {(revisions.report.items ?? []).map((it) => (
                <li key={it.file} title={it.file}>
                  {it.ok ? "ок" : "РАСХОЖДЕНИЕ"} — {it.note}
                </li>
              ))}
            </ul>
            <p className="muted small">
              Документы: {Object.entries(revisions.documents).map(([k, v]) => `${k} — ${v}`).join("; ")}
            </p>
          </>
        )}
      </QueryBlock>

      <QueryBlock title="Остаток меток «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА»" query={gapsQ}>
        {gaps && (
          <p>
            Осталось меток: <b>{gaps.total}</b>
            {Object.keys(gaps.by_field).length > 0 &&
              ` (${Object.entries(gaps.by_field).map(([f, n]) => `${f}: ${n}`).join(", ")})`}
          </p>
        )}
      </QueryBlock>

      <QueryBlock title="Факт последнего прогона гейтов" query={auditQ}>
        {!latest && <p className="muted">Планов в аудит-трейле пока нет — гейты ещё не прогонялись.</p>}
        {latest && (
          <p>
            Последний план: <span className="mono">{latest.plan_id}</span> · вагон{" "}
            <span className="mono">{latest.wagon_id}</span> · {formatAuditDate(latest.created)} ·{" "}
            {statusChip(STATUS_LABEL, latest.result_status).text}
          </p>
        )}
        {latest && planQ.isPending && <p className="muted">Загрузка статусов гейтов…</p>}
        {latest && planQ.isError && <p className="error" role="alert">Статусы гейтов плана недоступны</p>}
        {latest && plan && (
          <p>
            Гейт 1 (размещение): {statusChip(GATE_STATUS_LABEL, plan.gate1_status).text} · гейт 2 (крепление):{" "}
            {statusChip(GATE_STATUS_LABEL, plan.gate2_status).text} · нормативный гейт:{" "}
            {statusChip(NORMS_STATUS_LABEL, plan.norms.norms_status).text}
          </p>
        )}
      </QueryBlock>
    </div>
  );
}
