// Статус-бар результата: чипы проверок, отказ с человекочитаемой причиной (словарь),
// список проверок norms.checks (аудит, пункт 13), скачивание PDF и DXF через fetch
// с X-API-Key (аудит, пункт 7).
import { memo, useState } from "react";
import { api, downloadFile } from "../api/client";
import { formatApiError } from "../api/errors";
import type { Plan } from "../api/types";
import {
  chipClass,
  checkLabel,
  checkStatusHint,
  checkStatusText,
  STATUS_LABEL,
  NORMS_STATUS_LABEL,
  GATE_STATUS_LABEL,
  planSourceHint,
  planSourceLabel,
  statusChip,
} from "./status";
// причины отказа словами: коды только в подсказках (правка прочинила их утечку)
import {
  FAILURE_ACTION,
  FAILURE_TEXT,
  failureAction,
  failureChip,
  failureReasonNote,
  unplacedChip,
} from "./reasons";
import { calcFormulaText, normRefText, wagonKindLabel } from "./labels";
// подписи скачивания — общий словарь с историей: одно состояние на обе страницы
import {
  drawingBlockedReason,
  downloadBusyText,
  downloadDoneText,
  downloadFailureText,
  downloadTitle,
  type DownloadFormat,
} from "./downloadsText";

interface Props {
  plan: Plan;
  /** у цистерны и хоппера дверного проёма нет — отказ по проёму звучит иначе */
  hasDoor?: boolean;
  /** тип и род вагона плана из каталога: причина неприменимости нормы называет
   *  область правила («открытый вагон»), и без своего вида непонятно, почему норма
   *  не при чём */
  wagonType?: string;
  openKind?: string;
}

/** Строка проверок гейта: сервер присылает и проверки со статусом, и строки
 *  промежуточного расчёта (формула, входные значения, результат) — у вторых
 *  статуса и имени нет, но содержание есть. Раньше такие строки выходили как
 *  «статус не передан — проверка 3», а формула и результат терялись. */
interface GateCheck {
  name?: string;
  status?: string;
  detail?: string;
  /** причина непроверки или отказа словами сервера: ею объясняется строка */
  reason?: string;
  /** причина неприменимости нормы словами сервера («думпкар: груз сыпучий, пола нет») */
  not_applicable?: string;
  formula?: string;
  result_mm?: number | null;
  value_mm?: number | null;
}

/** Размер в миллиметрах словом; прочерк для нечисла — выдумывать значение нельзя.
 *  Дробный результат расчёта округляем до десятых: иначе на экран попадает шум
 *  плавающей точки («451.34000000000003 мм» вместо «451.3 мм»). */
function mmText(value?: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const rounded = Math.round(value *  10) /  10;
  return `${rounded} мм`;
}

/** Содержание строки гейта: пояснение сервера, а если его нет — формула и
 *  результаты расчёта. Пусто — значит строку показываем одной подписью. */
export function gateCheckDetail(c: GateCheck): string {
  if (c.detail) return normRefText(String(c.detail));
  // причина сервера («вне области применимости: …») объясняет строку лучше формулы
  if (c.reason) return normRefText(String(c.reason));
  // причина неприменимости нормы: без неё строка оставалась одним «не применялась»
  if (c.not_applicable) return normRefText(String(c.not_applicable));
  const trace = [c.formula ? calcFormulaText(c.formula) : "", mmText(c.result_mm), mmText(c.value_mm)]
    .filter(Boolean)
    .join(" → ");
  if (trace) return trace;
  // нарушение без пояснения сервера: совет берём из того же словаря, что и чип
  // отказа — иначе строка остаётся одним словом «нарушение» без имени нормы
  // и без того, что менять. Неизвестный код советом не придумываем
  const name = c.name != null && c.name !== "" ? String(c.name) : "";
  return name && FAILURE_ACTION[name] ? `что сделать: ${FAILURE_ACTION[name]}` : "";
}

/** Строка промежуточного расчёта: без статуса и без имени проверки. */
export function isGateTrace(c: GateCheck): boolean {
  return !c.status && !c.name;
}

/** Подпись строки гейта: что проверяем словами. Позиционный номер («проверка 5»)
 *  и машинное имя вне словаря на экран не попадают — точное имя остаётся в
 *  подсказке строки, а пользователю говорится, о какой норме речь. */
export function gateCheckTitle(c: GateCheck): string {
  const name = c.name != null && c.name !== "" ? String(c.name) : undefined;
  // код причины из словаря панели называем той же фразой, что и чип отказа:
  // иначе строка норм теряет имя и становится «проверка правил перевозки»
  if (name && FAILURE_TEXT[name]) return FAILURE_TEXT[name];
  return checkLabel(name);
}

