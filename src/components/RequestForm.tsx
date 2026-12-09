// Форма запроса расчёта по шагам: 1 — вагон (WagonPicker с поиском), 2 — груз
// (итог строкой, позиции компактными строками), условия перевозки и «Дополнительно»
// свёрнутым блоком; липкая панель действий с прогрессом и отменой.
import { memo, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { WAGON_LIST } from "../api/client";
import { WAGON_GROUP_ORDER, compareWagonsById, wagonGroupOptionLabel, wagonShortLabel } from "./labels";
import { itemsFromTemplate } from "../api/cargoSets";
import { itemFromPreset } from "../api/cargo";
import type { CalcRequest, CargoItem, CatalogWagon, WagonInfo } from "../api/types";
import { buildFleet, itemName, uniqueCopyName, validateAgainstFleet, validateRequest, validateWarnings, type FieldError } from "../validation";
import { CargoItemCard } from "./CargoItemCard";
import { Hint } from "./Hint";
import { WagonPicker } from "./WagonPicker";
import { AddCargoMenu } from "./AddCargoMenu";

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
 * у цистерны, хоппера и думпкара тарно-штучный груз матрица «груз → вагон»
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
  // модели внутри группы — по номеру: раньше порядок был как пришёл из каталога
  // неизвестный тип сервера — общим названием из словаря, без сырого кода в подписи
  return [...known, ...rest].map((t) => [
    wagonGroupOptionLabel(t),
    (byType.get(t) ?? []).sort(compareWagonsById),
  ]);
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
  // шаги формы: 1 — вагон, 2 — груз, 3 — параметры (свёрнут по умолчанию);
  // завершённый шаг сворачивается в строку-итог с кнопкой «изменить»
  const [step1Open, setStep1Open] = useState(true);
  const [step2Open, setStep2Open] = useState(true);
  const [step3Open, setStep3Open] = useState(false);
  // меню «+ Груз»: единая точка добавления (пустая позиция / справочник / комплект)
  const [addOpen, setAddOpen] = useState(false);
  const groups = useMemo(() => wagonGroups(wagonIds, serverTypes), [wagonIds, serverTypes]);
  // у цистерны/хоппера/думпкара груз не делится на места — категорию выбирает пользователь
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

  // вес комплекта против грузоподъёмности выбранного вагона: остаток или перегруз
  const totalKg = req.items.reduce(
    (s, it) => s + (Number.isFinite(it.mass) ? it.mass : 0) * (Number.isFinite(it.quantity) ? it.quantity : 0),
    0,
  );
  const totalPlaces = req.items.reduce(
    (s, it) => s + (Number.isFinite(it.quantity) ? it.quantity : 0),
    0,
  );
  const payloadKg = wagon.payload_t * 1000;
  const payloadOver = totalKg > payloadKg;
  // доля грузоподъёмности для тонкой полосы загрузки (0..100)
  const payloadPct = payloadKg > 0 ? Math.min(100, (totalKg / payloadKg) * 100) : 0;
  // пояснение к перегрузу живёт в тултипе статуса, а не абзацем на панели
  const overloadHint = payloadOver
    ? `Перегруз ${((totalKg - payloadKg) / 1000).toFixed(1)} т — уменьшите массу или число мест, иначе сервер откажет в расчёте`
    : null;
  // русская плюрализация: 1 тип / 2 типа / 5 типов
  const plural = (n: number, one: string, few: string, many: string) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  };
  const cargoSummary = `${req.items.length} ${plural(req.items.length, "тип", "типа", "типов")} · ${totalPlaces} ${plural(totalPlaces, "место", "места", "мест")} · ${(totalKg / 1000).toFixed(1)} т`;
  const wagonSummary = `${wagonShortLabel(wagon.wagon_id, wagon.name, wagon.type, wagon.open_kind)} · ${wagon.payload_t} т`;
  // функциональное обновление: несколько onChange в одном обработчике не перетирают друг друга
  const updateItem = <K extends keyof CargoItem>(i: number, key: K, value: CargoItem[K]) => {
    onChange((prev) => ({ ...prev, items: prev.items.map((it, j) => (j === i ? { ...it, [key]: value } : it)) }));
  };

  return (
    <aside className="sidebar">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (errors.length === 0) onSubmit();
        }}
      >
        {/* шаг 1: модель вагона — поиск по номеру и названию плюс карточка характеристик */}
        <section className="form-step" data-step="wagon">
          <button
            type="button"
            className="step-head"
            aria-expanded={step1Open}
            aria-controls="step-wagon-body"
            onClick={() => setStep1Open((v) => !v)}
          >
            <span className="step-num" aria-hidden="true">1</span>
            <span className="step-head-text">
              <span className="step-title">Вагон</span>
              {!step1Open && <span className="step-summary">{wagonSummary}</span>}
            </span>
            <span className="step-toggle" aria-hidden="true">{step1Open ? "▾" : "▸"}</span>
          </button>
          <div id="step-wagon-body" className={step1Open ? "step-body" : "step-body collapsed"}>
            <WagonPicker
              value={req.wagon_id}
              wagon={wagon}
              groups={groups}
              onChange={(id) => onChange({ ...req, wagon_id: id })}
            />
          </div>
        </section>

        {/* шаг 2: груз — статус строкой, единая кнопка «+ Груз», позиции комплекта */}
        <section className="form-step" data-step="cargo">
          {/* пояснение к шагу — вне кнопки: кнопка в кнопке недопустима,
              а клик по «?» не должен сворачивать шаг */}
          <div className="step-head-row">
          <button
            type="button"
            className="step-head"
            aria-expanded={step2Open}
            aria-controls="step-cargo-body"
            onClick={() => setStep2Open((v) => !v)}
          >
            <span className="step-num" aria-hidden="true">2</span>
            <span className="step-head-text">
              <span className="step-title">Груз</span>
              {!step2Open && <span className="step-summary">{cargoSummary}</span>}
            </span>
            <span className="step-toggle" aria-hidden="true">{step2Open ? "▾" : "▸"}</span>
          </button>
          <span className="step-head-hint">
            <Hint text="Форма груза выбирает правила погрузки и крепления (главы ТУ ЦМ-943): ящик — общие правила, контейнер — глава 9, лесоматериалы — глава 2, металлопродукция — глава 3. Укажите форму так, как груз едет в вагоне: от неё зависит расчёт размещения и подбор средств крепления." label="про форму груза" />
          </span>
          </div>
          <div id="step-cargo-body" className={step2Open ? "step-body" : "step-body collapsed"}>
          {/* статус комплекта одной строкой + тонкая полоса загрузки вагона */}
          <div className={`load-status${payloadOver ? " over" : ""}`} role="status">
            <span className="load-status-text">
              {(totalKg / 1000).toFixed(1)} / {wagon.payload_t} т · {req.items.length}{" "}
              {plural(req.items.length, "тип", "типа", "типов")} · {totalPlaces}{" "}
              {plural(totalPlaces, "место", "места", "мест")}
            </span>
            {overloadHint && (
              <span className="warn-chip">
                <span aria-hidden="true">⚠</span> перегруз
                <Hint text={overloadHint} label="перегруз" />
              </span>
            )}
            <div className="load-bar" aria-hidden="true">
              <div className="load-bar-fill" style={{ width: `${payloadPct}%` }} />
            </div>
          </div>
          {/* единая точка добавления: пустая позиция / справочник / типовой комплект */}
          <AddCargoMenu
            open={addOpen}
            onOpenChange={setAddOpen}
            onAddEmpty={() => onChange({ ...req, items: [...req.items, emptyItemFor(allowedCategories)] })}
            onAddPreset={(preset) => onChange({ ...req, items: [...req.items, itemFromPreset(preset)] })}
            onAddTemplate={(template) =>
              onChange({ ...req, wagon_id: template.wagon_id, items: itemsFromTemplate(template) })
            }
          />
          {req.items.length === 0 && (
            <div className="empty-cargo">
              {/* иконка-коробка: пустое состояние читается без текста */}
              <svg className="empty-cargo-icon" width="40" height="40" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
                <path d="M3.3 8.3L12 13l8.7-4.7M12 13v9" />
              </svg>
              <p className="empty-cargo-text">Добавьте первый груз — или выберите типовой комплект</p>
              <button type="button" className="btn primary" onClick={() => setAddOpen(true)}>
                + Груз
              </button>
            </div>
          )}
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
          </div>
        </section>

        {/* шаг 3: параметры — условия перевозки и редкие настройки, свёрнуты по умолчанию */}
        <section className="form-step" data-step="params">
          <button
            type="button"
            className="step-head"
            aria-expanded={step3Open}
            aria-controls="step-params-body"
            onClick={() => setStep3Open((v) => !v)}
          >
            <span className="step-num" aria-hidden="true">3</span>
            <span className="step-head-text">
              <span className="step-title">Параметры</span>
              {!step3Open && <span className="step-summary">условия и расчёт</span>}
            </span>
            <span className="step-toggle" aria-hidden="true">{step3Open ? "▾" : "▸"}</span>
          </button>
          <div id="step-params-body" className={step3Open ? "step-body" : "step-body collapsed"}>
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
          </div>
        </section>

        {formError && (
          <p id="form-error" className="error" role="alert">
            {formError}
          </p>
        )}
        {couplingHint && (
          <span className="warn-chip" role="status">
            <span aria-hidden="true">⚠</span> сцеп не поможет
            <Hint text={couplingHint} label="почему сцеп не поможет" />
          </span>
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
            <span key={w} id={`warn-${idx}`} className="warn-chip" role="status">
              <span aria-hidden="true">⚠</span>
              <span className="warn-chip-text">{w}</span>
              <Hint text={w} label="подробнее о предупреждении" />
            </span>
          ))}
        <div className="form-footer">
          {running ? (
            <>
              {/* тонкая полоса прогресса: расчёт идёт, панель не выглядит зависшей */}
              <div className="run-progress" aria-hidden="true">
                <div className="run-progress-bar" />
              </div>
              <div className="form-footer-row">
                <span className="run-elapsed" role="status">Считаем… {elapsedS} с</span>
                <button ref={cancelRef} type="button" className="btn ghost" onClick={onCancel}>
                  Отменить
                </button>
              </div>
            </>
          ) : (
            <button
              ref={submitRef}
              type={multiMode ? "button" : "submit"}
              className="btn primary btn-xl"
              disabled={errors.length > 0}
              onClick={multiMode ? onSubmitMulti : undefined}
              title={errors.length > 0 ? "Исправьте ошибки в форме" : "Ctrl+Enter"}
            >
              {multiMode ? "Рассчитать (мин. вагонов)" : "Рассчитать"}
            </button>
          )}
        </div>
      </form>
    </aside>
  );
});
