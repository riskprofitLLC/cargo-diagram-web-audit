// Панель номенклатуры грузов (v33): категории по главам ТУ ЦМ-943 и типовые места.
// Номенклатуру составляет продукт — клиент ничего не вносит.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { CARGO_WAGON_LABEL, normRefText } from "./labels";
import { cargoItemLabel } from "./reasons";
import { Button, DataTable, EmptyState, Panel } from "./ui";
import type { Column } from "./ui";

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
      <Panel title="Номенклатура грузов">
        <p className="muted">Не загружена: {error}</p>
        {/* кнопка повторя — вариант дизайн-системы, а не браузерная по умолчанию */}
        <Button size="sm" onClick={load}>Повторить</Button>
      </Panel>
    );
  }

  if (!cats) {
    return (
      <Panel title="Номенклатура грузов">
        <p className="muted">Загрузка…</p>
      </Panel>
    );
  }

  if (cats.length === 0) {
    return (
      <Panel title="Номенклатура грузов">
        <EmptyState title="Каталог пуст — нет доступных типовых мест для текущих фильтров." />
      </Panel>
    );
  }

  // колонки типовых мест описываем данными: единая таблица оболочки вместо
  // своей разметки; код типа остаётся в подсказке строки
  const itemColumns: Column<CargoItem>[] = [
    {
      key: "item",
      header: "Типовое место",
      // название из справочника, для внесправочных мест — род и габариты;
      // точный код типа остаётся в подсказке строки
      cell: (i) => <span title={i.type_id}>{cargoItemLabel(i)}</span>,
    },
    {
      key: "dims",
      header: "Габариты, мм",
      cell: (i) => (
        <>
          {i.length ? `${i.length}×${i.width}×${i.height}` : "—"}
          {i.density_kg_m3 ? ` (плотность ${i.density_kg_m3} кг/м³)` : ""}
        </>
      ),
    },
    { key: "mass", header: "Масса, кг", cell: (i) => i.mass ?? "—" },
  ];

  return (
    <Panel
      title="Номенклатура грузов"
      actions={
        <span className="muted">
          {cats.length} категорий, {cats.reduce((n, c) => n + c.items.length, 0)} типовых мест
        </span>
      }
    >
      <p className="muted">
        Составлена продуктом по главам ТУ ЦМ-943: клиент выбирает из каталога либо приносит свой груз.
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
              {/* наливные и насыпные грузы не делятся на места: габаритов и массы
                  у них в номенклатуре нет, и два прочерка в строке читались как
                  неполные данные — предел для такого груза сервер считает по
                  объёму котла цистерны или бункеров кузова */}
              {c.items.every((i) => !i.length && !i.mass) && (
                <p className="muted">
                  Отдельных мест у грузов этой категории нет: предел считает сервер по объёму котла
                  цистерны или бункеров кузова — габариты и масса одного места к ним неприменимы.
                </p>
              )}
              <DataTable columns={itemColumns} rows={c.items} rowKey={(i) => i.type_id} />
            </>
          )}
        </div>
      ))}
    </Panel>
  );
}
