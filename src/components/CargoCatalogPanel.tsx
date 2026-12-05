// Панель номенклатуры грузов (v33): категории по главам ТУ ЦМ-943 и типовые места.
// Номенклатуру составляет продукт — клиент ничего не вносит.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { CARGO_WAGON_LABEL, normRefText } from "./labels";
import { cargoItemLabel } from "./reasons";

interface CargoItem {
  type_id: string;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  mass?: number | null;
  stackable?: boolean;
  density_kg_m3?: number | null;
}

interface CargoCategory {
  id: string;
  name: string;
  chapter: string;
  wagons: string[];
  items: CargoItem[];
}


export function CargoCatalogPanel() {
  const [cats, setCats] = useState<CargoCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .cargoCatalog()
      .then((r) => {
        setCats(r.categories as CargoCategory[]);
      })
      .catch((e) => setError(formatApiError(e)));
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  if (error) {
    return (
      <section className="panel cargo-catalog">
        <div className="head"><h2>Номенклатура грузов</h2></div>
        <div className="body pad">
          <p className="muted">Не загружена: {error}</p>
          {/* кнопка повторяет стиль дизайн-системы: без класса выходит браузерной */}
          <button type="button" className="btn sm" onClick={load}>Повторить</button>
        </div>
      </section>
    );
  }

  if (!cats) {
    return (
      <section className="panel cargo-catalog">
        <div className="head"><h2>Номенклатура грузов</h2></div>
        <div className="body pad"><p className="muted">Загрузка…</p></div>
      </section>
    );
  }

  if (cats.length === 0) {
    return (
      <section className="panel cargo-catalog">
        <div className="head"><h2>Номенклатура грузов</h2></div>
        <div className="body pad"><p className="muted">Каталог пуст — нет доступных типовых мест для текущих фильтров.</p></div>
      </section>
    );
  }

  return (
    <section className="panel cargo-catalog">
      <div className="head">
        <h2>Номенклатура грузов</h2>
        <span className="muted">
          {cats.length} категорий,{" "}
          {cats.reduce((n, c) => n + c.items.length, 0)} типовых мест
        </span>
      </div>
      <div className="body pad">
        <p className="muted">
          Составлена продуктом по главам ТУ ЦМ-943: клиент выбирает из каталога
          либо приносит свой груз.
        </p>
        {cats.map((c) => (
          <div key={c.id} className="catalog-group">
            <button
              type="button"
              className="catalog-group-head"
              aria-expanded={open === c.id}
              onClick={() => setOpen(open === c.id ? null : c.id)}
            >
              {c.name} <span className="muted">({c.items.length})</span>
            </button>
            {open === c.id && (
              <>
                {/* раздел правил словами: пути модулей и метки происхождения из данных
                    сервера не показываем, точное значение — в подсказке */}
                <p className="muted" title={c.chapter}>
                  Раздел правил перевозок: {normRefText(c.chapter) || "—"}
                </p>
                <p className="muted">
                  Вагоны: {c.wagons.map((w) => CARGO_WAGON_LABEL[w] ?? w).join(", ")}
                </p>
                <table className="catalog-table">
                  <thead>
                    <tr><th scope="col">Типовое место</th><th scope="col">Габариты, мм</th><th scope="col">Масса, кг</th></tr>
                  </thead>
                  <tbody>
                    {c.items.map((i) => (
                      <tr key={i.type_id}>
                        {/* название из справочника, для внесправочных мест — род и габариты;
                            точный код типа остаётся в подсказке строки */}
                        <td title={i.type_id}>{cargoItemLabel(i)}</td>
                        <td>
                          {i.length ? `${i.length}×${i.width}×${i.height}` : "—"}
                          {i.density_kg_m3 ? ` (плотность ${i.density_kg_m3} кг/м³)` : ""}
                        </td>
                        <td>{i.mass ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}