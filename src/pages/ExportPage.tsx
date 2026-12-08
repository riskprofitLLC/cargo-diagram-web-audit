// Экран выгрузки DXF с метаданными для проверки в САПР (экспертиза §11, roadmap-v2 §3.4 п. 3):
// единицы, габариты вагона, номера мест и ссылка на план — рядом с кнопкой скачивания чертежа.
// Скачивание — через downloadFile с заголовком X-API-Key (прямая <a href> ключ не пришлёт → 401).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, downloadFile } from "../api/client";
import { formatApiError } from "../api/errors";
import type { Plan } from "../api/types";
import { artifactFileName } from "./historyText";
import {
  downloadBusyText,
  downloadDoneText,
  downloadFailureText,
  downloadTitle,
  type DownloadFormat,
} from "../components/downloadsText";
import { GATE_STATUS_LABEL, NORMS_STATUS_LABEL, STATUS_LABEL, statusChip } from "../components/status";
import { doorDimsText, wagonKindLabel } from "../components/labels";
import type { WagonInfo } from "../api/types";
// правило и причина блокировки выгрузки — общие со статус-баром расчёта
import { drawingBlockedReason } from "../components/downloadsText";
// положение проёма — словами: сырой код позиции сервера на экран не показываем
import { doorPositionLabel } from "../components/labels";
import { Hint } from "../components/Hint";
import { EmptyState, Panel } from "../components/ui";

interface Props {
  plan: Plan | null;
  onOpenCalc: () => void;
}

/** Причина отсутствия дверного проёма в метаданных DXF: у открытого ПС проёма
 *  нет по роду вагона, у цистерны и хоппера — тоже, но род другой. Причина
 *  «открытый ПС» для цистерны противоречила бы самой модели в той же строке. */
function noDoorNote(wagon?: WagonInfo): string {
  if (!wagon) return "нет";
  if (wagon.type === "open") return "нет (открытый ПС)";
  const kind = wagonKindLabel(wagon.type, wagon.open_kind);
  return kind ? `нет (${kind})` : "нет";
}

/** Скачиваемые артефакты плана: формат → путь и имя файла. */
const ARTIFACTS: { format: DownloadFormat; url: (planId: string) => string; file: (planId: string) => string }[] = [
  { format: "dxf", url: (id) => api.planDxfUrl(id), file: (id) => artifactFileName(id, "dxf") },
  { format: "pdf", url: (id) => api.planPdfUrl(id), file: (id) => artifactFileName(id, "pdf") },
  { format: "json", url: (id) => `${api.manifestUrl(id)}?format=json`, file: (id) => `ведомость-${id}.json` },
  { format: "csv", url: (id) => `${api.manifestUrl(id)}?format=csv`, file: (id) => `ведомость-${id}.csv` },
];

