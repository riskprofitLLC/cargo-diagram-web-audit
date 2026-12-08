// Ведомость крепления и блок «Не вошло» с человекочитаемыми причинами (аудит, пункт 13).
// Полная ведомость из /v1/plans/{id}/manifest: массы, сечения, длины, кол-во, нормпункты, сгруппировано по местам.
import { memo, useEffect, useState, type ReactNode } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import type { Plan, ManifestRow, ManifestResponse } from "../api/types";
// человекочитаемые причины и чипы: терминология из волны v82, коды — в подсказках
import { cargoNameOf, FASTENING_WARNING, unplacedChip } from "./reasons";
import { COMPLIANCE_LABEL, NORMS_STATUS_LABEL, statusChip } from "./status";
import { meansNameText, normRefText } from "./labels";
import { Hint } from "./Hint";

/** Пояснение под заголовком: что вообще такое ведомость крепления. */
const PANEL_HINT =
  "Ведомость крепления — что именно удерживает груз в вагоне: бруски, рамы, гвозди, проволока. " +
  "Числа точные. Единицы измерения: мм — миллиметры, т — тонны, тс — тонна-сила, кг — килограммы.";

/** Подсказка панели по устройству вагона: у цистерны, хоппера и думпкара средств
 *  крепления не требуется вовсе, и перечисление брусков с гвоздями описывало бы
 *  то, чего в панели не будет. Причину отсутствия строк называет тело панели —
 *  в подсказке её не повторяем. */
function panelHint(
  wagonType?: string,
  openKind?: "platform" | "gondola" | "dumpcar",
): string {
  if (wagonType === "tank" || wagonType === "hopper" || openKind === "dumpcar") {
    return (
      "Ведомость крепления — что именно удерживает груз в вагоне. " +
      "Для этого вагона средств крепления не требуется — причина названа в панели выше. " +
      "Числа точные. Единицы измерения: мм — миллиметры, т — тонны, тс — тонна-сила, кг — килограммы."
    );
  }
  return PANEL_HINT;
}

/** Как пользоваться ведомостью на практике: по строке видно, чем крепить место. */
const PRACTICE_HINT =
  "Как пользоваться: найдите номер нужного места — строки под ним показывают, чем именно его крепить " +
  "и сколько каждого средства взять. Номера мест те же, что в последовательности погрузки и на плане сверху.";

/** Что означает каждая колонка ведомости и как сгруппированы строки. */
const COLUMNS_HINT =
  "Строки сгруппированы по местам груза: одна группа — всё крепление одного места. Колонки: " +
  "средство крепления — чем держим груз; сечение — толщина × ширина бруса или пластины; длина — " +
  "на какую длину хватает средства; количество — сколько штук взять на место; усилие — какое " +
  "натяжение выдерживает связь (тонна-сила); гвозди и проволока — крепёж к полу и обвязка; " +
  "пункт правил — по какому пункту правил применено средство.";

/** Зачем в ведомости масса крепёжных материалов. */
const MASS_HINT =
  "Вес крепёжных материалов входит в общую массу груза в вагоне — его учитывают при расчёте загрузки.";


interface Props {
  plan: Plan;
  manifest?: ManifestResponse | null;
  /** тип вагона плана и род открытого ПС: причина отсутствия строк названа по устройству вагона */
  wagonType?: string;
  openKind?: "platform" | "gondola" | "dumpcar";
}



/** Предупреждение о креплении: причина и что делать, один текст на все ветви панели. */
function FasteningWarning({ status }: { status: string }) {
  if (status === "ok") return null;
  // статус вне словаря — честная фраза вместо пустого абзаца
  const text = FASTENING_WARNING[status]
    ?? "Крепление требует внимания: состояние ведомости не определено — подробности в аудите плана";
  return <p className="warn">{text}</p>;
}

/** Заголовок группы ведомости словами: раньше в шапке висела строка
 *  «Места груза: 1,2,3,…,60» без пробелов и «Места груза: —» для средств,
 *  которые держат весь вагон, а не отдельные места. */
