// Страница состояния проекта для владельца (экспертиза §11, roadmap-v2 §3.4 п. 3):
// живые цифры из API — моделей в каталоге, расхождения редакций нормативов,
// остаток меток «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА» и факт последнего прогона гейтов
// (статусы гейтов последнего рассчитанного плана из аудит-трейла).
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { ResultStatus } from "../api/types";
import { GATE_STATUS_LABEL, NORMS_STATUS_LABEL, STATUS_LABEL, statusChip } from "../components/status";
import { OPEN_KIND_SUMMARY_LABEL, PRODUCTION_STATUS_LABEL, normsDocLabel, wagonKindLabel } from "../components/labels";
import { formatAuditDate } from "./historyText";
// подписи полей остатка — тот же словарь, что у панели «Паспортные данные»
import { FIELD_LABEL } from "../components/PassportGapsPanel";
import { DataTable, EmptyState, Panel } from "../components/ui";

/** Строка аудит-трейла: статус приходит кодом контракта. */
interface AuditRow {
  plan_id: string;
  wagon_id: string;
  created: string;
  result_status: ResultStatus;
}

/** Строка сверки редакций нормативов с сервера. */
interface RevisionItem {
  file: string;
  ok: boolean;
  note: string;
}

/** Блок-обёртка с состояниями запроса: загрузка / отказ с повтором / содержимое. */
function QueryBlock(props: {
  title: string;
  query: { isPending: boolean; isError: boolean; refetch: () => void };
  children: React.ReactNode;
}) {
  return (
    <Panel title={props.title}>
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
    </Panel>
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
    <div className="workspace status-page">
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
                платформ, полувагонов и думпкаров */}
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
            <p className="panel-summary">
              <span>
                Сверка редакций:{" "}
                <b>{revisions.report.ok ? "расхождений нет" : "есть расхождения — см. строки ниже"}</b>
              </span>
              {revisions.report.date ? <span className="muted small">дата прогона: {revisions.report.date}</span> : null}
            </p>
            {(revisions.report.items ?? []).length > 0 ? (
              /* документ назван словами общего словаря; имя файла данных —
                 только в подсказке строки, владельцу оно не нужно */
              <DataTable<RevisionItem>
                rows={revisions.report.items ?? []}
                rowKey={(it) => it.file}
                columns={[
                  {
                    key: "doc",
                    header: "Документ",
                    cell: (it) => <span title={`файл данных: ${it.file}`}>{normsDocLabel(it.file)}</span>,
                  },
                  {
                    key: "result",
                    header: "Результат сверки",
                    // короткое слово не рвём по слогам в узкой колонке
                    cell: (it) => <span className="cell-nowrap">{it.ok ? "ок" : "РАСХОЖДЕНИЕ"}</span>,
                  },
                  { key: "note", header: "Пояснение", cell: (it) => it.note },
                ]}
              />
            ) : (
              <p className="muted small">Сервер не прислал список сверяемых документов.</p>
            )}
            {/* используемые редакции нормативов — названиями документов */}
            {Object.keys(revisions.documents).length > 0 && (
              <div className="panel-summary small">
                <span className="muted">Действующие редакции:</span>
                {Object.entries(revisions.documents).map(([file, edition]) => (
                  <span key={file} className="muted" title={`файл данных: ${file}`}>
                    {normsDocLabel(file)} — {edition}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </QueryBlock>

      <QueryBlock title="Остаток меток «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА»" query={gapsQ}>
        {gaps && (
          /* поля остатка названы словами того же словаря, что и панель
             «Паспортные данные»: «tare_ct_mm» владельцу ничего не говорит */
          <p>
            Осталось меток: <b>{gaps.total}</b>
            {Object.keys(gaps.by_field).length > 0 &&
              ` (${Object.entries(gaps.by_field)
                .sort((a, b) => b[1] - a[1])
                .map(([f, n]) => `${FIELD_LABEL[f] ?? f}: ${n}`)
                .join(", ")})`}
          </p>
        )}
      </QueryBlock>

      <QueryBlock title="Факт последнего прогона гейтов" query={auditQ}>
        {!latest && (
          <EmptyState title="Планов в аудит-трейле пока нет — гейты ещё не прогонялись." />
        )}
        {latest && (
          <>
            <p className="panel-summary">
              <span>
                Последний план:{" "}<span className="mono">{latest.plan_id}</span> · вагон{" "}
                <span className="mono">{latest.wagon_id}</span> · {formatAuditDate(latest.created)} ·{" "}
                {statusChip(STATUS_LABEL, latest.result_status).text}
              </span>
            </p>
            {planQ.isPending && <p className="muted">Загрузка статусов гейтов…</p>}
            {planQ.isError && <p className="error" role="alert">Статусы гейтов плана недоступны</p>}
            {plan && (
              /* гейты названы словами общего словаря статусов */
              <DataTable
                rows={[
                  {
                    key: "gate1",
                    gate: "Гейт 1 — размещение и опора груза",
                    result: statusChip(GATE_STATUS_LABEL, plan.gate1_status).text,
                  },
                  {
                    key: "gate2",
                    gate: "Гейт 2 — крепление и последовательность погрузки",
                    result: statusChip(GATE_STATUS_LABEL, plan.gate2_status).text,
                  },
                  {
                    key: "norms",
                    gate: "Нормативный гейт — правила ТУ ЦМ-943",
                    result: statusChip(NORMS_STATUS_LABEL, plan.norms.norms_status).text,
                  },
                ]}
                rowKey={(r) => r.key}
                columns={[
                  { key: "gate", header: "Проверка", cell: (r) => r.gate },
                  { key: "result", header: "Результат последнего прогона", cell: (r) => r.result },
                ]}
              />
            )}
          </>
        )}
      </QueryBlock>
    </div>
  );
}
