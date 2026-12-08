// Каталог по разделам (этап 4): модели вагонов, номенклатура грузов, типовые схемы
// крепления и редакции нормативов. Раньше экран был одной длинной лентой из восьми
// блоков, а паспортные данные моделей дублировались двумя таблицами. Теперь у
// экрана навигация по разделам, паспорт — только в таблице моделей, номенклатура
// грузов — только с сервера.
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CalcRequest, WagonInfo } from "../api/types";
import { api, WAGON_LIST } from "../api/client";
// пресеты грузов — клиентские типовые комплекты формы расчёта; номенклатура
// сервера остаётся источником истины, поэтому список показан как справочный
import { BOX_PRESETS, CONTAINER_PRESETS, type CargoPreset } from "../api/cargo";
import { wagonGroupKey } from "../components/RequestForm";
import { Hint } from "../components/Hint";
import {
  doorDimsText,
  normRefText,
  normsDocLabel,
  PRODUCTION_STATUS_LABEL,
  wagonGroupHint,
  wagonGroupOptionLabel,
  compareWagonsById,
  wagonShortLabel,
  WAGON_GROUP_ORDER,
  WAGON_GROUP_SUMMARY_LABEL,
  WAGON_TYPE_HINT,
  WAGON_TYPE_NAME,
} from "../components/labels";
import { Button, DataTable, EmptyState } from "../components/ui";
import type { Column } from "../components/ui";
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

/** Разделы каталога в порядке экрана. Подписи навигации короче заголовков
 *  разделов — иначе одно и то же слово встречается на экране дважды. */
const CATALOG_SECTIONS = [
  { id: "catalog-models", label: "Модели" },
  { id: "catalog-cargo", label: "Грузы" },
  { id: "catalog-presets", label: "Комплекты" },
  { id: "catalog-schemes", label: "Схемы крепления" },
  { id: "catalog-revisions", label: "Редакции" },
] as const;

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
  production_status?: string;
}

/** Слово о габаритах в колонке размеров: у открытого ПС это пол, но у думпкара
 * пола нет — груз лежит в кузове, и характеристики модели называют его кузовом
 * (приёмочная проверка зоны «думпкар»). */
function openDimsNoun(w: CatalogRow): string {
    if (w.type !== "open") return "";
    return w.open_kind === "dumpcar" ? " (кузов)" : " (пол)";
}

/** Колонка проёма словами по типу модели; неопубликованное значение —
 * причина («высота не опубликована»), а не сырой null или ноль. */
