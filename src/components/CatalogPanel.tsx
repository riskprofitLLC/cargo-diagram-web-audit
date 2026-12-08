// Панель единого каталога: какие грузы принимает каждый тип вагона (v21).
// Сводка идёт по типам вагона, но паспортные значения группы — на экране: срок
// службы, состав выпуска и объём (котёл цистерны либо бункеры кузова) посчитаны
// по моделям группы из того же каталога сервера. Модель, габариты,
// грузоподъёмность, тара и база тележек остались в таблице моделей экрана
// «Каталог» — построчный список всех моделей дважды на экране не дублируем.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import type { Catalog, CatalogWagon } from "../api/types";
import { cargoCategoryLabel, PRODUCTION_STATUS_LABEL, wagonGroupLabel } from "./labels";
import { Button, DataTable, EmptyState, Panel } from "./ui";
import type { Column } from "./ui";

export function groupName(w: CatalogWagon): string {
  return wagonGroupLabel(w.type, w.open_kind);
}

/** Строка сводки: тип вагона, число моделей, роды грузов и паспортные
 *  значения группы — срок службы, состав выпуска и объём. */
export interface GroupRow {
  group: string;
  count: number;
  categories: string;
  serviceLife: string;
  production: string;
  volume: string;
}

/** Диапазон опубликованных значений: одно значение — оно само, несколько — от
 *  меньшего к большему; ни одного — null. */
function rangeText(values: number[]): string | null {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? `${min}` : `${min}–${max}`;
}

/** Срок службы моделей группы: опубликованные годы диапазоном; ни одного
 *  опубликованного значения — «не опубликовано», а не прочерк без причины. */
export function serviceLifeText(wagons: CatalogWagon[]): string {
  const years = wagons
    .map((w) => w.service_life_years)
    .filter((y): y is number => typeof y === "number" && y > 0);
  return rangeText(years) ?? "не опубликовано";
}

/** Состав выпуска группы словами по статусам с числом моделей; код вне словаря
 *  называем нерасшифрованным, сырой код на экран не печатаем. */
export function productionText(wagons: CatalogWagon[]): string {
  const counts = new Map<string, number>();
  for (const w of wagons) {
    const key = w.production_status ?? "unknown";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, n]) => `${PRODUCTION_STATUS_LABEL[key] ?? "статус не расшифрован"}: ${n}`)
    .join(", ");
}

/** Объём группы по устройству вагона: у цистерны он принадлежит котлу, у хоппера
 *  и думпкара — бункерам кузова; разных значений несколько — диапазоном. */
export function volumeText(wagons: CatalogWagon[]): string {
  const parts: string[] = [];
  const tank = rangeText(
    wagons.map((w) => w.tank_volume_m3).filter((v): v is number => typeof v === "number" && v > 0),
  );
  const hopper = rangeText(
    wagons.map((w) => w.hopper_volume_m3).filter((v): v is number => typeof v === "number" && v > 0),
  );
  if (tank) parts.push(`котёл ${tank} м³`);
  if (hopper) parts.push(`бункеры ${hopper} м³`);
  return parts.length > 0 ? parts.join(", ") : "—";
}

/** Роды грузов группы словами; пустой список — прочерк с причиной. */
function categoriesOf(wagons: CatalogWagon[]): string {
  const names = new Set<string>();
  for (const w of wagons) {
    for (const c of w.cargo_categories) names.add(c.name || cargoCategoryLabel(c.category));
  }
  return names.size > 0 ? [...names].join(", ") : "—";
}

/** Чистое представление каталога (SSR-рендер в тестах, без эффектов). */
export function CatalogView({ catalog }: { catalog: Catalog }) {
  const groups = new Map<string, CatalogWagon[]>();
  for (const w of catalog.wagons) {
    const g = groupName(w);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(w);
  }
  const rows: GroupRow[] = [...groups.entries()].map(([group, wagons]) => ({
    group,
    count: wagons.length,
    categories: categoriesOf(wagons),
    serviceLife: serviceLifeText(wagons),
    production: productionText(wagons),
    volume: volumeText(wagons),
  }));
  const columns: Column<GroupRow>[] = [
    { key: "group", header: "Тип вагона", cell: (r) => r.group },
    { key: "count", header: "Моделей", cell: (r) => r.count },
    // род груза названием из общего словаря: сервер может отдать только код
    // категории, а он пользователю ничего не говорит
    { key: "cats", header: "Какие грузы принимает", cell: (r) => r.categories },
    // паспортные значения группы по её моделям из того же каталога сервера
    { key: "life", header: "Срок службы, лет", cell: (r) => r.serviceLife },
    { key: "production", header: "Выпуск", cell: (r) => r.production },
    { key: "volume", header: "Объём котла / бункеров, м³", cell: (r) => r.volume },
  ];
  return (
    <Panel
      title="Какие грузы принимает каждый тип вагона"
      actions={<span className="muted">{catalog.wagons.length} моделей</span>}
    >
      <p className="muted">
        Состав по единому каталогу сервера. Срок службы, выпуск и объём названы по моделям группы; остальные
        паспортные данные — в таблице моделей выше.
      </p>
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.group} />
    </Panel>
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
      <Panel title="Какие грузы принимает каждый тип вагона">
        <p className="muted" role="alert">
          Не удалось загрузить каталог вагонов: {error}
        </p>
        <Button size="sm" onClick={load}>
          Повторить
        </Button>
      </Panel>
    );
  }
  if (!catalog) {
    return (
      <Panel title="Какие грузы принимает каждый тип вагона">
        <p className="muted">Загружаем каталог вагонов…</p>
      </Panel>
    );
  }
  // сервер ответил пустым каталогом — это не ошибка запроса, но и не результат:
  // объясняем причину и даём действие вместо пустого блока
  if (catalog.wagons.length === 0) {
    return (
      <Panel title="Какие грузы принимает каждый тип вагона">
        <EmptyState title="В каталоге пока нет моделей вагонов">
          Каталог собирается из данных сервера. Если модели должны быть — нажмите «Повторить»: возможно, ответ
          пришёл пустым из-за сбоя связи.
          <div>
            <Button size="sm" onClick={load}>
              Повторить
            </Button>
          </div>
        </EmptyState>
      </Panel>
    );
  }
  return <CatalogView catalog={catalog} />;
}