export function placesGroupTitle(places?: string | null): string {
  const raw = (places ?? "").trim();
  if (!raw || raw === "—") return "Крепление вагона целиком (не по отдельным местам)";
  // сервер отдаёт номера и списком («1,2,3»), и диапазоном («1-5») — раскрываем
  // диапазон, иначе в заголовке остаётся «Место 1-5» без числа мест
  const nums = raw.split(",").flatMap((part) => {
    const range = part.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (!range) return [part.trim()];
    const from = Number(range[1]);
    const to = Number(range[2]);
    if (to < from || to - from > 500) return [part.trim()];
    return Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
  }).filter(Boolean);
  if (!nums.length) return "Крепление вагона целиком (не по отдельным местам)";
  // номера по возрастанию: сервер может отдать их в порядке мест плана
  // («2,3,4,5,1») — в заголовке такой список читается как ошибка
  const numeric = nums.every((n) => /^\d+$/.test(n));
  const ordered = numeric ? [...nums].sort((a, b) => Number(a) - Number(b)) : nums;
  // одна строка на десятки номеров нечитаема — число мест называем отдельно
  return ordered.length === 1 ? `Место ${ordered[0]}` : `Места ${ordered.join(", ")} — всего ${ordered.length}`;
}

function groupByPlaces(rows: ManifestRow[]): Map<string, ManifestRow[]> {
  const map = new Map<string, ManifestRow[]>();
  for (const r of rows) {
    const key = r["места"] || "—";
    const arr = map.get(key) ?? [];
    arr.push(r);
    map.set(key, arr);
  }
  return map;
}

function getFasteningStatus(plan: Plan, manifest: ManifestResponse | null): string {
  // блок крепления план может не отдать — панель не должна падать из-за этого
  const fastening = plan.fastening;
  // проверка достаточности крепления
  if (fastening && !fastening.tie_points_ok) return "insufficient_tie_points";
  if (plan.gate2_status === "FAILED") return "gate2_failed";
  if (manifest && manifest.means.length ===  0 && (fastening?.means.length ??  0) >  0) {
    return "plan_has_means_no_manifest";
  }
  return "ok";
}

/** Причина отсутствия строк ведомости названа по устройству вагона плана:
 *  «стенками» груз держится только там, где стенки есть (крытый вагон, полувагон). */
const WALLS_TEXT = "Плотная укладка — удержание стенками вагона (глава 11 ТУ ЦМ-943, пункт 2.1).";
const NO_MEANS_TEXT = "Средств крепления сервер не назначил для этого плана.";

/** Средства крепления не требуются по устройству вагона: цистерна, хоппер и
 *  думпкар держат груз собой. null — о причине по устройству ничего не знаем. */
export function meansNotRequiredText(
  wagonType?: string,
  openKind?: "platform" | "gondola" | "dumpcar",
): string | null {
  if (wagonType === "tank") return "Наливной груз удерживается котлом цистерны — средств крепления не требуется.";
  if (wagonType === "hopper") return "Насыпной груз удерживается бункерами кузова хоппера — средств крепления не требуется.";
  if (openKind === "dumpcar") return "Сыпучий груз удерживается конструкцией кузова думпкара — средств крепления не требуется.";
  return null;
}

export function emptyMeansText(
  wagonType?: string,
  openKind?: "platform" | "gondola" | "dumpcar",
): string {
  const byDesign = meansNotRequiredText(wagonType, openKind);
  if (byDesign) return byDesign;
  // крытый вагон и полувагон: стенки есть — прежняя формулировка верна
  if (wagonType === "covered" || openKind === "gondola") return WALLS_TEXT;
  // платформа и модель вне справочника: о стенах ничего не утверждаем
  return NO_MEANS_TEXT;
}

/** Состояние ведомости: она принадлежит конкретному плану, поэтому хранится
 *  вместе с тем, для какого плана получена. */
interface ManifestState {
  planId: string;
  manifest: ManifestResponse | null;
  error: string | null;
  loading: boolean;
}

