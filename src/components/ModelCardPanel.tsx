// Карточка модели вагона в каталоге (v37): модель, номенклатура, схема
// крепления, оценка вывода из эксплуатации.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { normRefText, productionStatusLabel, wagonModelLabel } from "./labels";
import { Button, DataTable, EmptyState, Panel } from "./ui";
import type { Column } from "./ui";

interface ModelCard {
  wagon_id: string;
  model: Record<string, unknown>;
  cargo_categories: { category: string; name: string; chapter: string }[];
  typical_fastening_scheme: {
    category: string; chapter: string; means: string[]; norm_point: string;
  } | null;
  withdrawal_estimate: {
    service_life_years: number;
    production_status: string;
    normal_year?: number;
    extended_year?: number;
    note?: string;
  } | null;
}


export function ModelCardPanel({ wagonId }: { wagonId: string }) {
  const [card, setCard] = useState<ModelCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .modelCard(wagonId)
      .then((r) => {
        setCard(r as unknown as ModelCard);
      })
      .catch((e) => setError(formatApiError(e)));
  }, [wagonId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  if (error) {
    return (
      <Panel title="Карточка модели">
        <p className="muted" role="alert">Карточка модели не загрузилась: {error}</p>
        {/* кнопка повтора — вариант дизайн-системы, а не браузерная по умолчанию */}
        <Button size="sm" onClick={load}>Повторить</Button>
      </Panel>
    );
  }
  if (!card) {
    return (
      <Panel title="Карточка модели">
        <EmptyState title="Загружаем карточку модели…" />
      </Panel>
    );
  }

  const m = card.model;
  // живой сервер отдаёт внутренние размеры полем inner (а не inner_mm): у
  // открытого ПС высоты кузова нет — тогда вся тройка пустая
  const inner = (m.inner ?? m.inner_mm) as { length?: number; width?: number; height?: number }
    | undefined;
  const est = card.withdrawal_estimate;

  // строки паспорта описываем данными: единая таблица оболочки вместо своей
  // разметки; неопубликованное поле строкой не рисуется, а не печатает «null»
  // неопубликованное значение — пустая ячейка, а не слово «undefined» или ноль
  const val = (v: unknown): string => (v == null ? "" : String(v));
  const rows: { label: string; value: string; title?: string }[] = [
    { label: "Грузоподъёмность, т", value: val(m.payload_t), title: "максимальная масса груза" },
    { label: "Масса тары, т", value: val(m.tare_t), title: "масса порожнего вагона" },
    {
      label: "Кузов, мм",
      value: inner ? [inner.length, inner.width, inner.height].filter(Boolean).join("×") : "—",
      title: "внутренние размеры кузова",
    },
    { label: "Срок службы, лет", value: val(m.service_life_years) },
  ];
  // оси и осевая нагрузка — из живого паспорта модели; если не опубликованы,
  // строка не рисуется, а не печатает «null»
  if (m.axles) rows.push({ label: "Оси", value: val(m.axles), title: "число осей по паспорту" });
  if (m.axle_load_t) {
    rows.push({ label: "Осевая нагрузка, тс", value: val(m.axle_load_t), title: "допускаемая нагрузка на ось" });
  }
  if (m.floor_height_urg) {
    rows.push({
      label: "Высота пола над УГР, мм",
      value: val(m.floor_height_urg),
      title: "высота пола над уровнем головок рельсов",
    });
  }
  // объём кузова: у хоппера — бункеры (hopper_volume_m3), у думпкара и остальных
  // моделей — паспортный body_volume_m3; одно значение на модель, поэтому вторая
  // строка только когда первой нет
  if (m.hopper_volume_m3 ?? m.body_volume_m3) {
    rows.push({ label: "Объём кузова, м³", value: val(m.hopper_volume_m3 ?? m.body_volume_m3) });
  }
  // у цистерны объём принадлежит котлу, а не кузову: сервер его передаёт,
  // но карточка молчала — особенность типа не была видна
  if (m.tank_volume_m3) rows.push({ label: "Объём котла, м³", value: val(m.tank_volume_m3) });

  const columns = [
    { key:"param", header:"Параметр", cell:(r) => <span title={r.title}>{r.label}</span> },
    { key:"value", header:"Значение", cell:(r) => r.value },
  ] satisfies Column<{ label: string; value: string; title?: string }>[];

  return (
    <Panel
      // название модели из паспорта, а не голый идентификатор; точный код — в подсказке
      title={wagonModelLabel(
        card.wagon_id,
        m.name as string | undefined,
        m.type as string | undefined,
        m.open_kind as string | undefined,
      )}
      actions={
        // статус с годом начала выпуска — тем же словом, что в рекомендации и
        // сравнении: модель отвечает production_since, карточка его молча теряла
        <span className="muted"
          // точный код статуса — в подсказке строки для сверки с сервером;
          // поля нет вовсе — подсказки нет это пробел данных а не код
          title={typeof m.production_status === "string" ? `статус выпуска в данных модели: ${m.production_status}` : undefined}>
          {productionStatusLabel(m.production_status as string | undefined, m.production_since as number | undefined)}
        </span>
      }
    >
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.label} />

      {est && (
        <p className="muted">
            {est.note}
            {est.normal_year ? ` (нормативный ${est.normal_year}` : ""}
            {est.extended_year ? `, предельный ${est.extended_year})` : ""}
          </p>
        )}

        <h3>Принимаемые грузы</h3>
        <ul>
          {card.cargo_categories.map((c) => (
            <li key={c.category} title={c.chapter}>{c.name} — {normRefText(c.chapter) || "—"}</li>
          ))}
        </ul>

        {card.typical_fastening_scheme && (
          <>
            <h3>Типовая схема крепления</h3>
            <p className="muted" title={card.typical_fastening_scheme.chapter}>
              Раздел правил перевозок:{" "}
              {normRefText(card.typical_fastening_scheme.chapter) || "—"}
            </p>
            {card.typical_fastening_scheme.means.length > 0 ? (
              <ul>
                {card.typical_fastening_scheme.means.map((mn, i) =>
                  <li key={i}>{mn}</li>)}
              </ul>
            ) : (
              <p className="muted">Средства крепления не требуются.</p>
            )}
            <p className="muted" title={card.typical_fastening_scheme.norm_point}>
              Основание: {normRefText(card.typical_fastening_scheme.norm_point) || "—"}
            </p>
        </>
      )}
    </Panel>
  );
}