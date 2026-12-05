// Форма запроса расчёта: вагоны сгруппированы по типам ПС (сид-справочник как fallback при офлайне —
// аудит, пункт 6), у каждого поля видимые заголовок и пояснение для новичков, грузы с валидацией,
// липкая панель действий с прогрессом и отменой.
import { memo, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { WAGON_LIST } from "../api/client";
import { WAGON_GROUP_ORDER, wagonGroupOptionLabel, wagonModelLabel } from "./labels";
import { SET_TEMPLATES, itemsFromTemplate, type CargoSetTemplate } from "../api/cargoSets";
import {
  ALL_PRESETS,
  BOX_PRESETS,
  CONTAINER_PRESETS,
  COIL_SCRAP_PRESETS,
  OPEN_PS_PRESETS,
  TECH_PRESETS,
  itemFromPreset,
  type CargoPreset,
} from "../api/cargo";
import type { CalcRequest, CargoItem, CatalogWagon, WagonInfo } from "../api/types";
import { buildFleet, itemName, uniqueCopyName, validateAgainstFleet, validateRequest, validateWarnings, type FieldError } from "../validation";
import { CargoItemCard } from "./CargoItemCard";
import { Hint } from "./Hint";
import { wagonTypeHint } from "./labels";

interface Props {
  req: CalcRequest;
  wagon: WagonInfo;
  serverWagons: string[] | null; // null — API недоступен, берём сид клиента
  /** каталог сервера (/v1/catalog): паспорта всех моделей парка для проверки
   *  «вместится ли вообще» до отправки на сервер */
  catalog?: CatalogWagon[] | null;
  /** типы ПС моделей с сервера (/v1/catalog): без них модели вне сида
   *  клиента сливаются в одну группу «Другие» вместо цистерн/хопперов */
    serverTypes?: Record<string, { type?: string; open_kind?: string }> | null;
  /** роды груза, которые принимает модель (каталог сервера) — для матрицы «груз→вагон» */
  allowedCategories?: string[];
  running: boolean;
  elapsedS: number;
  onChange: Dispatch<SetStateAction<CalcRequest>>;
  onSubmit: () => void;
  onCancel: () => void;
  multiMode: boolean;
  onMultiMode: (v: boolean) => void;
  onSubmitMulti: () => void;
}

/** Род груза новой карточки по умолчанию: тарно-штучный груз — основной для
 * крытых вагонов и полувагонов; модель его может не принимать. */
const DEFAULT_CATEGORY = "tarno-shtuchny";

const EMPTY_ITEM: CargoItem = {
  type_id: "",
  length: 600,
  width: 400,
  height: 400,
  mass: 20,
  quantity: 10,
  stackable: true,
  max_load_on_top: 200,
  kind: "box",
  category: DEFAULT_CATEGORY,
  allowed_orientations: ["xyz", "yxz"],
  iced: false,
  fresh_bark: false,
  diameter_mm: null,
  ct_height_mm: null,
  unit_protrusion_mm: null,
  support_longitudinal_mm: null,
  support_transverse_mm: null,
};

/** Новая карточка комплекта. Категория по умолчанию подходит не каждому вагону:
 * у цистерны, хоппера и думкара тарно-штучный груз матрица «груз → вагон»
 * отвергает — пользователь получал блокирующую ошибку, не введя ни поля.
 * Берём первую категорию, которую модель принимает. */
export function emptyItemFor(allowedCategories?: string[]): CargoItem {
  if (allowedCategories && allowedCategories.length > 0
    && !allowedCategories.includes(DEFAULT_CATEGORY)) {
    const cat = allowedCategories[0];
    // v137: наливные/насыпные категории приходят из живого каталога без
    // габаритов — у такого груза нет отдельных мест. Но контракт сервера
    // требует габариты и массу больше нуля у КАЖДОГО места, а форма места по
    // этому же контракту — box (сервер сам отдаёт kind liquid/bulk как box):
    // нули и kind="liquid" уводили заявку в 422 вместо расчёта по объёму кузова.
    // v369: у насыпного груза форма теперь bulk — контракт её допускает, и
    // только с ней работает норма объёма кузова (norms/bulk.py); заготовка
    // сразу создаёт ту форму, под которую груз и едет
    const volumetric = cat === "liquid" || cat === "bulk" || cat === "dumpcar";
    return {
      ...EMPTY_ITEM,
      category: cat,
      ...(volumetric ? { kind: cat === "bulk" ? "bulk" : "box", stackable: false, max_load_on_top: 0 } : {}),
    };
  }
  return { ...EMPTY_ITEM };
}

/** Ключ группы типов ПС для модели: серверный каталог главнее сида клиента,
 *  у открытого ПС различаем платформу и полувагон. */
export function wagonGroupKey(
  id: string,
  serverTypes?: Record<string, { type?: string; open_kind?: string }> | null,
): string {
  const fromServer = serverTypes?.[id];
  if (fromServer?.open_kind === "gondola") return "gondola";
  if (fromServer?.open_kind === "dumpcar") return "dumpcar";
  return fromServer?.type ?? WAGON_LIST.find((w) => w.wagon_id === id)?.type ?? "other";
}

// Группы типов вагонов: сначала известные, затем прочие по алфавиту.
export function wagonGroups(
  ids: string[],
  serverTypes?: Record<string, { type?: string; open_kind?: string }> | null,
): [string, string[]][] {
  const byType = new Map<string, string[]>();
  for (const id of ids) {
    const t = wagonGroupKey(id, serverTypes);
    const arr = byType.get(t) ?? [];
    arr.push(id);
    byType.set(t, arr);
  }
  const known = WAGON_GROUP_ORDER.filter((t) => byType.has(t));
  const rest = [...byType.keys()].filter((t) => !WAGON_GROUP_ORDER.includes(t)).sort();
  // неизвестный тип сервера — общим названием из словаря, без сырого кода в подписи
  return [...known, ...rest].map((t) => [wagonGroupOptionLabel(t), byType.get(t)!]);
}

function wagonOptionLabel(id: string): string {
  const info = WAGON_LIST.find((w) => w.wagon_id === id);
  // модель вне справочника — «модель NNN» теми же словами, что в таблицах каталога,
  // а не голый код в списке
  return info?.name ? `${id} — ${info.name}` : wagonModelLabel(id);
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

// типы контейнера для поля «в каком контейнере везём»: названия словами,
// без кодовых пометок вроде «(1CC)»; идентификаторы — для контракта сервера
const CONTAINERS = [
  { id: "", title: "— не в контейнере —" },
  { id: "cont-20ft-iso", title: "20-футовый контейнер" },
  { id: "cont-40ft-iso", title: "40-футовый контейнер" },
  { id: "cont-40ft-hc-iso", title: "40-футовый контейнер повышенной высоты" },
  { id: "cont-45ft-hc-iso", title: "45-футовый контейнер повышенной высоты" },
];

/** Значения сцепа по умолчанию: блок показывается только для длинномера, и запрос
 *  получает их сразу — иначе подсказка о сцепе молчит до первого изменения поля. */
const COUPLING_DEFAULTS = { wagons:  2, support: "two", cover_platforms:  2 } as const;

export const RequestForm = memo(function RequestForm({
  req,
  wagon,
  serverWagons,
  serverTypes,
  allowedCategories,
  catalog,
  running,
  elapsedS,
  onChange,
  onSubmit,
  onCancel,
  multiMode,
  onMultiMode,
  onSubmitMulti,
}: Props) {
  const wagonIds = serverWagons ?? WAGON_LIST.map((w) => w.wagon_id);
  // последний добавленный из справочника груз — под ним показываем пояснение
  const [lastPreset, setLastPreset] = useState<CargoPreset | null>(null);
  // выбранный шаблон комплекта: под списками объясняем, что заполнено
  const [lastTemplate, setLastTemplate] = useState<CargoSetTemplate | null>(null);
  // пояснение типа выбранного вагона: чем он отличается и для каких грузов
  const wagonHint = wagonTypeHint(wagon.type, wagon.open_kind);
  const groups = useMemo(() => wagonGroups(wagonIds, serverTypes), [wagonIds, serverTypes]);
  // у цистерны/хоппера/думкара груз не делится на места — категорию выбирает пользователь
  const categoryEditable = wagon.type === "tank" || wagon.type === "hopper" || wagon.open_kind === "dumpcar";
  const errors: FieldError[] = useMemo(() => validateRequest(req, wagon, allowedCategories), [req, wagon, allowedCategories]);
  // парк для предрасчётной проверки: каталог сервера и клиентский сид
  const fleet = useMemo(() => buildFleet(catalog), [catalog]);
  // заведомо невозможный комплект называем до отправки на сервер
  const fleetErrors = useMemo(() => validateAgainstFleet(req, fleet), [req, fleet]);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const wasRunning = useRef(running);
  useEffect(() => {
    // старт расчёта: фокус уходит на «Отменить», иначе он теряется вместе с кнопкой
    if (running && !wasRunning.current) cancelRef.current?.focus();
    // конец расчёта: фокус возвращается на основное действие, а не в начало страницы
    if (!running && wasRunning.current) submitRef.current?.focus();
    wasRunning.current = running;
  }, [running]);
  const warnings = useMemo(() => validateWarnings(req, wagon), [req, wagon]);
  const formError = errors.find((e) => e.item === undefined)?.message ?? null;
  // ошибки в карточках груза дублируем на уровне формы: заблокированная кнопка
  // должна объясняться, а не молчать
  const itemErrors = errors.filter((e) => e.item !== undefined);
  // длинномер появился, а сцеп в запросе ещё не задан: блок показывает значение по
  // умолчанию (2 вагона), но запрос без coupling уходил к серверу без пояснения —
  // подставляем те же значения, чтобы подсказка сцепа заговорила сразу
  useEffect(() => {
    if (!req.coupling && req.items.some((it) => it.kind === "long")) {
      onChange((prev) => ({
        ...prev,
        coupling: { ...COUPLING_DEFAULTS },
      }));
    }
    // обратная сторона: длинномер удалили, а сцеп остался в запросе — расчёт
    // ушёл бы на сцеп из двух вагонов, хотя груз уже в пределах одного.
    // Сбрасываем coupling, когда длинномеров в форме больше нет
    if (req.coupling && !req.items.some((it) => it.kind === "long")) {
      onChange((prev) => {
        const next = { ...prev };
        delete next.coupling;
        return next;
      });
    }
  }, [req.coupling, req.items, onChange]);

  // сцеп не спасает длинномер: сервер отвергает место крупнее ОДНОГО вагона
  // даже при coupling.wagons > 1 — объясняем это вместо молчаливой блокировки
  const couplingHint = useMemo(() => {
    const wagons = req.coupling?.wagons ?? 0;
    if (wagons < 2) return null;
    const oneWagon = Math.max(wagon.inner.length, wagon.inner.width);
    const span = wagons * oneWagon;
    const bigIdx = req.items.findIndex((it) => Math.max(it.length, it.width) > oneWagon);
    if (bigIdx < 0 || Math.max(req.items[bigIdx].length, req.items[bigIdx].width) > span) return null;
    const big = req.items[bigIdx];
    return (
      `Сцеп из ${wagons} вагонов не поможет: место «${itemName(big.type_id, bigIdx)}» ` +
      `длиной ${Math.max(big.length, big.width)} мм крупнее одного вагона (${oneWagon} мм), ` +
      "а сервер отвергает такие места на входе даже для сцепа — разделите груз " +
      "на части в пределах одного вагона"
    );
  }, [req.items, req.coupling?.wagons, wagon]);

  // вес комплекта против грузоподъёмности выбранного вагона: остаток или перегруз словами
  const totalKg = req.items.reduce(
    (s, it) => s + (Number.isFinite(it.mass) ? it.mass : 0) * (Number.isFinite(it.quantity) ? it.quantity : 0),
    0,
  );
  const payloadKg = wagon.payload_t * 1000;
  const payloadOver = totalKg > payloadKg;
  const payloadHint = totalKg <= 0
    ? null
    : payloadOver
      ? `Перегруз ${((totalKg - payloadKg) / 1000).toFixed(1)} т — уменьшите массу или число мест, иначе сервер откажет в расчёте`
      : `Вес комплекта ${(totalKg / 1000).toFixed(1)} т из ${wagon.payload_t} т грузоподъёмности — осталось ${((payloadKg - totalKg) / 1000).toFixed(1)} т`;

  // функциональное обновление: несколько onChange в одном обработчике не перетирают друг друга
  const updateItem = <K extends keyof CargoItem>(i: number, key: K, value: CargoItem[K]) => {
    onChange((prev) => ({ ...prev, items: prev.items.map((it, j) => (j === i ? { ...it, [key]: value } : it)) }));
  };

  return (
    <aside className="sidebar">
      <h2>Запрос расчёта</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (errors.length === 0) onSubmit();
        }}
      >
        <label className="field">
          <span className="field-label">
            Вагон{" "}
            <Hint text="Список сгруппирован по типам вагонов (крытые, платформы и др.): у моделей из справочника указано полное название, у остальных — номер модели. Характеристики выбранного вагона показаны ниже — они ограничивают, сколько груза в него войдёт." />
          </span>
          {/* пустое значение не принимаем: пока список моделей догружается с сервера,
              браузер сбрасывает контролируемый select в пустую строку, и панель уходила
              в «Модель вагона «» недоступна» вообще без формы — выбор не подменяем */}
          <select
            value={req.wagon_id}
            onChange={(e) => {
              const id = e.target.value;
              if (id) onChange({ ...req, wagon_id: id });
            }}
          >
            {groups.map(([groupName, ids]) => (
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
        {/* чем отличается выбранный тип вагона и для каких грузов он — помощь при выборе */}
        {wagonHint && <p className="hint">{wagonHint}</p>}
        <div className="wagon-info">
          <div className="wagon-info-title">{wagon.name ?? `Вагон модели ${wagon.wagon_id}`}</div>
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
                  его первым, иначе каждый думпкар выглядел без опубликованного
                  объёма (приёмка зоны «думпкар», второй круг) */}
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
                  за концевую балку; не опубликована — строки нет, замена не выдумывается */}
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

        {/* год постройки включает проверку срока службы: без него сервер не выдумывает
            возраст и предупреждений о сроке не бывает вовсе */}
        <label className="field">
          <span className="field-label">
            Год постройки вагона{" "}
            <Hint text="Если знаете год постройки вагона — укажите: панель предупредит, когда назначенный срок службы модели истёк или осталось меньше пяти лет (РД 32 ЦВ-202, продление срока — СТО РЖД 1.09.004-2007). Без года возраст не выдумывается и предупреждений не будет." />
          </span>
          <input
            aria-label="Год постройки вагона"
            type="number"
            min={1900}
            max={2100}
            value={req.wagon_build_year ?? ""}
            onChange={(e) => {
              // значение события читаем сразу: внутри отложенного апдейтера
              // контролируемое поле к моменту применения уже сброшено в значение
              // пропса, и правка уходила в запрос как undefined
              const raw = e.target.value;
              onChange((prev) => ({ ...prev, wagon_build_year: raw === "" ? undefined : Number(raw) }));
            }}
          />
        </label>

        <label className="field">
          <span className="field-label">
            Цель расчёта{" "}
            <Hint text="«Максимум вместимого» — разместить как можно больше груза из списка ниже. «Вместить весь груз» — попытаться разместить весь груз; если не влезает, вернётся частичный план со списком невошедших мест." />
          </span>
          <select value={req.goal} onChange={(e) => onChange({ ...req, goal: e.target.value as CalcRequest["goal"] })}>
            <option value="max_fit">Максимум вместимого груза</option>
            <option value="fit_all">Вместить весь груз (если не влезет — частичный план)</option>
          </select>
        </label>

        <label className="field">
          <span className="field-label">
            Время на расчёт, с{" "}
            <Hint text="Сколько секунд программа может подбирать схему погрузки (от 1 до 600). Больше времени — обычно плотнее план, но дольше ждать результат." />
          </span>
          <input
            type="number"
            min={1}
            max={600}
            value={req.time_limit_s}
            onChange={(e) => onChange({ ...req, time_limit_s: e.target.value === "" ? 0 : Number(e.target.value) })}
          />
        </label>

        <label className="field">
          <span className="field-label">
            Повторяемость{" "}
            <Hint text="Одинаковое число даёт одинаковую схему погрузки — удобно, чтобы повторить или сравнить расчёт. Оставьте поле пустым, если каждый раз нужен новый вариант." />
          </span>
          <input
            type="number"
            min={0}
            max={2147483647}
            value={req.seed ?? ""}
            onChange={(e) => {
              const raw = e.target.value;
              onChange((prev) => ({ ...prev, seed: raw === "" ? undefined : Number(raw) }));
            }}
          />
        </label>

        {req.items.some((it) => it.kind === "long") && (
          <div className="coupling-block">
            <h2>
              Сцеп (длинномер){" "}
              <Hint text="Длинномерный груз выходит за концевую балку более чем на 400 мм — по главе 10 ТУ ЦМ-943 его возят на сцепе. Укажите число грузонесущих вагонов, опору и турникет." />
            </h2>
            <div className="num-grid">
              <label className="subfield">
                <span className="sub-label">Вагонов в сцепе</span>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={req.coupling?.wagons ?? 2}
                  onChange={(e) => {
                    const wagons = Number(e.target.value) || 1;
                    onChange((prev) => ({
                      ...prev,
                      coupling: {
                          // значения по умолчанию первыми, затем заданный сцеп
                          ...COUPLING_DEFAULTS,
                          ...prev.coupling,
                          wagons,
                        },
                    }));
                  }}
                />
              </label>
              <label className="subfield">
                <span className="sub-label">Опора</span>
                <select
                  value={req.coupling?.support ?? "two"}
                  onChange={(e) => {
                    const support = e.target.value as "one" | "two";
                    onChange((prev) => ({
                      ...prev,
                      coupling: { ...COUPLING_DEFAULTS, ...prev.coupling, support },
                    }));
                  }}
                >
                  <option value="two">на два вагона</option>
                  <option value="one">на один вагон</option>
                </select>
              </label>
              <label className="subfield">
                <span className="sub-label">Турникет</span>
                <select
                  value={req.coupling?.turntable ?? "fixed"}
                  onChange={(e) => {
                    const turntable = e.target.value as "fixed" | "movable";
                    onChange((prev) => ({
                      ...prev,
                      coupling: { ...COUPLING_DEFAULTS, ...prev.coupling, turntable },
                    }));
                  }}
                >
                  <option value="fixed">неподвижный</option>
                  <option value="movable">подвижный</option>
                </select>
              </label>
              <label className="subfield">
                <span className="sub-label">
                  Зазор между вагонами, мм{" "}
                  <Hint text="Зазор между грузонесущими вагонами сцепа: пола под грузом над зазором нет, поэтому место над ним не ставится (ТУ ЦМ-943, глава 10). Ноль — вагоны сцепа стык в стык." />
                </span>
                <input
                  type="number"
                  min={0}
                  value={req.coupling?.inter_wagon_gap_mm ?? 0}
                  onChange={(e) => {
                    const gap = Number(e.target.value) || 0;
                    onChange((prev) => ({
                      ...prev,
                      coupling: { ...COUPLING_DEFAULTS, ...prev.coupling, inter_wagon_gap_mm: gap },
                    }));
                  }}
                />
              </label>
              <label className="subfield">
                <span className="sub-label">Платформ прикрытия</span>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={req.coupling?.cover_platforms ?? 2}
                  onChange={(e) => {
                    const cover = Number(e.target.value) || 0;
                    onChange((prev) => ({
                      ...prev,
                      coupling: { ...COUPLING_DEFAULTS, ...prev.coupling, cover_platforms: cover },
                    }));
                  }}
                />
              </label>
            </div>
          </div>
        )}

        <h2>
          Грузы{" "}
          <Hint text="Каждая карточка — один тип груза и сколько таких мест надо погрузить. Все размеры — в миллиметрах, масса — в килограммах, оба больше нуля. Если место не влезает в кузов или масса выше грузоподъёмности — сервер откажет в расчёте и назовёт причину; о заведомо невозможном комплекте форма предупредит до отправки." />
        </h2>
        {/* готовые грузы: габариты и правила заполнены по справочнику, массу уточняет пользователь */}
        <label className="field">
          <span className="field-label">Готовые грузы из справочника</span>
          <select
            value=""
            onChange={(e) => {
              const preset = ALL_PRESETS.find((p) => p.type_id === e.target.value);
              if (preset) {
                onChange({ ...req, items: [...req.items, itemFromPreset(preset)] });
                // пояснение к добавленному грузу сразу под списком: что это, чем возить, ограничения
                setLastPreset(preset);
              }
            }}
          >
            <option value="— добавить из справочника —">— добавить из справочника —</option>
            <optgroup label="Ящики">
              {BOX_PRESETS.map((p) => (
                <option key={p.type_id} value={p.type_id} title={p.desc}>
                  {p.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="Контейнеры (на платформу)">
              {CONTAINER_PRESETS.map((p) => (
                <option key={p.type_id} value={p.type_id} title={p.desc}>
                  {p.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="Открытый подвижной состав: лес и металл">
              {OPEN_PS_PRESETS.map((p) => (
                <option key={p.type_id} value={p.type_id} title={p.desc}>
                  {p.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="Открытый подвижной состав: рулоны и лом">
              {COIL_SCRAP_PRESETS.map((p) => (
                <option key={p.type_id} value={p.type_id} title={p.desc}>
                  {p.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="Техника и специальные грузы">
              {TECH_PRESETS.map((p) => (
                <option key={p.type_id} value={p.type_id} title={p.desc}>
                  {p.title}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <p className="hint">
          Габариты контейнеров — по ISO 668 / ГОСТ Р 52202-2004. Массу брутто контейнера уточните по паспорту: она
          входит в допустимую нагрузку вагона (правила для контейнеров — глава 9 ТУ ЦМ-943).
        </p>
        {lastPreset && (
          <p className="hint" role="status">
            Добавлено «{lastPreset.title}»: {lastPreset.desc}
          </p>
        )}

        {/* типовые комплекты: набор мест и вагон одним выбором */}
        <label className="field">
          <span className="field-label">
            Типовые комплекты{" "}
            <Hint text="Готовый набор мест для типовой перевозки: выбор заполнит форму нужными местами и откроет подходящий вагон. Массу и количество проверьте по своей партии." />
          </span>
          <select
            value=""
            onChange={(e) => {
              const template = SET_TEMPLATES.find((t) => t.id === e.target.value);
              if (!template) return;
              // комплект заменяет прежний список: шаблон — это весь груз формы
              onChange({ ...req, wagon_id: template.wagon_id, items: itemsFromTemplate(template) });
              setLastTemplate(template);
            }}
          >
            <option value="">— выбрать комплект —</option>
            {SET_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id} title={t.desc}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        {lastTemplate && (
          <p className="hint" role="status">
            Заполнено «{lastTemplate.title}»: {lastTemplate.desc}
          </p>
        )}
        {categoryEditable && (
          <p className="hint">
            Груз этого вагона наливной или насыпной — отдельных мест нет. Выберите категорию груза в карточке и укажите
            массу: сервер считает допустимую нагрузку по объёму кузова (глава 6 ТУ ЦМ-943).
          </p>
        )}
        {req.items.map((it, i) => (
          <CargoItemCard
            key={i}
            item={it}
            index={i}
            errors={errors}
            categoryEditable={categoryEditable}
            allowedCategories={allowedCategories}
            onChange={(k, v) => updateItem(i, k, v)}
            onPatch={(patch) => onChange((prev) => ({
              ...prev,
              items: prev.items.map((it, j) => (j === i ? { ...it, ...patch } : it)),
            }))}
            onRemove={() => onChange({ ...req, items: req.items.filter((_, j) => j !== i) })}
            // копия тех же размеров и массы с именем на одно отличающимся: дубль
            // имён валидация зовёт ошибкой и блокирует расчёт
            onCopy={() =>
              onChange((prev) => ({
                ...prev,
                items: [
                  ...prev.items,
                  { ...it, type_id: uniqueCopyName(it.type_id, prev.items.map((x) => x.type_id)) },
                ],
              }))
            }
          />
        ))}
        <div className="form-actions">
          <button
            type="button"
            className="btn ghost"
            title="добавить в комплект ещё один тип груза — размеры и массу заполните в новой карточке"
            onClick={() => onChange({ ...req, items: [...req.items, emptyItemFor(allowedCategories)] })}
          >
            + груз
          </button>
        </div>
        {/* остаток грузоподъёмности: сколько веса ещё влезает в выбранный вагон */}
        {payloadHint && (
          <p className={payloadOver ? "warn" : "hint"} role="status">
            {payloadOver ? "⚠ " : ""}{payloadHint}
          </p>
        )}
        {formError && (
          <p id="form-error" className="error" role="alert">
            {formError}
          </p>
        )}
        {couplingHint && (
          <p className="warn" role="status">
            ⚠ {couplingHint}
          </p>
        )}
        {/* предотвращение ошибок: груз, который не вместится ни в один вагон парка */}
        {fleetErrors.map((w) => (
          <p key={w} className="error" role="alert">
            ⚠ {w}
          </p>
        ))}
        {itemErrors.length > 0 && (
          <p className="error" role="alert">
            Исправьте ошибки в карточках груза ({itemErrors.length}): {itemErrors.map((e) => e.message).join("; ")}
          </p>
        )}
        {!formError &&
          itemErrors.length === 0 &&
          warnings.map((w, idx) => (
            <p key={w} id={`warn-${idx}`} className="warn" role="status">
              ⚠ {w}
            </p>
          ))}
        <label className="field" htmlFor="multi-mode">
          <input id="multi-mode" type="checkbox" checked={multiMode} onChange={(e) => onMultiMode(e.target.checked)} />
          <span className="field-label">
            Минимум вагонов{" "}
            <Hint text="Если комплект не вмещается в один вагон, программа сама подберёт минимальное число вагонов и распределит груз (правила для сцепа — глава 10 ТУ ЦМ-943)." />
          </span>
        </label>

        <label className="field">
          <span id="container-label" className="field-label">
            Контейнер{" "}
            <Hint text="Если груз везёте в контейнере — выберите его тип: размеры стандартные (ISO 668 / ГОСТ Р 52202-2004), правила погрузки — глава 12 ТУ ЦМ-943. Иначе оставьте «не в контейнере»." />
          </span>
          <select
            id="container-select"
            value={req.container_id ?? ""}
            onChange={(e) => {
              const containerId = e.target.value || undefined;
              onChange((prev) => ({ ...prev, container_id: containerId }));
            }}
            aria-describedby={formError ? "form-error" : undefined}
          >
            {CONTAINERS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <div className="form-actions sticky">
          {running ? (
            <>
              <button type="button" className="btn primary" disabled>
                Считаем… {elapsedS} с
              </button>
              <button ref={cancelRef} type="button" className="btn danger" onClick={onCancel}>
                Отменить
              </button>
              {/* долгий расчёт не должен выглядеть зависшим: состояние и выход видны */}
              <p className="hint" role="status">
                Идёт расчёт. Если он затянулся — нажмите «Отменить»: прерванный расчёт не оставляет
                полуготового плана на экране.
              </p>
            </>
          ) : multiMode ? (
            <button ref={submitRef} type="button" className="btn primary" disabled={errors.length > 0} onClick={onSubmitMulti}>
              Рассчитать (мин. вагонов)
            </button>
          ) : (
            <button
              ref={submitRef}
              type="submit"
              className="btn primary"
              disabled={errors.length > 0}
              title={errors.length > 0 ? "Исправьте ошибки в форме" : "Ctrl+Enter"}
            >
              Рассчитать
            </button>
          )}
        </div>
      </form>
    </aside>
  );
});