function openingText(w: CatalogRow): string {
    if (w.door) return doorDimsText(w.door.width, w.door.height);
    if (w.type === "tank") {
      // у цистерны кузова нет: объём принадлежит котлу — тем же словом, что и в
      // карточке модели
      return `котёл ${w.tank_volume_m3 ? `${w.tank_volume_m3} м³` : "объём не опубликован"}`;
    }
    if (w.open_kind === "gondola") return `стенки ${w.wall_height_mm ?? w.inner.height ?? "—"}`;
    if (w.open_kind === "dumpcar") return `откидные борта${w.hopper_volume_m3 ? `, ${w.hopper_volume_m3} м³` : ""}`;
    if (w.board_height_mm != null) return `борт ${w.board_height_mm}`;
    if (w.hopper_volume_m3) return `бункеры ${w.hopper_volume_m3} м³`;
    return "—";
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
  // раздел открытый сейчас — только для подсветки навигации; содержимое всех
  // разделов на экране сразу, кнопки ведут к нужному месту лентой прокрутки
  const [activeSection, setActiveSection] = useState<string>(CATALOG_SECTIONS[0].id);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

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
        hopper_volume_m3:
          cat && ("hopper_volume_m3" in cat)
            ? ((cat as { hopper_volume_m3?: number }).hopper_volume_m3 || undefined)
            : undefined,
        tank_volume_m3:
          cat && ("tank_volume_m3" in cat)
            ? ((cat as { tank_volume_m3?: number }).tank_volume_m3 || undefined)
            : undefined,
        payload_t:
          cat && ("payload_t" in cat)
            ? ((cat as { payload_t?: number }).payload_t ?? seed?.payload_t ?? 0)
            : (seed?.payload_t ?? 0),
        tare_t:
          seed && ("tare_t" in seed)
            ? ((seed as { tare_t?: number }).tare_t || undefined)
            : undefined,
        production_status:
          cat && ("production_status" in cat)
            ? ((cat as { production_status?: string }).production_status ?? undefined)
            : (seed as { production_status?: string } | undefined)?.production_status,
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
  // порядок моделей — по номеру, а не по названию или типу: фильтр и поиск
  // сохраняются, но результат всегда отсортирован численно
  const shown = [...list.filter(
    (w) =>
      (typeFilter === "all" || wagonGroupKey(w.wagon_id, serverTypes) === typeFilter) &&
      // модель без опубликованного статуса считаем «нет данных»: иначе вариант
      // фильтра «нет данных» оставался бы пустым при таких моделях
      (statusFilter === "all" ||
        (w.production_status ?? "unknown") === statusFilter) &&
      (!q || w.wagon_id.toLowerCase().includes(q) || (w.name ?? "").toLowerCase().includes(q)),
  )].sort((a, b) => compareWagonsById(a.wagon_id, b.wagon_id));

  function goToSection(id: string) {
    setActiveSection(id);
    sectionRefs.current[id]?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  // сводка по родам парка и статусам выпуска: названия — из общих словарей
  // панели, неизвестный код сервера называем словом, а не печатаем как пришёл
  const summary = useMemo(() => {
    const byKind = new Map<string, number>();
    const byStatus = new Map<string, number>();
    for (const w of list) {
      const k = wagonGroupKey(w.wagon_id, serverTypes);
      byKind.set(k, (byKind.get(k) ?? 0) + 1);
      const st = w.production_status ?? "unknown";
      byStatus.set(st, (byStatus.get(st) ?? 0) + 1);
    }
    const groupName = (k: string) => {
      const label = WAGON_GROUP_SUMMARY_LABEL[k] ?? wagonGroupOptionLabel(k);
      return label.charAt(0).toLowerCase() + label.slice(1);
    };
    const statusName = (k: string) => PRODUCTION_STATUS_LABEL[k] ?? PRODUCTION_STATUS_LABEL.unknown;
    return (
      [...byKind.entries()].map(([k, n]) => `${groupName(k)}: ${n}`).join(", ") +
      " · " +
      [...byStatus.entries()].map(([k, n]) => `${statusName(k)}: ${n}`).join(", ")
    );
  }, [list, serverTypes]);

  // колонки типовых комплектов: те же данные, что в списке «Из справочника»
  // формы расчёта, но описания — на экране, а не в подсказке варианта
  const presetColumns: Column<CargoPreset>[] = [
    { key: "title", header: "Название", cell: (p) => p.title },
    {
      key: "dims",
      header: "габариты, мм",
      cell: (p) => `${p.length}×${p.width}×${p.height}`,
    },
    { key: "kind", header: "форма", cell: (p) => (p.kind === "container" ? "контейнер" : "ящик") },
    { key: "stack", header: "штабель", cell: (p) => (p.stackable ? "да" : "нет") },
    // описание словами: что за груз, чем возить, какие ограничения
    { key: "desc", header: "описание", cell: (p) => p.desc },
  ];

  // колонки таблицы моделей описываем данными: единая таблица оболочки вместо
  // своей разметки; подсказки терминов вынесены в пояснение над таблицей
  const modelColumns: Column<CatalogRow>[] = [
    { key: "model", header: "модель", cell: (w) => <span className="mono">{w.wagon_id}</span> },
    // подпись вагона единая со всеми экранами: номер и груз, без слова «модели»
    { key: "name", header: "вагон", cell: (w) => wagonShortLabel(w.wagon_id, w.name, w.type, w.open_kind) },
    {
      key: "type",
      header: "тип",
      cell: (w) => wagonGroupOptionLabel(wagonGroupKey(w.wagon_id, serverTypes)),
    },
    {
      key: "dims",
      header: "габариты пола/кузова, мм",
      cell: (w) =>
        w.inner.length > 0
          ? [
              w.inner.length,
              w.inner.width,
              w.open_kind === "platform" || w.type === "open" ? undefined : w.inner.height,
            ]
              .filter(Boolean)
              .join("×") + openDimsNoun(w)
          : "—",
    },
    { key: "opening", header: "дверь / борт, мм", cell: openingText },
    {
      key: "payload",
      header: "грузоподъёмность, т",
      cell: (w) => (w.payload_t > 0 ? w.payload_t : "—"),
    },
    { key: "tare", header: "тара, т", cell: (w) => (w.tare_t ? w.tare_t : "—") },
    {
      key: "bogie",
      header: "база тележек, мм",
      cell: (w) => (w as { bogie_wheelbase_mm?: number }).bogie_wheelbase_mm ?? "—",
    },
    {
      key: "calc",
      header: "расчёт",
      cell: (w) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSelectWagon?.(w.wagon_id)}
          aria-label={`Рассчитать модель ${wagonShortLabel(w.wagon_id, w.name, w.type, w.open_kind)}`}
          title={`Построить схему размещения груза для модели ${wagonShortLabel(w.wagon_id, w.name, w.type, w.open_kind)}`}
        >
          Рассчитать
        </Button>
      ),
    },
  ];

  return (
    <div className="catalog">
      {/* навигация по разделам закреплена сверху: экран из восьми несвязанных
          блоков превращается в четыре именованных раздела */}
      <nav className="catalog-nav" aria-label="Разделы каталога">
        {CATALOG_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className="catalog-nav-btn"
            aria-current={activeSection === s.id ? "true" : undefined}
            onClick={() => goToSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <section
        id={CATALOG_SECTIONS[0].id}
        ref={(el) => {
          sectionRefs.current[CATALOG_SECTIONS[0].id] = el;
        }}
        className="catalog-section catalog-section-models"
        aria-labelledby="catalog-models-title"
      >
        <h2 id="catalog-models-title">Вагоны ({shown.length} моделей)</h2>
        {/* заголовок называет число показанных моделей: при фильтре или поиске
            он обещал весь каталог, а в таблице оставалась одна строка (приёмка
            блока ввода). Без фильтров shown равен всему списку — текст прежний. */}
        <p className="muted">{summary}</p>
        {serverWagons.isError && (
          <p className="error">
            Нет связи с сервером — показаны данные из встроенного справочника
            <Button variant="ghost" size="sm" onClick={() => serverWagons.refetch()} aria-label="Повторить запрос вагонов">
              Повторить
            </Button>
          </p>
        )}
        {/* список моделей пришёл, а паспортные поля — нет: прочерки в таблице без
            объяснения выглядели бы как «производитель не опубликовал», хотя данные
            просто не загрузились. Причину называем и даём повтор */}
        {catalogQ.isError && (
          <p className="error" role="alert">
            Каталог характеристик моделей не загрузился — в таблице прочерки там, где
            значения ещё не получены с сервера
            <Button variant="ghost" size="sm" onClick={() => catalogQ.refetch()} aria-label="Повторить запрос каталога">
              Повторить
            </Button>
          </p>
        )}
        <div className="catalog-filters">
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
                  {PRODUCTION_STATUS_LABEL[s] ?? "статус не расшифрован"} (
                  {list.filter((w) => (w.production_status ?? "unknown") === s).length})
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
        </div>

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
        <DataTable columns={modelColumns} rows={shown} rowKey={(w, i) => `${w.wagon_id}-${i}`} />
        {/* пустая таблица без причины читается как поломка — называем, что сработали фильтры */}
        {shown.length === 0 && (
          <EmptyState title="Ни одна модель не подходит под выбранные фильтры и поиск">
            Снимите фильтр типа или статуса либо измените запрос.
          </EmptyState>
        )}
      </section>

      <section
        id={CATALOG_SECTIONS[1].id}
        ref={(el) => {
          sectionRefs.current[CATALOG_SECTIONS[1].id] = el;
        }}
        className="catalog-section"
        aria-labelledby="catalog-cargo-title"
      >
        <h2 id="catalog-cargo-title">Номенклатура грузов</h2>
        <p className="muted">
          Номенклатуру составляет продукт по главам ТУ ЦМ-943: клиент выбирает место из каталога либо приносит свой груз.
          Готовые грузы справочника формы расчёта показаны ниже тем же списком — это быстрый выбор из того же каталога.
        </p>
        <CargoCatalogPanel />
        <WagonsForPanel />
        <RecommendItemPanel />
      </section>

      {/* типовые комплекты — клиентский справочник формы расчёта: те же пресеты,
          что в списке «Из справочника», но с описаниями на экране, а не в
          подсказках вариантов. Номенклатура сервера выше остаётся главной */}
      <section
        id={CATALOG_SECTIONS[2].id}
        ref={(el) => {
          sectionRefs.current[CATALOG_SECTIONS[2].id] = el;
        }}
        className="catalog-section"
        aria-labelledby="catalog-presets-title"
      >
        <h2 id="catalog-presets-title">Типовые комплекты ({BOX_PRESETS.length + CONTAINER_PRESETS.length})</h2>
        <p className="muted">
          Готовые комплекты груза с заполненными габаритами и правилами штабелирования — их же предлагает форма
          расчёта в списке «Из справочника». Массу места уточняет пользователь: у контейнера она зависит от груза
          внутри и берётся из паспорта.
        </p>
        <DataTable columns={presetColumns} rows={[...BOX_PRESETS, ...CONTAINER_PRESETS]} rowKey={(p) => p.type_id} />
        <p className="hint">
          Габариты контейнеров — ISO 668 / ГОСТ Р 52202-2004; размещение и крепление контейнеров на платформе — глава 9 ТУ ЦМ-943.
          Номенклатура сервера в разделе «Грузы» остаётся источником истины: эти комплекты — быстрый выбор из неё.
        </p>
      </section>

      <section
        id={CATALOG_SECTIONS[3].id}
        ref={(el) => {
          sectionRefs.current[CATALOG_SECTIONS[3].id] = el;
        }}
        className="catalog-section"
        aria-labelledby="catalog-schemes-title"
      >
        <h2 id="catalog-schemes-title">Типовые схемы (глава 11 ТУ ЦМ-943)</h2>
        {schemes.isError ? (
          <p className="error">
            Схемы недоступны
            <Button variant="ghost" size="sm" onClick={() => schemes.refetch()} aria-label="Повторить запрос схем">
              Повторить
            </Button>
          </p>
        ) : schemes.data && schemes.data.length > 0 ? (
          // название схемы на первом месте, код — второстепенная пометка
          <ul>
            {schemes.data.map((s) => (
              <li key={s.scheme_id}>
                {/* название схемы словами; её код — в подсказке, как коды типов груза;
                    источник сервер отдаёт с сокращениями ссылки — расшифровываем;
                    пустой источник называем прочерком, а не пустым местом */}
                <b title={`код схемы в системе: ${s.scheme_id}`}>{s.name}</b>{" "}
                <span className="muted" title={s.source}>({normRefText(s.source) || "—"})</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Типовых схем пока нет">
            Каталог схем крепления заполняется продуктом вместе с нормативной базой. Если схемы должны быть —
            возможно, ответ сервера пришёл пустым.
          </EmptyState>
        )}
      </section>

      <section
        id={CATALOG_SECTIONS[4].id}
        ref={(el) => {
          sectionRefs.current[CATALOG_SECTIONS[4].id] = el;
        }}
        className="catalog-section"
        aria-labelledby="catalog-revisions-title"
      >
        <h2 id="catalog-revisions-title">Редакции нормативов</h2>
        {revisions.isError ? (
          <p className="error">
            Редакции нормативов недоступны
            <Button variant="ghost" size="sm" onClick={() => revisions.refetch()} aria-label="Повторить запрос редакций">
              Повторить
            </Button>
          </p>
        ) : revisions.data && Object.keys(revisions.data.documents).length > 0 ? (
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
        ) : (
          <EmptyState title="Редакции нормативов пока неизвестны">
            Состав редакций приходит с сервера вместе с нормативной базой.
          </EmptyState>
        )}
      </section>

      {/* справочные панели каталога: сводка по группам, схемы крепления по родам
          груза, подбор вагона и места — их состояния проверяются в своих тестах */}
      <CatalogPanel />
      <FasteningSchemesPanel />
      <RecommendPanel req={RECOMMEND_REQ} />
    </div>
  );
}
