// Панель рекомендаций «как должно быть» (v25): все допустимые вагоны, крепление,
// погрузка. Продукт советующий — клиент приносит груз, а не парк.
import { useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import type { CalcRequest, CompareRow } from "../api/types";
import { bestReasonText, recommendReasonText, utilizationText } from "./compareText";
import { meansNameText, modelLabelSameAsCompare, normRefText, productionStatusLabel } from "./labels";
// причина погрузки приходит с сервера и может содержать идентификатор пресета
import { presetTitlesInText } from "./reasons";

interface WagonOption {
  wagon_id: string;
  name?: string;
  wagons_needed: number;
  payload_utilization: number;
  norm_chapters: string[];
  service_life_years?: number | null;
  production_status?: string;
  production_since?: number | null;
  // промышленный/узкоколейный ПС — не магистральная сеть 1520 мм (v35): без
  // пометки такой вагон выглядел равноправным вариантом для магистральной перевозки
  industrial?: boolean;
}

interface FasteningMean {
  type?: string;
  section_mm?: (number | null)[] | null;
  length_mm?: number | null;
  count?: number | null;
  required_force_t?: number | null;
  nails?: (number | null)[] | null;
  wire_diameter_mm?: number | null;
  norm_point?: string;
}

interface Recommendation {
  cargo_summary: { positions: number; total_mass_t: number; categories: string[] };
  wagons: WagonOption[];
  recommended_wagon_id: string | null;
  fastening: {
    means: FasteningMean[];
    hardware_mass_kg: number;
    payload_with_hardware_t: number;
    tie_points_available: boolean;
    alternatives: string[];
    door_guard_needed: boolean;
  } | null;
  loading: {
    mechanized_loading_needed: boolean;
    reasons: string[];
    loader_wheel_load_kn_options: number[];
    loader_norm: string;
  };
  mode: string;
  warnings?: string[];
}


/** Чистое представление результата рекомендации (SSR-рендер в тестах). */
/** Чистое представление рекомендации (SSR-рендер в тестах). items — комплект
 *  запроса: по нему место вне справочника называется габаритами и массой. */
export function RecommendView({ rec, items }: { rec: Recommendation; items?: CalcRequest["items"] }) {
  // причина рекомендации — из чисел таблицы, без общих фраз
  const reason = recommendReasonText(rec.wagons, rec.recommended_wagon_id);
  // альтернативы крепления приходят с пунктами правил («ЦМ-943 гл. 11 п. 2.8») —
  // сокращения расшифровываем при показе, точное значение остаётся в подсказке;
  // сервер может не прислать их вовсе — тогда строки нет
  const alternatives = rec.fastening?.alternatives ?? [];
  return (
    <>
      <h3>Вагоны ({rec.wagons.length} допустимых)</h3>
      <p className="muted small">«Загрузка» — какая доля грузоподъёмности занята; ★ — рекомендуемая модель.</p>
      <table className="recommend-table">
        <thead>
          <tr>
            <th scope="col">Модель</th><th scope="col">Вагонов</th><th scope="col">Загрузка</th>
            <th scope="col">Раздел правил перевозок</th><th scope="col">Срок, лет</th><th scope="col">Выпуск</th>
          </tr>
        </thead>
        <tbody>
          {rec.wagons.slice(0, 10).map((w) => (
            <tr
              key={w.wagon_id}
              className={w.wagon_id === rec.recommended_wagon_id ? "best" : undefined}
            >
              {/* модель названием из паспорта; точный идентификатор — в подсказке */}
              {/* модель названием из паспорта; точный идентификатор — в подсказке.
                  Название сервера может отличаться от сида только вариантом номера
                  («13-9004М» против «13-9004»): тогда берём подпись сида, чтобы
                  рекомендация и сравнение ниже не расходились (приёмка блока ввода) */}
              <td title={`модель ${w.wagon_id}`}>{modelLabelSameAsCompare(w.wagon_id, w.name)}{w.wagon_id === rec.recommended_wagon_id ? " ★ " : ""}
                {w.wagon_id === rec.recommended_wagon_id && <span className="sr-only">рекомендуемая модель</span>}
                {/* промышленный ПС: сеть 1520 мм им не обслуживается — пометка обязательна */}
                {w.industrial && (
                  <span className="warn" title="промышленный или узкоколейный вагон — не для магистральной сети 1520 мм">
                    {" "}промышленный ПС
                  </span>
                )}</td>
              <td>{w.wagons_needed}</td>
              <td>{utilizationText(w.wagons_needed, w.payload_utilization)}</td>
              {/* разделы правил словами: сокращения и служебные пометки сервера не показываем */}
              <td title={w.norm_chapters.join("; ")}>
                {w.norm_chapters.map((c) => normRefText(c)).filter(Boolean).join("; ") || "—"}
              </td>
              <td>{w.service_life_years ?? "—"}</td>
              <td>{productionStatusLabel(w.production_status, w.production_since)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* почему рекомендована эта модель: только факты сравнения допустимых */}
      {reason && <p className="muted">{reason}</p>}
      {rec.fastening && (
        <>
          <h3>Крепление</h3>
          <ul>
            {rec.fastening.means.map((m, i) => (
              <li key={i} title={m.norm_point ?? undefined}>
                {meansNameText(m.type)}
                {m.section_mm ? ` ${m.section_mm.filter((v): v is number => typeof v === "number").join("×")} мм` : ""}
                {/* длина и количество словами: в ведомости те же столбцы с единицами */}
                {typeof m.length_mm === "number" ? `, длина ${m.length_mm} мм` : ""}
                {typeof m.count === "number" && m.count > 0 ? `, количество ${m.count} шт` : ""}
                {typeof m.required_force_t === "number" && m.required_force_t > 0
                  ? `, усилие ${m.required_force_t.toFixed(3)} тс`
                  : ""}
              </li>
            ))}
          </ul>
          <p className="muted">
            Масса крепежа {rec.fastening.hardware_mass_kg} кг; груз с крепежом{" "}
            {rec.fastening.payload_with_hardware_t} т (масса крепежа входит в грузоподъёмность — приложение 3 к СМГС).
            Точки привязки: {rec.fastening.tie_points_available ? "есть" : "не размечены"}.
          </p>
          {alternatives.length > 0 && (
            /* альтернативы приходят со ссылками на правила с сокращениями — те же
               словари, что в каталоге схем: «гл.» → «глава», «п.» → «пункт» */
            <p className="muted">
              Альтернативы:{" "}
              {alternatives.map((a, i) => (
                <span key={i} title={a}>
                  {normRefText(a) || "—"}
                  {i < alternatives.length - 1 ? "; " : ""}
                </span>
              ))}
            </p>
          )}
        </>
      )}
      {rec.warnings && rec.warnings.length > 0 && (
        <div className="warn">
          <b>Предупреждения:</b>
          <ul>{rec.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}
      <h3>Погрузка</h3>
      <p>
        Механизированная загрузка:{" "}
        <b>{rec.loading.mechanized_loading_needed ? "нужна" : "не требуется"}</b>
      </p>
      {/* причина погрузки: название из справочника, для места вне зерна клиента — род и габариты */}
      {rec.loading.reasons.length > 0 && (
        <ul>{rec.loading.reasons.map((r, i) => <li key={i}>{presetTitlesInText(r, items)}</li>)}</ul>
      )}
      {/* норма колеса погрузчика: числа из ответа плюс ссылка на ГОСТ */}
      <p className="muted">
        Норма на колесо погрузчика: {rec.loading.loader_wheel_load_kn_options.join(" или ")} кН ({rec.loading.loader_norm})
      </p>
    </>
  );
}

/** Имена моделей из ответа рекомендации. Рекомендация и сравнение — таблицы
 *  одной панели: подпись одной модели в них не должна расходиться, иначе сверху
 *  написано «Крытый вагон NNN», а снизу той же модели — «модель NNN». Сервер
 *  названия сравниваемых моделей не присылает, а рекомендации — присылает. */
function namesByWagon(rec: Recommendation | null): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const w of rec?.wagons ?? []) out[w.wagon_id] = w.name;
  return out;
}

/** Чистое представление сравнения вагонов (SSR-рендер в тестах). names — названия
 *  моделей из ответа рекомендации: без них модель вне справочника клиента
 *  подписывалась бы голым «модель NNN» рядом с полным названием сверху. */
export function CompareView({
  rows,
  best,
  names,
}: {
  rows: CompareRow[];
  best?: string | null;
  names?: Record<string, string | undefined>;
}) {
  if (!rows.length) return <p className="muted">Нет моделей для сравнения.</p>;
  const reason = bestReasonText(rows, best);
  return (
    <>
      <h3>Сравнение вагонов ({rows.length})</h3>
      <table className="recommend-table">
        <thead>
          <tr><th scope="col">Модель</th><th scope="col">Вагонов</th><th scope="col">Загрузка</th>
              <th scope="col">Крепёж, кг</th><th scope="col">Точки привязки</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.wagon_id}
                className={r.wagon_id === best ? "best" : undefined}>
              {/* модель названием из ответа рекомендации, иначе — из справочника панели */}
              <td title={`модель ${r.wagon_id}`}>{names?.[r.wagon_id]?.trim() ? modelLabelSameAsCompare(r.wagon_id, names[r.wagon_id]) : modelLabelSameAsCompare(r.wagon_id)}{r.wagon_id === best ? " ★ " : ""}
                {r.wagon_id === best && <span className="sr-only">рекомендуемая модель</span>}</td>
              <td>{r.wagons_needed}</td>
              <td>{utilizationText(r.wagons_needed, r.payload_utilization)}</td>
              <td>{r.hardware_mass_kg.toFixed(1)}</td>
              <td>{r.tie_points_available ? "есть" : "не размечены"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* причина выбора — из чисел таблицы, без общих фраз */}
      {reason && <p className="muted">{reason}</p>}
    </>
  );
}

export function RecommendPanel({ req }: { req: CalcRequest }) {
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cmp, setCmp] = useState<{ rows: CompareRow[]; best?: string | null } | null>(
    null);

  const run = () => {
    setBusy(true);
    setError(null);
    api
      .recommend(req)
      .then((r) => setRec(r as unknown as Recommendation))
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setBusy(false));
  };

  const compare = () => {
    setBusy(true);
    setError(null);
    api
      .compare(req)
      .then((r) => setCmp({ rows: r.rows as CompareRow[], best: r.best }))
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setBusy(false));
  };

  return (
    <section className="panel recommend">
      <div className="head">
        <h2>Рекомендация «как должно быть»</h2>
        <button type="button" className="btn sm" onClick={run} disabled={busy}>
          {busy ? "Считаю…" : "Порекомендовать"}
        </button>
        <button type="button" className="btn sm" onClick={compare} disabled={busy}>
          Сравнить вагоны
        </button>
      </div>
      <div className="body pad">
        <p className="muted">
          {req.items.length
            ? "Продукт советующий: клиент приносит груз, а не парк."
            : "Добавьте груз в запрос."}
        </p>
        {error && <p className="error">Рекомендация не рассчитана: {error}</p>}
        {rec && <RecommendView rec={rec} items={req.items} />}
        {cmp && <CompareView rows={cmp.rows} best={cmp.best} names={namesByWagon(rec)} />}
      </div>
    </section>
  );
}
