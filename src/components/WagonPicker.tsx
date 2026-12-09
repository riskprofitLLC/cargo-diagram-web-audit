// Выбор модели вагона: поиск по номеру и названию, фильтр по типу ПС и карточка
// выбранной модели с опубликованными характеристиками. Данные те же, что у формы:
// серверный каталог (+ сид клиента как офлайн-фолбэк); контракт не меняется.
import { useMemo, useState } from "react";
import { WAGON_LIST } from "../api/client";
import type { WagonInfo } from "../api/types";
import { Hint } from "./Hint";
import { wagonShortLabel, wagonTypeHint } from "./labels";

interface Props {
  value: string;
  /** выбранная модель из текущих источников (сервер/сид) — для карточки характеристик */
  wagon: WagonInfo;
  /** группы моделей «подпись → номера» из wagonGroups() */
  groups: [string, string[]][];
  onChange: (id: string) => void;
}

/** Подпись модели в списке: номер и груз в скобках («11-715 (цемент)»). */
function wagonOptionLabel(id: string): string {
  return wagonShortLabel(id);
}

/** Габариты кузова: нет опубликованной высоты — причина вместо нуля. */
function dimsText(inner: WagonInfo["inner"]): string {
  const base = `${inner.length} × ${inner.width}`;
  return inner.height ? `${base} × ${inner.height} мм` : `${base} мм, высота не опубликована`;
}

/** Объём из паспорта модели: нет значения — пишем причину, а не молчаливый прочерк. */
function volumeHint(volume: number | undefined, what: string) {
  return volume ? (
    <div>
      Объём {what}: <b>{volume} м³</b> — масса груза считается от объёма и плотности (глава 6 ТУ ЦМ-943)
    </div>
  ) : (
    <div>Объём {what} не опубликован производителем — массу груза задайте вручную</div>
  );
}