export const FasteningPanel = memo(function FasteningPanel({
  plan,
  manifest: manifestProp,
  wagonType,
  openKind,
}: Props) {
  const [state, setState] = useState<ManifestState>(() => ({
    planId: plan.plan_id,
    manifest: manifestProp ?? null,
    error: null,
    loading: !manifestProp,
  }));

  // Смена плана (или приход ведомости пропом) сбрасывает состояние во время
  // рендера: прошлая ведомость не остаётся на экране рядом с отказом новой —
  // иначе пользователь видел номер одного плана и «Не загружена» по другому.
  if (state.planId !== plan.plan_id || (manifestProp && state.manifest !== manifestProp)) {
    setState({
      planId: plan.plan_id,
      manifest: manifestProp ?? null,
      error: null,
      loading: !manifestProp,
    });
  }

  useEffect(() => {
    if (manifestProp) return;
    let cancelled = false;
    api
      .manifest(plan.plan_id)
      .then((data) => { if (!cancelled) setState((s) => ({ ...s, manifest: data, loading: false })); })
      .catch((e) => { if (!cancelled) setState((s) => ({ ...s, error: formatApiError(e), loading: false })); })
      .finally(() => { if (!cancelled) setState((s) => ({ ...s, loading: false })); });
    return () => { cancelled = true; };
  }, [plan.plan_id, manifestProp]);

  const { manifest, error, loading } = state;

  const means = manifest ? manifest.means : [];
  const grouped = means.length > 0 ? groupByPlaces(means) : null;
  // средства из самого плана: показываем, когда пригодных строк ведомости нет —
  // сервер вернул пусто, null или отказ (мультивагонный расчёт приходит с номером
  // «local», и запрос ведомости для него падает с «план не найден»)
  const planMeans = Array.isArray(plan.fastening?.means) ? plan.fastening.means : [];
  const usePlanFallback = planMeans.length >  0 && means.length ===  0;
  const fasteningStatus = manifest ? getFasteningStatus(plan, manifest) : "unknown";
  // массу крепежа сервер передаёт и нулём: у цистерны и хоппера средств крепления
  // не требуется вовсе. Ноль — переданный факт, а не молчание сервера, поэтому
  // «сервер не передал» говорим только когда значения нет (null)
  const hardwareMass = manifest?.hardware_mass_kg;
  const massSent = typeof hardwareMass === "number" && Number.isFinite(hardwareMass);

  // содержимое панели: ветви состояния вместо длинной цепочки тернарников
  let body: ReactNode;
  if (loading) {
    body = <p className="muted">Загрузка ведомости…</p>;
  } else if (usePlanFallback) {
    // fallback на плановое fastening.means
    body = (
      <>
        {/* почему показан план, а не ведомость сервера: отказ запроса назван */}
        {error && (
          <p className="muted">
            Сервер не хранит ведомость этого расчёта ({error}) — показаны средства крепления из самого плана.
          </p>
        )}
        <FasteningWarning status={fasteningStatus} />
        <ul className="fastening">
          {(planMeans as Array<Record<string, unknown>>).filter((m) => m && typeof m === "object").map((m, i) => (
            <li key={i}>
              {/* имя средства сервер отдаёт с пометкой ссылки — те же слова,
                  что в ведомости; точное значение остаётся в подсказке строки */}
              <b title={typeof m.type === "string" ? m.type : undefined}>{meansNameText(String(m.type ?? ""))}</b>
              {m.gap_mm != null && <> · зазор {m.gap_mm} мм</>}
              {m.required_force_t != null && <> · усилие {m.required_force_t} тс</>}
              {Array.isArray(m.section_mm) && <> · сечение {m.section_mm.filter((v) => v != null).join("×")} мм</>}
            </li>
          ))}
        </ul>
      </>
    );
  } else if (error) {
    body = (
      <>
        <p className="error">Не загружена: {error}</p>
        {/* план из офлайн-кэша открывается после устаревания плана на сервере:
            ведомость не грузится, но если средств крепления не требуется по
            устройству вагона — причина известна из самого плана и называется
            (приёмка зоны «думпкар»: экран молчал одним «Не загружена») */}
        {planMeans.length ===  0 && meansNotRequiredText(wagonType, openKind) && (
          <p className="muted">{meansNotRequiredText(wagonType, openKind)}</p>
        )}
      </>
    );
  } else if (means.length === 0) {
    body = (
      <>
        <p className="muted">{emptyMeansText(wagonType, openKind)}</p>
        <FasteningWarning status={fasteningStatus} />
      </>
    );
  } else {
    body = (
      <>
        {Array.from(grouped!.entries()).map(([place, rows]) => (
          <div key={place} className="fastening-group">
            {/* заголовок группы словами; точный список номеров — в подсказке */}
            <h4 title={`места груза: ${place}`}>{placesGroupTitle(place)}</h4>
            <table className="manifest-table">
              <thead>
                <tr>
                  <th scope="col">Средство крепления</th>
                  <th scope="col">Сечение, мм (толщина × ширина)</th>
                  <th scope="col">Длина, мм</th>
                  <th scope="col">Количество, шт</th>
                  <th scope="col">Усилие, тс (тонна-сила)</th>
                  <th scope="col">Гвозди (длина × диаметр), мм</th>
                  <th scope="col">Проволока (диаметр), мм</th>
                  <th scope="col">Пункт правил</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {/* имя средства словами: сырое значение сервера с сокращением
                        ссылки остаётся в подсказке строки */}
                    <td title={r["средство"] || undefined}>
                      {(r["средство"] && meansNameText(r["средство"])) || "—"}
                    </td>
                    <td>{r["сечение_мм"] || "—"}</td>
                    <td>{r["длина_мм"] != null ? r["длина_мм"] : "—"}</td>
                    <td>{r["количество"] != null ? r["количество"] : "—"}</td>
                    <td>{r["усилие_тс"] != null ? r["усилие_тс"] : "—"}</td>
                    <td>{r["гвозди"] || "—"}</td>
                    <td>{r["проволока_мм"] != null ? r["проволока_мм"] : "—"}</td>
                    {/* пункт правил словами: «гл. 11 п. 3.2» → «глава 11 пункт 3.2»,
                        точное значение сервера остаётся в подсказке строки */}
                    <td className="muted" title={r["нормпункт"] || undefined}>
                      {(r["нормпункт"] && normRefText(r["нормпункт"])) || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        <FasteningWarning status={fasteningStatus} />
      </>
    );
  }
  return (
    <section className="panel fast">
      <div className="head">
        <h2>Ведомость крепления</h2>
        {/* пояснения ушли в поповер «?»: текстом в панели они отбирали всю её
            высоту, и строки ведомости оставались невидимы */}
        <Hint
          text={[panelHint(wagonType, openKind), PRACTICE_HINT]
            .concat(means.length >  0 ? [COLUMNS_HINT] : [])
            .concat(massSent ? [MASS_HINT] : [])
            .join(" ")}
        />
        {manifest && (
          <span className="muted">
            № плана: {manifest.plan_id}
            {' '}·{' '}
            {massSent ? (
              <>вес крепёжных материалов: {hardwareMass} кг</>
            ) : (
              // массу не выдумываем: называем, что сервер её не передал
              <span className="warn">вес крепёжных материалов: сервер не передал</span>
            )}
          </span>
        )}
      </div>
      <div className="body pad">
        {body}
        <h3>Проверка по правилам перевозки</h3>
        {/* коды статусов — в подсказке абзаца, на виду слова */}
        <p className="muted tight" title={`${plan.norms.norms_status} · ${plan.norms.compliance_status}`}>
          статус: {statusChip(NORMS_STATUS_LABEL as Record<string, string>, plan.norms.norms_status).text}
          {" · "}
          схема размещения: {statusChip(COMPLIANCE_LABEL as Record<string, string>, plan.norms.compliance_status).text}
        </p>
        {plan.unplaced.length > 0 && (
          <>
            <h3>Не вошло (не поместилось)</h3>
            <ul className="fastening">
              {/* причина в подсказке: у мультивагона сервер её не называет — тогда title пустой */}
              {plan.unplaced.map((u, i) => (
                <li key={i} title={u.reason ?? ""}>
                  {cargoNameOf(u.type_id)}: {u.quantity} шт — {unplacedChip(u.reason).text}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
});

