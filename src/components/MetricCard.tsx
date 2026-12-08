// Уровень 2 экрана результата — ключевые числа и файлы плана.
// Правило выгрузки общее со страницей «Экспорт» и статус-баром (drawingBlockedReason):
// файлы отдаются только там, где их отдаёт сервер (_exportable).
import { memo, useState } from "react";
import type { Plan } from "../api/types";
import { api, downloadFile } from "../api/client";
import { formatApiError } from "../api/errors";
import { Button } from "./ui";
import { cargoCenter, cargoMassText } from "./planMath";
import {
  drawingBlockedReason,
  downloadBusyText,
  downloadDoneText,
  downloadFailureText,
  downloadTitle,
  type DownloadFormat,
} from "./downloadsText";

interface MetricCardProps {
  value: string;
  label: string;
  title?: string;
}

/** Одно ключевое число плана с подписью и единицей. */
export function MetricCard({ value, label, title }: MetricCardProps) {
  return (
    <div className="metric" title={title}>
      <span className="value">{value}</span>
      <span className="label">{label}</span>
    </div>
  );
}

/** Число ярусов плана: уникальные высоты размещённых мест. */
function tierCount(plan: Plan): number {
  return new Set(plan.placed.map((p) => p.z)).size;
}

/** Строка ключевых чисел плана: места, масса, заполнение грузоподъёмности, ярусы. */
export const PlanMetrics = memo(function PlanMetrics({ plan, payloadT }: { plan: Plan; payloadT?: number }) {
  const massKg = cargoCenter(plan.placed, 0, 0).totalMass;
  const unplacedCount = plan.unplaced.reduce((s, u) => s + u.quantity, 0);
  const total = plan.placed.length + unplacedCount;
  // заполнение грузоподъёмности: без опубликованной грузоподъёмности число не выдумываем
  const fillPct = payloadT && payloadT > 0 ? (massKg / (payloadT * 1000)) * 100 : null;

  return (
    <section className="metrics" aria-label="Ключевые числа плана">
      <MetricCard
        value={String(plan.placed.length)}
        label={unplacedCount > 0 ? `размещено мест из ${total}` : "размещено мест"}
        title={`Размещено ${plan.placed.length} из ${total} мест комплекта`}
      />
      <MetricCard
        value={cargoMassText(massKg)}
        label={payloadT ? `вес груза из ${payloadT} т грузоподъёмности` : "вес груза"}
        title="Масса размещенного груза по местам плана"
      />
      <MetricCard
        value={fillPct === null ? "—" : `${fillPct.toFixed(1)} %`}
        label="заполнение грузоподъёмности"
        title={fillPct === null ? "Грузоподъёмность модели не опубликована" : "Масса груза против грузоподъёмности вагона"}
      />
      <MetricCard value={String(tierCount(plan))} label="ярусов в плане" title="Число различных высот укладки мест" />
    </section>
  );
});
/** Файлы плана: PDF, DXF, JSON, CSV. Скачивание — fetch с X-API-Key (downloadFile),
 *  причина блокировки эскиза и чертежа названа словом, а не только наведением. */
export const PlanFiles = memo(function PlanFiles({ planId, status }: { planId: string; status: Plan["result_status"] }) {
  // какой файл сейчас скачивается и какой готов: состояние называем словами
  const [busy, setBusy] = useState<DownloadFormat | null>(null);
  const [done, setDone] = useState<DownloadFormat | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);

  const download = async (format: DownloadFormat) => {
    setBusy(format);
    setDlError(null);
    setDone(null);
    try {
      const url =
        format === "pdf"
          ? api.planPdfUrl(planId)
          : format === "dxf"
            ? api.planDxfUrl(planId)
            : `${api.manifestUrl(planId)}?format=${format}`;
      await downloadFile(url, `${planId}.${format}`);
      setDone(format);
    } catch (e) {
      // причина отказа в разметке человеческим языком: какой файл и почему
      setDlError(downloadFailureText(format, planId, formatApiError(e)));
    } finally {
      setBusy(null);
    }
  };

  // правило выгрузки — общее со страницей «Экспорт»: файлы отдаются только для
  // SUCCESS и PARTIALLY_PLACED, для остальных статусов кнопки заблокированы с причиной
  const noDrawingReason = drawingBlockedReason({ status });
  const noDrawing = noDrawingReason !== null;

  return (
    <div className="files" role="group" aria-label="Файлы плана">
      <Button
        size="sm"
        onClick={() => download("pdf")}
        disabled={busy !== null || noDrawing}
        title={noDrawing ? (noDrawingReason ?? undefined) : undefined}
        aria-label="Скачать PDF-эскиз плана"
      >
        {busy === "pdf" ? downloadBusyText("pdf") : downloadTitle("pdf")}
      </Button>
      <Button
        size="sm"
        onClick={() => download("dxf")}
        disabled={busy !== null || noDrawing}
        title={noDrawing ? (noDrawingReason ?? undefined) : undefined}
        aria-label="Скачать DXF-чертёж плана"
      >
        {busy === "dxf" ? downloadBusyText("dxf") : downloadTitle("dxf")}
      </Button>
      <Button size="sm" onClick={() => download("json")} disabled={busy !== null} aria-label="Скачать ведомость крепления в JSON">
        {busy === "json" ? downloadBusyText("json") : downloadTitle("json")}
      </Button>
      <Button size="sm" onClick={() => download("csv")} disabled={busy !== null} aria-label="Скачать ведомость крепления в CSV">
        {busy === "csv" ? downloadBusyText("csv") : downloadTitle("csv")}
      </Button>
      {/* причина блокировки видимой строкой: подсказка при наведении доступна не всем */}
      {noDrawing && <span className="muted small">Эскиз и чертёж не выгружаются: {noDrawingReason}</span>}
      {dlError && (
        <span className="chip bad" role="alert">
          <span className="dot" />
          {dlError}
        </span>
      )}
      {done && (
        <p className="muted small" role="status">
          {downloadDoneText(done, planId)}
        </p>
      )}
    </div>
  );
});
