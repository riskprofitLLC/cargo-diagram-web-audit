// История расчётов: серверный аудит-трейл /v1/audit/plans + локальный офлайн-кэш
// (аудит, пункт 5: раньше кэш nowhere не выводился; пункты 7: PDF и DXF отдельно).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, downloadFile } from "../api/client";
import { loadOfflinePlans } from "../api/offline";
import type { Plan, ResultStatus } from "../api/types";
import { STATUS_LABEL, chipClass, statusChip } from "../components/status";
import { wagonRowLabel } from "../components/labels";
import { failureChip } from "../components/reasons";
import { formatApiError } from "../api/errors";
import { artifactFileName, formatAuditDate, type ArtifactFormat } from "./historyText";
// подписи скачивания — общий словарь со статус-баром: одно состояние на обе страницы
import {
  downloadBusyText,
  downloadDoneText,
  downloadFailureText,
  downloadTitle,
} from "../components/downloadsText";
import { DataTable, EmptyState, Panel } from "../components/ui";

interface Props {
  onOpenPlan: (plan: Plan) => void;
}

/** Строка аудита с сервера: статус приходит кодом контракта. */
interface AuditRow {
  plan_id: string;
  wagon_id: string;
  created: string;
  result_status: ResultStatus;
}

export function History({ onOpenPlan }: Props) {
  // networkMode "always": при обрыве связи браузер объявляет себя офлайн и
  // react-query заморозил бы запрос в вечной «Загрузке…» — вместо причины обрыва
  const q = useQuery({ queryKey: ["audit"], queryFn: () => api.audit(), networkMode: "always" });
  // сервер или кэш могли отдать не массив (смена контракта, правка вручную) —
  // страница показывает пустое состояние вместо падения
  const rows = Array.isArray(q.data) ? (q.data as AuditRow[]) : [];
  const cached = loadOfflinePlans();
  const offline = Array.isArray(cached) ? cached : [];

  // отказ скачивания из истории был нативным alert(): причина не видна в разметке,
  // не зачитывается скринридером и перекрывает панель — показываем её в алерте страницы
  const [dlError, setDlError] = useState<string | null>(null);
  // какая именно строка и формат сейчас качаются: кнопка строки подписывает
  // состояние словами, а не молча блокируется
  const [busy, setBusy] = useState<{ format: ArtifactFormat; planId: string } | null>(null);
  // какой файл готов: успех подтверждаем словами, а не лишь снятой блокировкой
  const [done, setDone] = useState<{ format: ArtifactFormat; planId: string } | null>(null);

  const download = (planId: string, format: ArtifactFormat) => {
    const url = format === "pdf" ? api.planPdfUrl(planId) : api.planDxfUrl(planId);
    setBusy({ format, planId });
    setDone(null);
    setDlError(null);
    downloadFile(url, artifactFileName(planId, format))
      .then(() => setDone({ format, planId }))
      .catch((e) => setDlError(downloadFailureText(format, planId, formatApiError(e))))
      .finally(() => setBusy(null));
  };

  return (
    <div className="history">
      <Panel title="История расчётов (сервер)">
        {/* объясняем, что здесь хранится, что такое номер плана и как получить файл */}
        <p className="panel-intro">
          Здесь собраны все расчёты, сохранённые на сервере. Номер плана — короткий код расчёта: по нему сервер
          находит план и так называются скачиваемые файлы («эскиз-номер.pdf», «чертёж-номер.dxf»). Из любого
          плана можно скачать эскиз в формате PDF или чертёж в формате DXF, а сохранённые офлайн-планы
          открываются без связи. <span className="muted small">всего {rows.length}</span>
        </p>
        {q.isPending && <p className="muted">Загрузка истории…</p>}
        {q.isError && (
          <p className="error" role="alert">
            Нет связи с сервером — ниже планы, сохранённые в этом браузере
            <button className="btn ghost sm" onClick={() => q.refetch()} aria-label="Повторить загрузку истории">
              Повторить
            </button>
          </p>
        )}
        {!q.isPending && !q.isError && rows.length === 0 && (
          /* пустое состояние называет не только причину, но и следующий шаг */
          <EmptyState title="История пуста — рассчитанные планы появятся здесь.">
            <p className="muted small">
              Чтобы план появился, откройте раздел «Расчёт», выберите вагон, укажите груз и нажмите «Рассчитать».
            </p>
          </EmptyState>
        )}
        {rows.length > 0 && (
          <DataTable<AuditRow>
            rows={rows}
            rowKey={(r) => r.plan_id}
            columns={[
              {
                key: "plan",
                header: (
                  <span title="Уникальный номер плана — по нему план находит сервер">номер плана</span>
                ),
                cell: (r) => (
                  /* номер остаётся текстом ячейки (его копируют), но для чтения
                     вслух и наведения получает пояснение, что это номер плана */
                  <span className="mono" title={`Номер плана ${r.plan_id} — по нему сервер находит расчёт`}>
                    <span className="sr-only">номер плана </span>
                    {r.plan_id}
                  </span>
                ),
              },
              {
                key: "wagon",
                header: "модель вагона",
                // модель названием из общего словаря; точный код — в подсказке
                cell: (r) => <span title={`модель ${r.wagon_id}`}>{wagonRowLabel(r.wagon_id)}</span>,
              },
              {
                key: "status",
                header: "статус",
                // аудит отдаёт только код статуса — подпись читаемая, код в подсказке
                cell: (r) => (
                  <span className={`chip ${chipClass(r.result_status)}`} title={r.result_status}>
                    <span className="dot" />
                    {statusChip(STATUS_LABEL as Record<string, string>, r.result_status).text}
                  </span>
                ),
              },
              {
                key: "date",
                header: <span title="Когда расчёт был выполнен">дата</span>,
                // дата словами; точное значение остаётся в подсказке для сверки с сервером
                cell: (r) => (
                  <span className="muted" title={r.created}>{formatAuditDate(r.created)}</span>
                ),
              },
              {
                key: "actions",
                header: "",
                cell: (r) => {
                  // состояние скачивания этой строки: подписываем кнопку словами
                  const pdfBusy = busy?.format === "pdf" && busy?.planId === r.plan_id;
                  const dxfBusy = busy?.format === "dxf" && busy?.planId === r.plan_id;
                  return (
                    <div className="row-actions">
                      <button
                        className="btn ghost sm"
                        onClick={() => download(r.plan_id, "pdf")}
                        disabled={busy !== null}
                        aria-label={`Скачать PDF-эскиз плана ${r.plan_id}`}
                        title={`${downloadTitle("pdf")} — можно открыть и распечатать`}
                      >
                        {pdfBusy ? downloadBusyText("pdf") : downloadTitle("pdf")}
                      </button>
                      <button
                        className="btn ghost sm"
                        onClick={() => download(r.plan_id, "dxf")}
                        disabled={busy !== null}
                        aria-label={`Скачать DXF-чертёж плана ${r.plan_id}`}
                        title={`${downloadTitle("dxf")} — откроется в инженерных программах`}
                      >
                        {dxfBusy ? downloadBusyText("dxf") : downloadTitle("dxf")}
                      </button>
                    </div>
                  );
                },
              },
            ]}
          />
        )}

        {/* идёт скачивание: состояние произносится вслух, а не только гасит кнопки */}
        {busy !== null && (
          <p className="muted small" role="status">
            {downloadBusyText(busy.format)} для плана {busy.planId}
          </p>
        )}
        {/* файл готов: результат скачивания назван словами */}
        {done !== null && (
          <p className="muted small" role="status">
            {downloadDoneText(done.format, done.planId)}
          </p>
        )}

        {/* причина отказа скачивания — в разметке с ролью alert, а не в нативном окне */}
        {dlError && (
          <p className="error" role="alert">
            {dlError}
          </p>
        )}
      </Panel>

      <Panel title={`Сохранённые офлайн (${offline.length})`}>
        {offline.length === 0 ? (
          /* действие словами: что сделать, чтобы кэш перестал быть пустым */
          <EmptyState title="Кэш пуст — рассчитанные планы сохраняются локально (до 50) и доступны без сети.">
            <p className="muted small">
              После первого расчёта план сохранится в этом браузере, и его можно будет открыть без связи.
            </p>
          </EmptyState>
        ) : (
          <DataTable<Plan & { failure_reason?: Plan["failure_reason"] }>
            rows={offline as (Plan & { failure_reason?: Plan["failure_reason"] })[]}
            rowKey={(p) => p.plan_id}
            columns={[
              {
                key: "plan",
                header: (
                  <span title="Уникальный номер плана — по нему план находит сервер">номер плана</span>
                ),
                cell: (p) => (
                  <span className="mono" title={`Номер плана ${p.plan_id} — по нему сервер находит расчёт`}>
                    <span className="sr-only">номер плана </span>
                    {p.plan_id}
                  </span>
                ),
              },
              {
                key: "wagon",
                header: "модель вагона",
                cell: (p) => <span title={`модель ${p.wagon_id}`}>{wagonRowLabel(p.wagon_id)}</span>,
              },
              {
                key: "status",
                header: "статус",
                cell: (p) => (
                  <>
                    <span className={`chip ${chipClass(p.result_status)}`} title={p.result_status}>
                      <span className="dot" />
                      {statusChip(STATUS_LABEL as Record<string, string>, p.result_status).text}
                    </span>
                    {/* в кэше лежит полный план — для отказа показываем человекочитаемую причину;
                        сырой код причины уходит в подсказку строки */}
                    {p.result_status === "FAILED" && p.failure_reason?.[0] && (
                      <>
                        {" — "}
                        <span className="muted small" title={p.failure_reason[0].code}>
                          {failureChip(p.failure_reason[0].code).text}
                        </span>
                      </>
                    )}
                  </>
                ),
              },
              {
                key: "source",
                header: <span title="Где план хранится прямо сейчас">источник</span>,
                cell: () => (
                  <span className="chip info">
                    <span className="dot" />
                    кэш браузера
                  </span>
                ),
              },
              {
                key: "actions",
                header: "",
                cell: (p) => (
                  <div className="row-actions">
                    <button
                      className="btn ghost sm"
                      onClick={() => onOpenPlan(p)}
                      aria-label={`Открыть план ${p.plan_id}`}
                      title={`Показать план ${p.plan_id} на экране расчёта`}
                    >
                      Открыть
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Panel>
    </div>
  );
}
