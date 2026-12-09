// Панель сравнения вагонов на странице расчёта (v35): «чем выгоднее возить»
// этот комплект. Обёртка над RecommendPanel, которая сразу открывает сравнение.
import { memo, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import type { CalcRequest, CompareRow } from "../api/types";
import { bestReasonText, utilizationText } from "./compareText";
import { compareWagonsById, wagonRowLabel } from "./labels";

interface CompareResponse {
  cargo_summary: { positions: number; total_mass_t: number };
  compared: number;
  rows: CompareRow[];
  best: string | null;
}


export const ComparePanel = memo(function ComparePanel({ req }: { req: CalcRequest }) {
  // итог храним вместе с запросом: смена комплекта или вагона снимает старую
  // таблицу — иначе под новым запросом висело сравнение прошлого
  const [done, setDone] = useState<{ req: CalcRequest; response: CompareResponse } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const response = done && done.req === req ? done.response : null;
  // причина выбора лучшей модели — из чисел таблицы, без общих фраз
  const reason = response && response.best ? bestReasonText(response.rows, response.best) : null;

  const run = () => {
    setBusy(true);
    setError(null);
    api
      .compare(req)
      .then((r) => setDone({ req, response: r }))
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setBusy(false));
  };

  return (
    <section className="panel compare">
      <div className="head">
        <h2>Сравнение вагонов</h2>
        <button type="button" className="btn sm" onClick={run} disabled={busy}>
          {busy ? "Считаю…" : response ? "Пересчитать" : "Сравнить"}
        </button>
      </div>
      <div className="body pad">
        {response && (
          <p className="muted">
            Позиций: {response.cargo_summary.positions}, масса: {response.cargo_summary.total_mass_t} т. Чем выгоднее возить: число вагонов, загрузка, масса крепежа.
          </p>
        )}
        {!response && <p className="muted">Чем выгоднее возить этот комплект: число вагонов, загрузка, масса крепежа.</p>}
        {/* пустой ответ без причины читается как «ничего не произошло» — называем, что моделей не нашлось */}
        {response && response.rows.length === 0 && (
          <p className="warn">Моделей для сравнения не нашлось — измените комплект или категорию груза.</p>
        )}
        {error && <p className="error">Не рассчитано: {error}</p>}
        {response?.rows && response.rows.length > 0 && (
          <>
            {/* пояснение к столбцам: «загрузка» и «точки привязки» — не термины для клиента */}
            <p className="muted small">
              Загрузка — занятая доля грузоподъёмности вагона; точки привязки — места на вагоне
              для крепления растяжками; ★ — самая выгодная модель.
            </p>
            <table className="catalog-table">
            <thead>
              <tr><th scope="col">Модель</th><th scope="col">Вагонов</th><th scope="col">Загрузка</th>
                  <th scope="col">Крепёж, кг</th><th scope="col">Точки привязки</th></tr>
            </thead>
            <tbody>
              {/* сервер отдаёт строки по выгодности (вагонов, затем загрузка):
                  берём 12 лучших и сортируем их по номеру — иначе лучшая модель
                  (звезда) могла не попасть в видимые строки */}
              {[...response.rows].slice(0, 12).sort((a, b) => compareWagonsById(a.wagon_id, b.wagon_id)).map((r) => (
                <tr key={r.wagon_id}
                    className={r.wagon_id === response.best ? "best" : undefined}>
                  {/* модель названием из общего словаря, а не сырым идентификатором;
                      точный код остаётся в подсказке строки */}
                  <td title={`модель ${r.wagon_id}`}>{wagonRowLabel(r.wagon_id)}{r.wagon_id === response.best ? " ★ " : ""}
                    {/* звезда — ориентир для глаза, для скринридера дублируем словом */}
                    {r.wagon_id === response.best && <span className="sr-only">лучшая модель</span>}</td>
                  <td>{r.wagons_needed}</td>
                  <td>{utilizationText(r.wagons_needed, r.payload_utilization)}</td>
                  <td>{r.hardware_mass_kg.toFixed(1)}</td>
                  <td>{r.tie_points_available ? "есть" : "не размечены"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
        {/* почему выгоднее именно эта модель: только факты сравнения */}
        {reason && <p className="muted">{reason}</p>}
        {response?.rows && response.rows.length > 12 && (
          <p className="muted">… и ещё {response.rows.length - 12} моделей</p>
        )}
      </div>
    </section>
  );
});