// Панель единого каталога: вагоны в эксплуатации ↔ номенклатура грузов (v21).
// Данные — из GET /v1/catalog; каталог составлен продуктом, клиент ничего не вносит.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import type { Catalog, CatalogWagon } from "../api/types";
import { cargoCategoryLabel, productionStatusLabel, wagonGroupLabel, wagonRowLabel } from "./labels";

export function groupName(w: CatalogWagon): string {
  return wagonGroupLabel(w.type, w.open_kind);
}

function dimsOf(w: CatalogWagon): string {
  const inner = w.inner_mm;
  const dims = inner ? [inner.length, inner.width, inner.height].filter(Boolean).join("×") : "—";
  // объём называем тем словом, каким его называет модель: бункеры хоппера и котёл
  // цистерны — разные части вагона (у цистерны кузова нет вовсе)
  if (w.hopper_volume_m3) return `${dims}, ${w.hopper_volume_m3} м³`;
  if (w.tank_volume_m3) return `${dims}, ${w.tank_volume_m3} м³`;
  return dims;
}

/** Чистое представление каталога (SSR-рендер в тестах, без эффектов). */
export function CatalogView({ catalog, initialOpenGroup }: { catalog: Catalog; initialOpenGroup?: string | null }) {
  const [openGroup, setOpenGroup] = useState<string | null>(initialOpenGroup ?? null);
  const groups = new Map<string, CatalogWagon[]>();
  for (const w of catalog.wagons) {
    const g = groupName(w);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(w);
  }
  return (
    <section className="panel catalog">
      <div className="head">
        <h2>Каталог вагонов и грузов</h2>
        <span className="muted">
          {catalog.wagons.length} моделей вагонов, колея {catalog.gauge_mm} мм
        </span>
      </div>
      <div className="body pad">
        <p className="muted">
          Каталог составлен продуктом: по каждому вагону — какие грузы в него можно возить по правилам технических
          условий погрузки ЦМ-943 и паспортным данным модели.
        </p>
        {[...groups.entries()].map(([g, wagons]) => (
          <div key={g} className="catalog-group">
            <button
              type="button"
              className="catalog-group-head"
              aria-expanded={openGroup === g}
              onClick={() => setOpenGroup(openGroup === g ? null : g)}
            >
              {g} <span className="muted">({wagons.length})</span>
            </button>
            {openGroup === g && (
              <table className="catalog-table data">
                <thead>
                  <tr>
                    <th scope="col">Модель</th>
                    <th scope="col">Грузоподъёмность, т</th>
                    <th scope="col">Размеры кузова, мм</th>
                    {/* на узком экране скрыты (col-secondary) */}
                    <th scope="col" className="col-secondary">Срок службы, лет</th>
                    <th scope="col" className="col-secondary">Выпуск</th>
                    <th scope="col">Какие грузы принимает</th>
                  </tr>
                </thead>
                <tbody>
                  {wagons.map((w) => (
                    <tr key={w.wagon_id}>
                      {/* модель названием из общего словаря; точный код — в подсказке */}
                      <td title={`модель ${w.wagon_id}`}>{wagonRowLabel(w.wagon_id)}</td>
                      <td>{w.payload_t ?? "—"}</td>
                      <td>{dimsOf(w)}</td>
                      <td>{w.service_life_years ?? "—"}</td>
                      {/* статус выпуска — из общего словаря панели, те же слова, что в
                          подборе вагона и карточке модели */}
                      <td>{productionStatusLabel(w.production_status)}</td>
                      {/* род груза названием из общего словаря: сервер может отдать
                          только код категории, а он пользователю ничего не говорит */}
                      <td>{w.cargo_categories.map((c) => c.name || cargoCategoryLabel(c.category)).join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function CatalogPanel() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .catalog()
      .then(setCatalog)
      .catch((e) => setError(formatApiError(e)));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (error) {
    return (
      <section className="panel catalog">
        <div className="head">
          <h2>Каталог вагонов и грузов</h2>
        </div>
        <div className="body pad">
          <p className="muted" role="alert">
            Не удалось загрузить каталог вагонов: {error}
          </p>
          <button type="button" className="btn sm" onClick={load}>
            Повторить
          </button>
        </div>
      </section>
    );
  }
  if (!catalog) {
    return (
      <section className="panel catalog">
        <div className="head">
          <h2>Каталог вагонов и грузов</h2>
        </div>
        <div className="body pad">
          <p className="muted">Загружаем каталог вагонов…</p>
        </div>
      </section>
    );
  }
  // сервер ответил пустым каталогом — это не ошибка запроса, но и не результат:
  // объясняем причину и даём действие вместо пустого блока
  if (catalog.wagons.length === 0) {
    return (
      <section className="panel catalog">
        <div className="head">
          <h2>Каталог вагонов и грузов</h2>
        </div>
        <div className="body pad">
          <div className="empty">
            <div className="empty-title">В каталоге пока нет моделей вагонов</div>
            Каталог собирается из данных сервера. Если модели должны быть — нажмите «Повторить»: возможно, ответ
            пришёл пустым из-за сбоя связи.
            <button type="button" className="btn sm" onClick={load}>
              Повторить
            </button>
          </div>
        </div>
      </section>
    );
  }
  return <CatalogView catalog={catalog} />;
}
