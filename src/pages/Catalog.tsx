// Каталог: вагоны из клиентского сид-справочника с полными названиями и фильтром по типам ПС
// (аудит, пункт 6 — раньше при недоступном API показывался только один id), типовые схемы и редакции норм.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CalcRequest, WagonInfo } from "../api/types";
import { api, WAGON_LIST } from "../api/client";
import { wagonGroupKey } from "../components/RequestForm";
import { BOX_PRESETS, CONTAINER_PRESETS } from "../api/cargo";
import { Hint } from "../components/Hint";
import {
  doorDimsText,
  normRefText,
  normsDocLabel,
  PRODUCTION_STATUS_LABEL,
  wagonGroupHint,
  wagonGroupOptionLabel,
  WAGON_GROUP_ORDER,
  WAGON_GROUP_SUMMARY_LABEL,
  WAGON_TYPE_HINT,
  WAGON_TYPE_NAME,
} from "../components/labels";
import { CatalogPanel } from "../components/CatalogPanel";
import { RecommendPanel } from "../components/RecommendPanel";
import { WagonsForPanel } from "../components/WagonsForPanel";
import { CargoCatalogPanel } from "../components/CargoCatalogPanel";
import { FasteningSchemesPanel } from "../components/FasteningSchemesPanel";
import { RecommendItemPanel } from "../components/RecommendItemPanel";

// Типовой запрос для рекомендации: клиент приносит груз, а не парк.
// Демо-комплект — из пресетов продукта; реальный запрос идёт из формы расчёта.
const RECOMMEND_REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 10,
  seed: 1,
  items: [
    {
      type_id: "box-1200x800x800",
      length: 1200,
      width: 800,
      height: 800,
      mass: 350,
      quantity: 40,
      stackable: true,
      max_load_on_top: 1000,
      kind: "box",
      category: "tarno-shtuchny",
      allowed_orientations: ["xyz", "yxz"],
    },
  ],
};

/** Строка таблицы каталога: паспортные данные из сида клиента и каталога
 *  сервера; чего нет в источниках — остаётся пустым и выводится прочерком. */
interface CatalogRow {
  wagon_id: string;
  name?: string;
  type?: string;
  open_kind?: string;
  inner: { length: number; width: number; height?: number };
  door?: WagonInfo["door"];
  wall_height_mm?: number;
  board_height_mm?: number;
  hopper_volume_m3?: number;
  tank_volume_m3?: number;
  payload_t: number;
  tare_t?: number;
  bogie_wheelbase_mm?: number;
  service_life_years?: number;
  production_status?: string;
}

/** Слово о габаритах в колонке размеров: у открытого ПС это пол, но у думкара
 *  пола нет — груз лежит в кузове, и характеристики модели называют его кузовом
 *  (приёмочная проверка зоны «думпкар»: колонка звала размеры думкара полом). */
function openDimsNoun(w: { type?: string; open_kind?: string }): string {
  if (w.type !== "open") return "";
  return w.open_kind === "dumpcar" ? " (кузов)" : " (пол)";
}