export function ExportPage({ plan, onOpenCalc }: Props) {
  // габариты вагона плана — живые с сервера (как в форме расчёта)
  const wagonQ = useQuery({
    queryKey: ["wagon", plan?.wagon_id ?? ""],
    queryFn: () => api.wagon(plan!.wagon_id),
    enabled: !!plan,
  });
  // состояние скачивания: какой формат качается / готов / упал
  const [busy, setBusy] = useState<DownloadFormat | null>(null);
  const [done, setDone] = useState<DownloadFormat | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);

  const download = (format: DownloadFormat, url: string, file: string) => {
    setBusy(format);
    setDone(null);
    setDlError(null);
    downloadFile(url, file)
      .then(() => setDone(format))
      .catch((e) => setDlError(downloadFailureText(format, plan!.plan_id, formatApiError(e))))
      .finally(() => setBusy(null));
  };

  // номера мест погрузки по порядку — для сверки слоёв DXF с планом
  const placeNumbers = useMemo(() => {
    if (!plan) return [];
    return plan.placed.map((p) => p.index).sort((a, b) => a - b);
  }, [plan]);

  if (!plan) {
    return (
      <div className="workspace">
        <Panel title="Выгрузка файлов плана">
          <EmptyState title="План ещё не рассчитан — нечего выгружать">
            <p className="muted small">
              Сначала постройте схему погрузки на вкладке «Расчёт» или откройте сохранённый план в «Истории».
            </p>
            <div className="form-actions">
              <button className="btn" onClick={onOpenCalc}>К расчёту</button>
            </div>
          </EmptyState>
        </Panel>
      </div>
    );
  }

  const wagon = wagonQ.data;
  const inner = wagon?.inner;
  // правило то же, что в статус-баре: файлы только для SUCCESS/PARTIALLY_PLACED
  const noFilesReason = drawingBlockedReason({ status: plan.result_status });
  const noFiles = noFilesReason !== null;
  return (
    <div className="workspace">
      <Panel
        className="export-page"
        title="Выгрузка файлов плана"
        actions={
          <span className="muted small">
            план <span className="mono">{plan.plan_id}</span> · вагон{" "}
            <span className="mono">{plan.wagon_id}</span> ·{" "}
            {statusChip(STATUS_LABEL, plan.result_status).text}
          </span>
        }
      >
        {/* сервер не отдаёт эскиз и чертёж для плана без данных (409): кнопки
            заблокированы с причиной, иначе каждый клик заканчивался ошибкой */}
        {noFiles && (
          <p className="warn" role="status">Эскиз и чертёж не выгружаются: {noFilesReason}</p>
        )}
        {/* чем отличаются форматы файлов — объясняем до первой неудачной попытки */}
        <p className="panel-intro">
          Эскиз PDF открывается и печатается без сторонних программ, чертёж DXF читается инженерными
          программами, ведомость крепления остаётся таблицей в формате JSON или CSV.
        </p>
        <div className="download-grid">
          {ARTIFACTS.map((a) => (
            <button
              key={a.format}
              className="btn"
              disabled={busy !== null || noFiles}
              onClick={() => download(a.format, a.url(plan.plan_id), a.file(plan.plan_id))}
            >
              {busy === a.format ? downloadBusyText(a.format) : downloadTitle(a.format)}
            </button>
          ))}
        </div>
        {done && <p className="ok" role="status">{downloadDoneText(done, plan.plan_id)}</p>}
        {dlError && <p className="error" role="alert">{dlError}</p>}

        <h3>Метаданные DXF для проверки в САПР</h3>
        <table className="data meta-table">
          <tbody>
            <tr>
              <th scope="row">Единицы измерения</th>
              <td>миллиметры (мм); в заголовке DXF явно задано $INSUNITS = MM</td>
            </tr>
            <tr>
              <th scope="row">Габариты вагона (полезные)</th>
              <td>
                {wagonQ.isPending && "загрузка…"}
                {wagonQ.isError && "недоступны — сверьтесь с карточкой модели в каталоге"}
                {inner && `${inner.length}×${inner.width}${inner.height ? `×${inner.height}` : ""} мм (Д×Ш${inner.height ? "×В" : ""})`}
              </td>
            </tr>
            <tr>
              <th scope="row">Дверной проём</th>
              <td title={wagon?.door ? `положение проёма в данных модели: ${wagon.door.position}` : undefined}>
                {wagon?.door ? `${doorDimsText(wagon.door.width, wagon.door.height)}, ${doorPositionLabel(wagon.door.position)}` : noDoorNote(wagon)}
              </td>
            </tr>
            <tr>
              <th scope="row">Номера мест</th>
              <td>
                {placeNumbers.length > 0
                  ? `${placeNumbers.length} шт.: ${placeNumbers.join(", ")}`
                  : "груз не размещён"}
              </td>
            </tr>
            {/* адрес ведомости дан запросом: прямой переход по нему без ключа
                доступа получит отказ, поэтому это подсказка специалисту */}
            <tr>
              <th scope="row">Ссылка на план</th>
              <td title={`Ведомость плана ${plan.plan_id} — запрос с ключом доступа`}>
                план №&nbsp;<span className="mono">{plan.plan_id}</span> · ведомость по адресу{" "}
                <span className="mono">{api.manifestUrl(plan.plan_id)}</span> · формат выбирается кнопками выше
              </td>
            </tr>
            {/* гейты названы словами общего словаря статусов */}
            <tr>
              <th scope="row">Гейты плана</th>
              <td>
                гейт 1: {statusChip(GATE_STATUS_LABEL, plan.gate1_status).text} · гейт 2:{" "}
                {statusChip(GATE_STATUS_LABEL, plan.gate2_status).text} · нормы:{" "}
                {statusChip(NORMS_STATUS_LABEL, plan.norms.norms_status).text}
              </td>
            </tr>

          </tbody>
        </table>
        <p className="muted small">
          {/* что действительно есть в файле: единицы, начало координат, номера
              мест. Слоёв по типу груза сервер не рисует — прежняя подсказка
              обещала их, и проверка в САПР упиралась в несуществующие слои */}
          <Hint text="При импорте в AutoCAD/nanoCAD/Компас проверьте: единицы — миллиметры ($INSUNITS=MM), начало координат (0,0) — угол пола вагона, ось X — вдоль вагона. Места нарисованы прямоугольниками с номерами на одном слое: какому типу принадлежит место, видно по его номеру в последовательности погрузки плана." />
        </p>
      </Panel>
    </div>
  );
}