export function WagonPicker({ value, wagon, groups, onChange }: Props) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  // чем отличается выбранный тип вагона и для каких грузов он — помощь при выборе
  const wagonHint = wagonTypeHint(wagon.type, wagon.open_kind);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .filter(([label]) => !typeFilter || label === typeFilter)
      .map(([label, ids]) => {
        let list = ids;
        if (q) {
          // K3 приёмки: поиск идёт по всем моделям каталога сервера — номеру,
          // названию и типу вагона группы. Раньше словом находились только
          // именованные модели клиентского сида: «цистерн» давал 3 совпадения при
          // 366 цистернах каталога, а остальные модели были доступны лишь фильтром
          // по типу. Название есть не у каждой модели — тип группы закрывает остальные
          list = ids.filter((id) => {
            const name = WAGON_LIST.find((w) => w.wagon_id === id)?.name ?? "";
            return [id, name, label].some((part) => part.toLowerCase().includes(q));
          });
        }
        // выбранная модель остаётся в списке даже под фильтром: иначе контролируемый
        // select сбрасывается в пустую строку и выбор выглядит потерянным
        if (value && ids.includes(value) && !list.includes(value)) list = [value, ...list];
        return [label, list] as [string, string[]];
      })
      .filter(([, ids]) => ids.length > 0);
  }, [groups, query, typeFilter, value]);

  const found = filtered.reduce((s, [, ids]) => s + ids.length, 0);

  return (
    <div className="wagon-picker">
      <label className="field">
        <span className="field-label">
          Поиск модели{" "}
          <Hint text="Введите часть номера, названия или типа вагона — список ниже оставит только подходящие. Фильтр по типу сужает выбор до крытых, платформ, цистерн и других групп." />
        </span>
        <input
          aria-label="Поиск модели вагона"
          type="search"
          value={query}
          placeholder="номер или название, например 11-217"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field-label">Тип вагона</span>
        <select
          aria-label="Тип вагона"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="">все типы ({groups.reduce((s, [, ids]) => s + ids.length, 0)})</option>
          {groups.map(([label, ids]) => (
            <option key={label} value={label}>
              {label} ({ids.length})
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field-label">
          Вагон{" "}
          <Hint text={wagonHint ? `${wagonHint} Список сгруппирован по типам вагонов (крытые, платформы и др.): у каждой модели указан номер и груз в скобках («11-217 (ящики, мешки, паллеты)»). Характеристики выбранного вагона показаны ниже — они ограничивают, сколько груза в него войдёт.` : "Список сгруппирован по типам вагонов (крытые, платформы и др.): у каждой модели указан номер и груз в скобках («11-217 (ящики, мешки, паллеты)»). Характеристики выбранного вагона показаны ниже — они ограничивают, сколько груза в него войдёт."} />
        </span>
        {/* пустое значение не принимаем: пока список моделей догружается с сервера,
            браузер сбрасывает контролируемый select в пустую строку — выбор не подменяем */}
        <select
          value={value}
          onChange={(e) => {
            const id = e.target.value;
            if (id) onChange(id);
          }}
        >
          {filtered.map(([groupName, ids]) => (
            <optgroup key={groupName} label={groupName}>
              {ids.map((w) => (
                <option key={w} value={w}>
                  {wagonOptionLabel(w)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {(query.trim() || typeFilter) && (
        <p className="hint" role="status">
          Найдено моделей: {found}
        </p>
      )}

      {/* карточка выбранной модели: всё из текущих источников, без новых полей контракта */}
      <div className="wagon-info wagon-card">
        <div className="wagon-info-title">
          {wagonShortLabel(wagon.wagon_id, wagon.name, wagon.type, wagon.open_kind)}
        </div>
        {wagon.open_kind === "gondola" ? (
          // масса и тара подписаны общей строкой ниже — здесь не дублируем
          <div>
            <b>
              {wagon.inner.length} × {wagon.inner.width} × {wagon.wall_height_mm ?? wagon.inner.height} мм
            </b>{" "}
            — габариты кузова полувагона (длина × ширина × высота стенок): груз ограничен стенками, крыши нет
          </div>
        ) : wagon.open_kind === "dumpcar" ? (
          <>
            <div>
              <b>
                {wagon.inner.length} × {wagon.inner.width} мм
              </b>{" "}
              — габариты кузова думпкара (длина × ширина): груз сыпучий, отдельных мест нет
            </div>
            {/* думпкар публикует объём кузова полем body_volume_m3 — читаем
                его первым, иначе каждый думпкар выглядел без опубликованного объёма */}
            {volumeHint(wagon.body_volume_m3 ?? wagon.hopper_volume_m3, "кузова")}
          </>
        ) : wagon.type === "open" ? (
          <>
            <div>
              <b>
                {wagon.inner.length} × {wagon.inner.width} мм
              </b>{" "}
              — габариты пола платформы (длина × ширина): полезная площадь, куда ставится груз
            </div>
            <div>
              {wagon.board_height_mm ? (
                <>
                  <b>{wagon.board_height_mm} мм</b> — высота борта: груз на платформу заносят краном сверху,
                  дверного проёма нет
                </>
              ) : (
                // высота борта не опубликована: ноль в паспорте выглядел бы как факт (6 моделей каталога)
                <>высота борта не опубликована производителем — груз считайте открытым сверху, дверного проёма нет</>
              )}
            </div>
            {/* v73: длина по раме — по ней нормы гл. 2/3/8 проверяют выход груза
                за концевую балку; не опубликована — строки нет */}
            {wagon.frame_length_mm != null && (
              <div>
                <b>{wagon.frame_length_mm} мм</b> — длина по раме (концевым балкам): по ней правила проверяют,
                сколько груза может выходить за торец
              </div>
            )}
          </>
        ) : wagon.type === "tank" ? (
          <>
            <div>
              <b>{dimsText(wagon.inner)}</b>{" "}
              — габариты котла цистерны (длина × диаметр × высота): груз — жидкость с уровнем налива, мест нет
            </div>
            {volumeHint(wagon.tank_volume_m3, "котла")}
          </>
        ) : wagon.type === "hopper" ? (
          <>
            <div>
              <b>{dimsText(wagon.inner)}</b>{" "}
              — габариты кузова хоппера (длина × ширина × высота): груз насыпной в бункерах, мест нет
            </div>
            {volumeHint(wagon.hopper_volume_m3, "кузова")}
          </>
        ) : (
          <>
            <div>
              <b>{dimsText(wagon.inner)}</b>{" "}
              — внутренние габариты (длина × ширина × высота): полезное пространство, куда ставится груз
            </div>
            {wagon.door && (
              <div>
                <b>
                  {wagon.door.width} ×{" "}
                  {wagon.door.height != null
                    ? `${wagon.door.height} мм`
                    : "высота не указана в паспорте"}
                </b>{" "}
                — дверной проём посередине борта: весь груз заносят через него, поэтому габариты грузовых мест не
                должны превышать проём
              </div>
            )}
          </>
        )}
        <div>
          <b>{wagon.payload_t} т</b> — грузоподъёмность: максимальная масса груза; <b>{wagon.tare_t} т</b> — тара:
          масса самого порожнего вагона
        </div>
        {/* назначенный срок службы модели — порог предупреждения по году постройки */}
        {wagon.service_life_years && (
          <div>
            <b>{wagon.service_life_years} лет</b> — назначенный срок службы модели (РД 32 ЦВ-202): предупреждение
            появится, если указан год постройки и срок истёк или осталось меньше пяти лет
          </div>
        )}
      </div>
    </div>
  );
}