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
      <h2>
        История расчётов (сервер)
        {/* число расчётов видно сразу; формулировка заголовка осталась прежней */}
        <span className="muted small"> · всего {rows.length}</span>
      </h2>
      {/* объясняем, что здесь хранится, что такое номер плана и как получить файл */}
      <p className="muted small">
        Здесь собраны все расчёты, сохранённые на сервере. Номер плана — короткий код расчёта: по нему сервер находит
        план и так называются скачиваемые файлы («эскиз-номер.pdf», «чертёж-номер.dxf»). Из любого плана можно скачать
        эскиз в формате PDF или чертёж в формате DXF, а сохранённые офлайн-планы открываются без связи.
      </p>
      {q.isPending && <div className="empty">Загрузка истории…</div>}
      {q.isError && (
        <p className="error">
          Нет связи с сервером — ниже планы, сохранённые в этом браузере
          <button className="btn ghost sm" onClick={() => q.refetch()} aria-label="Повторить загрузку истории">
            Повторить
          </button>
        </p>
      )}
      {!q.isPending && !q.isError && rows.length === 0 && (
        <div className="empty">
          <div className="empty-title">История пуста — рассчитанные планы появятся здесь.</div>
          {/* пустое состояние называет не только причину, но и следующий шаг */}
          <div className="muted small">Чтобы план появился, откройте раздел «Расчёт», выберите вагон, укажите груз и нажмите «Рассчитать».</div>
        </div>
      )}
      {rows.length > 0 && (
        <table className="data">
          <thead>
            <tr>
              <th scope="col" title="Уникальный номер плана — по нему план находит сервер">
                номер плана
              </th>
              <th scope="col">модель вагона</th>
              <th scope="col">статус</th>
              <th scope="col" title="Когда расчёт был выполнен">
                дата
              </th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              // состояние скачивания этой строки: подписываем кнопку словами
              const pdfBusy = busy?.format === "pdf" && busy?.planId === r.plan_id;
              const dxfBusy = busy?.format === "dxf" && busy?.planId === r.plan_id;
              return (
                <tr key={r.plan_id}>
                  {/* номер плана остаётся текстом ячейки (его копируют), но для чтения
                    вслух и наведения получает пояснение, что это номер плана */}
                  <td className="mono" title={`Номер плана ${r.plan_id} — по нему сервер находит расчёт`}>
                    <span className="sr-only">номер плана </span>
                    {r.plan_id}
                  </td>
                  {/* модель названием из общего словаря; точный код — в подсказке */}
                  <td title={`модель ${r.wagon_id}`}>{wagonRowLabel(r.wagon_id)}</td>
                  <td>
                    {/* аудит отдаёт только код статуса — подпись читаемая, код в подсказке */}
                    <span className={`chip ${chipClass(r.result_status)}`} title={r.result_status}>
                      <span className="dot" />
                      {statusChip(STATUS_LABEL as Record<string, string>, r.result_status).text}
                    </span>
                  </td>
                  {/* дата словами; точное значение остаётся в подсказке для сверки с сервером */}
                  <td className="muted" title={r.created}>
                    {formatAuditDate(r.created)}
                  </td>
                  <td className="row-actions">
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
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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

      <h2>Сохранённые офлайн ({offline.length})</h2>
      {offline.length === 0 ? (
        <div className="empty">
          <div className="empty-title">Кэш пуст — рассчитанные планы сохраняются локально (до 50) и доступны без сети.</div>
          {/* действие словами: что сделать, чтобы кэш перестал быть пустым */}
          <div className="muted small">После первого расчёта план сохранится в этом браузере, и его можно будет открыть без связи.</div>
        </div>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th scope="col" title="Уникальный номер плана — по нему план находит сервер">
                номер плана
              </th>
              <th scope="col">модель вагона</th>
              <th scope="col">статус</th>
              <th scope="col" title="Где план хранится прямо сейчас">
                источник
              </th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            {offline.map((p) => (
              <tr key={p.plan_id}>
                <td className="mono" title={`Номер плана ${p.plan_id} — по нему сервер находит расчёт`}>
                  <span className="sr-only">номер плана </span>
                  {p.plan_id}
                </td>
                {/* модель названием из общего словаря; точный код — в подсказке */}
                <td title={`модель ${p.wagon_id}`}>{wagonRowLabel(p.wagon_id)}</td>
                <td>
                  <span className={`chip ${chipClass(p.result_status)}`} title={p.result_status}>
                    <span className="dot" />
                    {statusChip(STATUS_LABEL as Record<string, string>, p.result_status).text}
                  </span>
                  {/* в кэше лежит полный план — для отказа показываем человекочитаемую причину;
                      сырой код причины уходит в подсказку строки */}
                  {p.result_status === "FAILED" && p.failure_reason?.[0] && (
                    <span className="muted small" title={p.failure_reason[0].code}>
                      — {failureChip(p.failure_reason[0].code).text}
                    </span>
                  )}
                </td>
                <td>
                  <span className="chip info">
                    <span className="dot" />
                    кэш браузера
                  </span>
                </td>
                <td>
                  <button
                    className="btn ghost sm"
                    onClick={() => onOpenPlan(p)}
                    aria-label={`Открыть план ${p.plan_id}`}
                    title={`Показать план ${p.plan_id} на экране расчёта`}
                  >
                    Открыть
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
