// Карточка модели вагона в каталоге (v37): модель, номенклатура, схема
// крепления, оценка вывода из эксплуатации.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { normRefText, productionStatusLabel, wagonModelLabel } from "./labels";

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
      <section className="panel model-card">
        <div className="head"><h2>Карточка модели</h2></div>
        <div className="body pad">
          <p className="muted" role="alert">Карточка модели не загрузилась: {error}</p>
          {/* кнопка повторяет стиль дизайн-системы: без класса выходит браузерной */}
          <button type="button" className="btn sm" onClick={load}>Повторить</button>
        </div>
      </section>
    );
  }
  if (!card) {
    return (
      <section className="panel model-card">
        <div className="head"><h2>Карточка модели</h2></div>
        <div className="body pad"><p className="muted">Загружаем карточку модели…</p></div>
      </section>
    );
  }

  const m = card.model;
  // живой сервер отдаёт внутренние размеры полем inner (а не inner_mm): у
  // открытого ПС высоты кузова нет — тогда вся тройка пустая
  const inner = (m.inner ?? m.inner_mm) as { length?: number; width?: number; height?: number }
    | undefined;
  const est = card.withdrawal_estimate;

  return (
    <section className="panel model-card">
      <div className="head">
        {/* название модели из паспорта, а не голый идентификатор; точный код — в подсказке */}
        <h2 title={card.wagon_id}>{wagonModelLabel(card.wagon_id, m.name as string | undefined)}</h2>
        {/* статус с годом начала выпуска — тем же словом, что в рекомендации и
            сравнении: модель отвечает production_since, карточка его молча теряла */}
        <span className="muted"
          title={typeof m.production_status === "string" ? `статус выпуска в данных модели: ${m.production_status}` : undefined}>
          {productionStatusLabel(m.production_status as string | undefined, m.production_since as number | undefined)}
        </span>
      </div>
      <div className="body pad">
        <table className="catalog-table">
          <thead>
            <tr><th scope="col">Параметр</th><th scope="col">Значение</th></tr>
          </thead>
          <tbody>
            <tr><td title="максимальная масса груза">Грузоподъёмность, т</td><td>{m.payload_t as number}</td></tr>
            <tr><td title="масса порожнего вагона">Масса тары, т</td><td>{m.tare_t as number}</td></tr>
            <tr>
              <td title="внутренние размеры кузова">Кузов, мм</td>
              <td>
                {inner ? [inner.length, inner.width, inner.height]
                  .filter(Boolean).join("×") : "—"}
              </td>
            </tr>
            <tr><td>Срок службы, лет</td><td>{m.service_life_years as number}</td></tr>
            {/* оси и осевая нагрузка — из живого паспорта модели; если не
                опубликованы, строка не рисуется, а не печатает «null» */}
            {m.axles ? (
              <tr><td title="число осей по паспорту">Оси</td><td>{m.axles as number}</td></tr>
            ) : null}
            {m.axle_load_t ? (
              <tr><td title="допускаемая нагрузка на ось">Осевая нагрузка, тс</td><td>{m.axle_load_t as number}</td></tr>
            ) : null}
            {m.floor_height_urg ? (
              <tr><td title="высота пола над уровнем головок рельсов">Высота пола над УГР, мм</td><td>{m.floor_height_urg as number}</td></tr>
            ) : null}
            {/* объём кузова: у хоппера — бункеры (hopper_volume_m3), у думкара и
                остальных моделей — паспортный body_volume_m3; одно значение на
                модель, поэтому вторая строка только когда первой нет */}
            {(m.hopper_volume_m3 ?? m.body_volume_m3) ? (
              <tr><td>Объём кузова, м³</td>
                  <td>{(m.hopper_volume_m3 ?? m.body_volume_m3) as number}</td></tr>
            ) : null}
            {/* у цистерны объём принадлежит котлу, а не кузову: сервер его
                передаёт, но карточка молчала — особенность типа не была видна */}
            {m.tank_volume_m3 ? (
              <tr><td>Объём котла, м³</td>
                  <td>{m.tank_volume_m3 as number}</td></tr>
            ) : null}
          </tbody>
        </table>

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
      </div>
    </section>
  );
}