export const StatusBar = memo(function StatusBar({ plan, hasDoor = true, wagonType, openKind }: Props) {
  // какой файл сейчас скачивается и какой готов: состояние называем словами,
  // иначе успех и процесс не отличаются — кнопка лишь мигает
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
          ? api.planPdfUrl(plan.plan_id)
          : format === "dxf"
            ? api.planDxfUrl(plan.plan_id)
            : `${api.manifestUrl(plan.plan_id)}?format=${format}`;
      await downloadFile(url, `${plan.plan_id}.${format}`);
      setDone(format);
    } catch (e) {
      // причина отказа в разметке человеческим языком: какой файл и почему
      setDlError(downloadFailureText(format, plan.plan_id, formatApiError(e)));
    } finally {
      setBusy(null);
    }
  };

  const checks = Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
  const unplacedCount = plan.unplaced.reduce((s, u) => s + u.quantity, 0);
  const totalItems = plan.placed.length + unplacedCount;
  // причины «не поместилось» словами — для пояснения чипа; сырой код не показываем
  const unplacedWhy = [...new Set(plan.unplaced.map((u) => unplacedChip(u.reason).text))];
  // статус гейта словами; значение вне контракта — фраза, код в подсказку чипа
  const gateLabel = (s: string) => statusChip(GATE_STATUS_LABEL as Record<string, string>, s).text;
  // сервер не выгружает эскиз и чертёж для отказа — кнопки заблокированы с
  // причиной, иначе каждый клик заканчивался ошибкой скачивания.
  // v107: то же для частичного плана без единого места (хоппер v100 без
  // размеченной геометрии кузова): PDF сервер падает с 500, DXF отдаёт пустой —
  // пользователю эскиз такого плана не нужен, а клик давал бы ошибку
  // исключения для объёмного груза здесь нет: думпкар, цистерна и хоппер с
  // нарушенными нормами получают тот же отказ 409 на PDF/DXF, что и любой другой
  // отказанный план (проверено сквозным сценарием зоны «думпкар»)
  // правило выгрузки — ровно как у сервера (_exportable в app/main.py): файлы
  // отдаются только для SUCCESS и PARTIALLY_PLACED. Частичный план без
  // размещённых мест сервер тоже экспортирует (сам он такого не выдаёт — §3.1),
 // поэтому панель не должна быть строже контракта
  // правило выгрузки — общее со страницей «Экспорт» (drawingBlockedReason):
  // файлы отдаются там, где их отдаёт сервер (_exportable), и только там
  const noDrawingReason = drawingBlockedReason({ status: plan.result_status });
  const noDrawing = noDrawingReason !== null;
  // коды отказных причин без повторов со счётчиком: чип — причина, список ниже — что изменить
  const failCounts = plan.failure_reason.reduce<Record<string, number>>((acc, f) => {
    acc[f.code] = (acc[f.code] ?? 0) + 1;
    return acc;
  }, {});
  // причина отказа словами (v298): код говорит ЧТО не так, поле reason — ПОЧЕМУ
  // («высота дверного проёма модели не размечена» вместо общего «груз не проходит»)
  const failNotes = [
    ...new Set(
      plan.failure_reason.map((f) => failureReasonNote(f.reason)).filter((n): n is string => n !== null),
    ),
  ];
  const drawingHint = noDrawingReason ?? "";
  // та же причина видимой строкой: подсказка при наведении доступна не всем
  const noDrawingWhy =
    noDrawing && <span className="muted small">Эскиз и чертёж не выгружаются: {drawingHint}</span>;

  return (
    <>
      <div className="statusbar">
        <span className={`chip ${chipClass(plan.result_status)}`} title={plan.result_status}>
          <span className="dot" />
          {statusChip(STATUS_LABEL as Record<string, string>, plan.result_status).text}
        </span>
        {/* сырой код источника — в конце подсказки для трассировки; подсказка же
            доступное имя чипа, поэтому начинается она словами, а не кодом «L1» */}
        <span className="chip info" title={planSourceHint(plan.plan_source)}>
          <span className="dot" />
          источник плана: {planSourceLabel(plan.plan_source)}
        </span>
        {/* код статуса гейта — в подсказке чипа, на виду слова */}
        <span className={`chip ${plan.gate1_status === "PASSED" ? "ok" : "bad"}`} title={plan.gate1_status}>
          <span className="dot" />
          проверка размещения: {gateLabel(plan.gate1_status)}
        </span>
        <span
          className={`chip ${plan.gate2_status === "PASSED" || plan.gate2_status === "NOT_APPLICABLE" ? "ok" : "bad"}`}
          title={plan.gate2_status}
        >
          <span className="dot" />
          проверка крепления: {gateLabel(plan.gate2_status)}
        </span>
        <span
          className={`chip ${plan.norms.norms_status === "PASSED" ? "ok" : "warn"}`}
          title={plan.norms.norms_status}
        >
          <span className="dot" />
          правила перевозки: {statusChip(NORMS_STATUS_LABEL as Record<string, string>, plan.norms.norms_status).text}
        </span>
        <span className="chip info">
          <span className="dot" />
          {plan.result_status === "PARTIALLY_PLACED"
            ? `размещено ${plan.placed.length} из ${totalItems} — остальное не поместилось${unplacedWhy.length > 0 ? `, потому что ${unplacedWhy.join("; ")}` : ""}`
            : `размещено мест: ${plan.placed.length}`}
        </span>
        {unplacedCount > 0 && (
          <span
            className="chip warn"
            title={`Почему: ${unplacedWhy.join("; ")}`}
          >
            <span className="dot" />
            не поместилось: {unplacedCount}
          </span>
        )}
        <div className="spacer" />
        <button
          className="btn sm"
          onClick={() => download("pdf")}
          disabled={busy !== null || noDrawing}
          title={noDrawing ? drawingHint : undefined}
          aria-label="Скачать PDF-эскиз плана"
        >
          {busy === "pdf" ? downloadBusyText("pdf") : downloadTitle("pdf")}
        </button>
        <button
          className="btn sm"
          onClick={() => download("dxf")}
          disabled={busy !== null || noDrawing}
          title={noDrawing ? drawingHint : undefined}
          aria-label="Скачать DXF-чертёж плана"
        >
          {busy === "dxf" ? downloadBusyText("dxf") : downloadTitle("dxf")}
        </button>
        <button
          className="btn sm"
          onClick={() => download("json")}
          disabled={busy !== null}
          aria-label="Скачать ведомость крепления в JSON"
        >
          {busy === "json" ? downloadBusyText("json") : downloadTitle("json")}
        </button>
        <button
          className="btn sm"
          onClick={() => download("csv")}
          disabled={busy !== null}
          aria-label="Скачать ведомость крепления в CSV"
        >
          {busy === "csv" ? downloadBusyText("csv") : downloadTitle("csv")}
        </button>
        {noDrawingWhy}
      </div>
      {plan.result_status === "FAILED" && (
        <div className="statusbar fail" role="alert">
          {Object.keys(failCounts).length > 0 ? (
            /* одинаковые коды схлопываем со счётчиком — иначе панель заваливается чипами */
            Object.entries(failCounts).map(([code, n]) => (
              <span key={code} className="chip bad" title={code}>
                <span className="dot" />
                {failureChip(code, hasDoor).text}
                {n > 1 ? ` ×${n}` : ""}
              </span>
            ))
          ) : (
            /* отказ без кодов причин: пишем причину-заглушку, а не молчим */
            <span className="chip bad">
              <span className="dot" />
              причина отказа не передана — подробности в аудите плана
            </span>
          )}
          {/* причина названа — рядом говорим, что изменить, чтобы обойти отказ */}
          {Object.keys(failCounts).length > 0 && (
            <ul className="muted small">
              {Object.entries(failCounts).map(([code]) => (
                <li key={code}>Что сделать: {failureAction(code)}</li>
              ))}
            </ul>
          )}
          {/* причина отказа словами (v298): код говорит ЧТО не так, reason — ПОЧЕМУ */}
          {failNotes.length > 0 && <span className="muted small">Причина: {failNotes.join("; ")}</span>}
        </div>
      )}
      {/* причина отказа в разметке: какой файл, чей план и почему не получилось */}
      {dlError && (
        <div className="statusbar fail" role="alert">
          <span className="chip bad">
            <span className="dot" />
            {dlError}
          </span>
        </div>
      )}
      {/* файл готов: успех подтверждаем словами, а не только снятой блокировкой */}
      {done && (
        <p className="muted small" role="status">
          {downloadDoneText(done, plan.plan_id)}
        </p>
      )}
      {checks.length > 0 && (
        <details className="norms-checks">
          <summary>Нормативные проверки по правилам ({checks.length})</summary>
          <ul>
            {checks.map((ch, i) => {
              const c = ch as GateCheck;
              const ok = c.status === "PASSED" || c.status === "OK";
              // строка промежуточного расчёта neutral-чипом: это не отказ и не проход
              const trace = isGateTrace(c);
              // уточнение сервера нормализуем: служебная пометка («ТРЕБУЕТСЯ»)
              // не несёт смысла для пользователя и в строку не попадает
              const detailText = gateCheckDetail(c);
              // статус проверки словами: русский текст сервера с пометками и
              // сокращениями («НЕ ПРИМЕНИМО (ЦМ-943 гл. 11, ADR-018)») не показываем
              const statusText = trace ? "промежуточный расчёт" : checkStatusText(c.status);
              return (
                <li key={i}>
                  <span
                    className={`chip ${trace ? "info" : ok ? "ok" : "bad"}`}
                    title={trace ? undefined : checkStatusHint(c.status)}
                  >
                    <span className="dot" />
                    {statusText}
                  </span>{" "}
                  {/* подпись строки: у промежуточного расчёта её несёт чип —
                      повторять ту же фразу в том же ряду не нужно */}
                  {trace ? null : <b title={c.name}>{gateCheckTitle(c)}</b>}
                  {detailText ? (
                    <span className="muted" title={String(c.detail ?? c.reason ?? c.not_applicable ?? c.formula ?? "")}>
                      {" "}— {detailText}
                      {/* норма вне области применимости: называем область правила
                          И свой вид вагона — иначе у цистерны строка читается как
                          «открытый вагон», хотя вагон совсем другой */}
                      {wagonType && /^вне области применимости/.test(detailText)
                        ? `; этот вагон — ${wagonKindLabel(wagonType, openKind)}`
                        : ""}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </>
  );
});