/** Выбор модели из каталога: уходит в форму расчёта с этой моделью. */
export function Catalog({ onSelectWagon }: { onSelectWagon?: (wagonId: string) => void } = {}) {
  const serverWagons = useQuery({ queryKey: ["wagons"], queryFn: () => api.wagons() });
  const schemes = useQuery({ queryKey: ["schemes"], queryFn: () => api.schemes() });
  const revisions = useQuery({ queryKey: ["revisions"], queryFn: () => api.revisions() });
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  // поиск по модели и названию: каталог на сотни моделей, листать его глазами нельзя
  const [query, setQuery] = useState<string>("");

  // Типы ПС и паспортные поля — из единого каталога сервера (/v1/catalog):
  // без них модели вне клиентского сида попадали в группу «Другие» с нулями
  // в колонках вместо своих характеристик.
  const catalogQ = useQuery({ queryKey: ["catalog"], queryFn: () => api.catalog() });
  const serverTypes = useMemo(() => {
    const out: Record<string, { type?: string; open_kind?: string }> = {};
    for (const w of catalogQ.data?.wagons ?? []) {
      out[w.wagon_id] = { type: w.type, open_kind: w.open_kind ?? undefined };
    }
    return Object.keys(out).length > 0 ? out : null;
  }, [catalogQ.data]);

  // v29: полный список моделей — с сервера (/v1/wagons); локальный справочник
  // остаётся офлайн-фолбэком (ADR-021)
  const serverList = serverWagons.data;
  const list: CatalogRow[] = useMemo(() => {
    const ids = serverList && serverList.length > 0 ? serverList : WAGON_LIST.map((w) => w.wagon_id);
    return ids.map((id): CatalogRow => {
      const seed = WAGON_LIST.find((w) => w.wagon_id === id);
      const cat = catalogQ.data?.wagons?.find((w) => w.wagon_id === id);
      if (!seed && !cat) {
        return { wagon_id: id, type: "other", inner: { length: 0, width: 0 }, payload_t: 0 };
      }
      return {
        wagon_id: id,
        name: seed?.name,
        type: cat?.type ?? seed?.type,
        open_kind: cat?.open_kind ?? seed?.open_kind,
        inner: {
          length: cat?.inner_mm?.length ?? seed?.inner.length ?? 0,
          width: cat?.inner_mm?.width ?? seed?.inner.width ?? 0,
          height: cat?.inner_mm?.height ?? seed?.inner.height,
        },
        door: seed?.door,
        wall_height_mm: seed?.wall_height_mm,
        board_height_mm: seed?.board_height_mm,
        hopper_volume_m3: cat?.hopper_volume_m3 || undefined,
        tank_volume_m3: cat?.tank_volume_m3 || undefined,
        payload_t: cat?.payload_t ?? seed?.payload_t ?? 0,
        tare_t: seed?.tare_t,
        bogie_wheelbase_mm: seed?.bogie_wheelbase_mm ?? undefined,
        service_life_years: cat?.service_life_years ?? undefined,
        production_status: (cat?.production_status ??
          (seed as { production_status?: string } | undefined)?.production_status) as string | undefined,
      };
    });
  }, [serverList, catalogQ.data]);

  // фильтр по типу считается от фактического списка: иначе выбор группы,
  // которой нет в клиентском сиде, показывал бы пустую таблицу
  const types = useMemo(() => {
    const set = new Set(list.map((w) => wagonGroupKey(w.wagon_id, serverTypes)));
    const known = WAGON_GROUP_ORDER.filter((t) => set.has(t));
    const rest = [...set].filter((t) => !WAGON_GROUP_ORDER.includes(t)).sort();
    return [...known, ...rest];
  }, [list, serverTypes]);

  // статусы выпуска только присутствующих в каталоге моделей: пустых вариантов
  // в фильтре нет — каждый вариант называет число моделей. Статус вне словаря
  // панели сервер мог добавить новым: такой вариант идёт последним, как пришёл
  const statuses = useMemo(() => {
    const set = new Set(list.map((w) => w.production_status ?? "unknown"));
    const known = Object.keys(PRODUCTION_STATUS_LABEL).filter((s) => set.has(s));
    return [...known, ...[...set].filter((s) => !PRODUCTION_STATUS_LABEL[s]).sort()];
  }, [list]);

  // пояснение выбранного в фильтре типа вагона: что это и для каких грузов
  const typeHint = typeFilter === "all" ? null : wagonGroupHint(typeFilter);

  const q = query.trim().toLowerCase();
  const shown = list.filter(
    (w) =>
      (typeFilter === "all" || wagonGroupKey(w.wagon_id, serverTypes) === typeFilter) &&
      // модель без опубликованного статуса считаем «нет данных»: иначе вариант
      // фильтра «нет данных» оставался бы пустым при таких моделях
      (statusFilter === "all" || (w.production_status ?? "unknown") === statusFilter) &&
      (!q || w.wagon_id.toLowerCase().includes(q) || (w.name ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="catalog">
      {/* заголовок называет число показанных моделей: при фильтре или поиске
          он обещал весь каталог, а в таблице оставалась одна строка (приёмка
          блока ввода). Без фильтров shown равен всему списку — текст прежний. */}
      <h2>Вагоны ({shown.length} моделей)</h2>
      <p className="muted">
        {(() => {
          const byKind = new Map<string, number>();
          const byStatus = new Map<string, number>();
          for (const w of list) {
            const k = wagonGroupKey(w.wagon_id, serverTypes);
            byKind.set(k, (byKind.get(k) ?? 0) + 1);
            const st = (w as { production_status?: string }).production_status ?? "unknown";
            byStatus.set(st, (byStatus.get(st) ?? 0) + 1);
          }
          // названия групп и статусов — из общих словарей панели (единообразие
          // с фильтром, таблицей и карточками), а не копиями внутри страницы;
          // неизвестный код сервера называем словом, не печатаем как пришёл
          const groupName = (k: string) => {
            // сводка — из общего словаря групп; неизвестный код сервера называем
            // словом, а не печатаем как пришёл
            const label = WAGON_GROUP_SUMMARY_LABEL[k] ?? wagonGroupOptionLabel(k);
            return label.charAt(0).toLowerCase() + label.slice(1);
          };
          const statusName = (k: string) => PRODUCTION_STATUS_LABEL[k] ?? PRODUCTION_STATUS_LABEL.unknown;
          return (
            [...byKind.entries()].map(([k, n]) => `${groupName(k)}: ${n}`).join(", ") +
            " · " +
            [...byStatus.entries()].map(([k, n]) => `${statusName(k)}: ${n}`).join(", ")
          );
        })()}
      </p>
      {serverWagons.isError && (
        <p className="error">
          Нет связи с сервером — показаны данные из встроенного справочника
          <button className="btn ghost sm" onClick={() => serverWagons.refetch()} aria-label="Повторить запрос вагонов">
            Повторить
          </button>
        </p>
      )}
      {/* список моделей пришёл, а паспортные поля — нет: прочерки в таблице без
          объяснения выглядели бы как «производитель не опубликовал», хотя данные
          просто не загрузились. Причину называем и даём повтор */}
      {catalogQ.isError && (
        <p className="error" role="alert">
          Каталог характеристик моделей не загрузился — в таблице прочерки там, где
          значения ещё не получены с сервера
          <button className="btn ghost sm" onClick={() => catalogQ.refetch()} aria-label="Повторить запрос каталога">
            Повторить
          </button>
        </p>
      )}
      <label className="field catalog-filter" htmlFor="catalog-search">
        <span className="field-label">
          Поиск модели{" "}
          <Hint text="Поиск по номеру модели или полному названию — например, «11-217» или «цистерна»." />
        </span>
        <input
          id="catalog-search"
          type="search"
          value={query}
          placeholder="номер модели или название"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <label className="field catalog-filter" htmlFor="catalog-status-filter">
        <span className="field-label">Статус выпуска</span>
        <select
          id="catalog-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          {/* число моделей в варианте — как у фильтра типа: выбор видно,
              что он даст, до нажатия */}
          <option value="all">все ({list.length})</option>
          {statuses.map((s) => (
            <option key={s} value={s} title={PRODUCTION_STATUS_LABEL[s] ? undefined : `статус в данных каталога: ${s}`}>
              {/* статус вне словаря — не сырой код в списке: сервер мог добавить
                  значение, которого панель не знает; точное — в подсказке */}
              {PRODUCTION_STATUS_LABEL[s] ?? "статус не расшифрован"} ({list.filter((w) => (w.production_status ?? "unknown") === s).length})
            </option>
          ))}
        </select>
      </label>
      <label className="field catalog-filter" htmlFor="catalog-type-filter">
        <span className="field-label">
          Тип вагона{" "}
          <Hint text="Показать в таблице только вагоны одного типа подвижного состава: крытые, платформы, полувагоны и т.д." />
        </span>
        <select
          id="catalog-type-filter"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="all">Все типы ({list.length})</option>
          {types.map((t) => (
            <option key={t} value={t} title={wagonGroupHint(t) ?? undefined}>
              {wagonGroupOptionLabel(t)} (
              {list.filter((w) => wagonGroupKey(w.wagon_id, serverTypes) === t).length})
            </option>
          ))}
        </select>
      </label>
      {/* чем отличается выбранный в фильтре тип и для каких грузов он подходит */}
      {typeFilter !== "all" && typeHint && <p className="hint">{typeHint}</p>}
      {/* каталог сам объясняет каждый тип вагона: чем отличается и для каких грузов */}
      <ul className="hint">
        {Object.entries(WAGON_TYPE_NAME).map(([key, name]) => (
          <li key={key}>
            <b>{name}</b> — {WAGON_TYPE_HINT[key]}
          </li>
        ))}
      </ul>
      {/* единицы измерения и термины расшифровываем один раз над таблицей */}
      <p className="hint">
        Размеры указаны в миллиметрах (мм), масса — в тоннах (т), объём — в кубических метрах (м³).{" "}
        <Hint text="Тара — собственная масса вагона без груза. База тележек — расстояние между центрами соседних тележек: от неё зависит, как вагон вписывается в кривые участки пути." />
      </p>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">модель</th>
            <th scope="col">полное название</th>
            <th scope="col">тип</th>
            <th scope="col">габариты пола/кузова, мм</th>
            {/* второстепенные колонки на узком экране скрыты (col-secondary) */}
            <th scope="col" className="col-secondary">дверь / борт, мм</th>
            <th scope="col">грузоподъёмность, т</th>
            {/* подсказки расшифровывают термины, второстепенные колонки скрыты на узком экране */}
            <th scope="col" className="col-secondary" title="Собственная масса вагона без груза">тара, т</th>
            <th scope="col" className="col-secondary" title="Расстояние между центрами соседних тележек">база тележек, мм</th>
            <th scope="col">расчёт</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((w) => {
            const dims =
              w.inner.length > 0
                ? [
                    w.inner.length,
                    w.inner.width,
                    w.open_kind === "platform" || w.type === "open" ? undefined : w.inner.height,
                  ]
                    .filter(Boolean)
                    .join("×") + openDimsNoun(w)
                : "—";
            const opening = w.door
              // высота проёма не опубликована — причиной, а не сырым null в ячейке
              ? doorDimsText(w.door.width, w.door.height)
              : w.type === "tank"
                // у цистерны кузова нет: объём принадлежит котлу — тем же словом,
                // что и в карточке модели (панель молчала о нём в каталоге)
                ? `котёл ${w.tank_volume_m3 ? `${w.tank_volume_m3} м³` : "объём не опубликован"}`
                : w.open_kind === "gondola"
                ? `стенки ${w.wall_height_mm ?? w.inner.height ?? "—"}`
                : w.open_kind === "dumpcar"
                  ? `откидные борта${w.hopper_volume_m3 ? `, ${w.hopper_volume_m3} м³` : ""}`
                  : w.board_height_mm != null
                    ? `борт ${w.board_height_mm}`
                    : w.hopper_volume_m3
                      ? `бункеры ${w.hopper_volume_m3} м³`
                      : "—";
            return (
              <tr key={w.wagon_id}>
                <td className="mono">{w.wagon_id}</td>
                <td>{w.name ?? "—"}</td>
                {/* тип из каталога сервера: у открытого ПС различаем полувагон и думпкар */}
                <td>
                  {wagonGroupOptionLabel(wagonGroupKey(w.wagon_id, serverTypes))}
                </td>
                <td>{dims}</td>
                <td className="col-secondary">{opening}</td>
                {/* нет опубликованного значения — прочерк с причиной, а не ноль */}
                <td>{w.payload_t > 0 ? w.payload_t : "—"}</td>
                <td>{w.tare_t ? w.tare_t : "—"}</td>
                <td className="col-secondary">{w.bogie_wheelbase_mm ?? "—"}</td>
                {/* выбор модели уходит в форму расчёта — каталог не только справочник */}
                <td>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => onSelectWagon?.(w.wagon_id)}
                    aria-label={`Рассчитать модель ${w.wagon_id}`}
                    title={`Построить схему размещения груза для модели ${w.wagon_id}`}
                  >
                    Рассчитать
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {/* пустая таблица без причины читается как поломка — называем, что сработали фильтры */}
      {shown.length === 0 && (
        <p className="hint">
          Ни одна модель не подходит под выбранные фильтры и поиск — снимите фильтр типа или статуса либо измените запрос.
        </p>
      )}

      <h2>Готовые грузы из справочника ({BOX_PRESETS.length + CONTAINER_PRESETS.length})</h2>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Название</th>
            <th scope="col">габариты, мм</th>
            <th scope="col">форма</th>
            <th scope="col">штабель</th>
            <th scope="col">описание</th>
          </tr>
        </thead>
        <tbody>
          {[...BOX_PRESETS, ...CONTAINER_PRESETS].map((p) => (
            <tr key={p.type_id}>
              <td>{p.title}</td>
              <td>
                {p.length}×{p.width}×{p.height}
              </td>
              <td>{p.kind === "container" ? "контейнер" : "ящик"}</td>
              <td>{p.stackable ? "да" : "нет"}</td>
              {/* описание словами: что за груз, чем возить, какие ограничения */}
              <td>{p.desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">
        Габариты контейнеров — ISO 668 / ГОСТ Р 52202-2004; размещение и крепление контейнеров на платформе — глава 9 ТУ ЦМ-943. Массу брутто указывает пользователь.
      </p>

      <h2>Типовые схемы (глава 11 ТУ ЦМ-943)</h2>
      {schemes.isError ? (
        <p className="error">
          Схемы недоступны
          <button className="btn ghost sm" onClick={() => schemes.refetch()} aria-label="Повторить запрос схем">
            Повторить
          </button>
        </p>
      ) : (
        // название схемы на первом месте, код — второстепенная пометка
        <ul>
          {(schemes.data ?? []).map((s) => (
            <li key={s.scheme_id}>
              {/* название схемы словами; её код — в подсказке, как коды типов груза;
                  источник сервер отдаёт с сокращениями ссылки — расшифровываем;
                  пустой источник называем прочерком, а не пустым местом */}
              <b title={`код схемы в системе: ${s.scheme_id}`}>{s.name}</b>{" "}
              <span className="muted" title={s.source}>({normRefText(s.source) || "—"})</span>
            </li>
          ))}
        </ul>
      )}
      <h2>Редакции нормативов</h2>
      {revisions.isError ? (
        <p className="error">
          Редакции нормативов недоступны
          <button className="btn ghost sm" onClick={() => revisions.refetch()} aria-label="Повторить запрос редакций">
            Повторить
          </button>
        </p>
      ) : (
        revisions.data && (
          <ul>
            {/* название документа вместо имени файла данных сервера; точное имя —
                в подсказке строки */}
            {Object.entries(revisions.data.documents).map(([k, v]) => (
              <li key={k} title={`файл данных сервера: ${k}`}>
                <b>{normsDocLabel(k)}</b> —{" "}
                {/* описание редакции тоже несёт нормативные пометки («открытый ПС»):
                    сокращения расшифровываем, точное значение — в подсказке */}
                <span title={v}>{normRefText(v) || "—"}</span>
              </li>
            ))}
          </ul>
        )
      )}
      <CatalogPanel />
      <FasteningSchemesPanel />
      <CargoCatalogPanel />
      <RecommendItemPanel />
      <WagonsForPanel />
      <RecommendPanel req={RECOMMEND_REQ} />
    </div>
  );
}
