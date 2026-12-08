// Обратный поиск: какие вагоны принимают категорию груза (v32).
// Ответ на вопрос «чем можно возить X» — без указания конкретного груза.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { compareWagonsById, PRODUCTION_STATUS_LABEL, wagonKindLabel, wagonRowLabel, wagonTypeHint } from "./labels";
// категории груза — единый источник с формой расчёта: подписи и пояснения словами
import { CARGO_CATEGORIES } from "../api/cargo";



interface WagonOption {
  wagon_id: string;
  type?: string;
  open_kind?: string;
  payload_t?: number;
  service_life_years?: number;
  production_status?: string;
  hopper_volume_m3?: number;
}

/** Статус выпуска и вид вагона — из общих словарей панели. */
export function wagonTypeLabel(w: WagonOption): string {
  return wagonKindLabel(w.type, w.open_kind) || "—";
}


export function WagonsForPanel() {
  const [category, setCategory] = useState("tarno-shtuchny");
  // пояснение к выбранной категории: что она значит и когда применяется
  const categoryHint = CARGO_CATEGORIES.find((c) => c.id === category)?.hint;
  const [wagons, setWagons] = useState<WagonOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // запрос в пути (первый или после смены категории): прежний список не выдаём
  // за текущий — пока идёт загрузка, виден только индикатор
  const [loading, setLoading] = useState(true);

  const load = useCallback((cat: string) => {
    setError(null);
    setLoading(true);
    api
      .wagonsFor(cat)
      .then((r) => {
        setWagons(r.wagons as WagonOption[]);
      })
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setLoading(false));
  }, []);

  // первая загрузка — сразу (вне рендера), далее по выбору в select
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(category);
  }, [load, category]);

  return (
    <section className="panel wagons-for">
      <div className="head">
        <h2>Чем можно возить</h2>
        <span className="muted">подбор вагона под вид груза</span>
      </div>
      <div className="body pad">
        <label className="field">
          <span className="field-label">Категория груза</span>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              load(e.target.value);
            }}
          >
            {CARGO_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id} title={c.hint}>{c.title}</option>
            ))}
          </select>
        </label>
        {/* что означает выбранная категория и когда применяется — словами */}
        {categoryHint && <p className="hint">{categoryHint}</p>}
        {error && <p className="error">Не рассчитано: {error}</p>}
        {loading && (
          <p className="muted" role="status">Ищем подходящие вагоны…</p>
        )}
        {!loading && wagons && (
          <>
            <p className="muted">Подходит вагонов: {wagons.length}</p>
            {wagons.length === 0 && (
              <p className="muted">Подходящих вагонов в каталоге нет — выберите другой вид груза.</p>
            )}
            {wagons.length > 0 && (
              <>
                <table className="catalog-table">
                  <thead>
                    <tr>
                      <th scope="col" title="модель из каталога вагонов">Модель</th>
                      <th scope="col" title="вид вагона">Тип</th>
                      <th scope="col" title="максимальная масса груза">Грузоподъёмность, т</th>
                      <th scope="col" title="сколько лет вагон может эксплуатироваться">Срок службы, лет</th>
                      <th scope="col" title="состояние модели на сегодня">Выпуск</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...wagons].sort((a, b) => compareWagonsById(a.wagon_id, b.wagon_id)).slice(0, 40).map((w) => (
                      <tr key={w.wagon_id}>
                        {/* модель названием из общего словаря; точный код — в подсказке */}
                        <td title={`модель ${w.wagon_id}`}>{wagonRowLabel(w.wagon_id)}</td>
                        {/* тип вагона в строке поясняется наведением: чем он отличается и для каких грузов */}
                        <td title={wagonTypeHint(w.type, w.open_kind) ?? undefined}>{wagonTypeLabel(w)}</td>
                        <td>{w.payload_t ?? "—"}</td>
                        <td>{w.service_life_years ?? "—"}</td>
                        <td>{PRODUCTION_STATUS_LABEL[w.production_status ?? ""] ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {wagons.length > 40 && (
                  <p className="muted">… и ещё {wagons.length - 40} моделей</p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
