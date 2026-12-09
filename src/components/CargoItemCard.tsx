// Карточка груза в форме: краткие подписи полей + всплывающие пояснения (Hint),
// типобезопасное обновление полей (аудит, пункт 12 — убран `as never`),
// inline-ошибки валидации под полями, max_load_on_top: null показываем пустым полем.
import type { CargoItem } from "../api/types";
import { useMemo, useState } from "react";
import { itemName, type FieldError } from "../validation";
import { CORE_ORIENTATIONS, ORIENTATION_LABEL } from "./reasons";
import { CARGO_CATEGORIES } from "../api/cargo";
import { Hint } from "./Hint";

// короткие подписи формы груза для чипа в свёрнутой строке
const KIND_LABEL: Record<string, string> = {
  box: "ящик",
  container: "контейнер",
  timber: "лес",
  metal: "металл",
  coil: "рулоны",
  scrap: "лом",
  wheeled: "техника",
  tracked: "гусеничная",
  cylinder: "цилиндр",
  rc: "ЖБИ",
  long: "длинномер",
  sleeper: "шпалы",
  bulk: "насыпь",
};

interface Props {
  item: CargoItem;
  index: number;
  errors: FieldError[];
  onChange: <K extends keyof CargoItem>(key: K, value: CargoItem[K]) => void;
  /** одним вызовом применить несколько полей карточки (форма груза меняет
   *  сразу kind, category, габариты — функциональные setState не перетрут) */
  onPatch?: (patch: Partial<CargoItem>) => void;
  onRemove: () => void;
  /** копия карточки в конец комплекта: те же размеры, масса и количество;
   *  имя отличается — два места с одним названием валидация зовёт дублем */
  onCopy?: () => void;
  /** показать выбор категории вручную: у цистерны/хоппера/думпкара форма груза
   *  не определяет категорию — наливные и насыпные грузы мест не имеют */
  categoryEditable?: boolean;
  /** категории, которые вагон принимает по каталогу сервера: варианты списка
   *  сужаем до них — иначе пользователь выбирает род груза, который матрица
   *  «груз → вагон» потом отвергнет */
  allowedCategories?: string[];
}

export function CargoItemCard({
  item,
  index,
  errors,
  onChange,
  onPatch,
  onRemove,
  onCopy,
  categoryEditable,
  allowedCategories,
}: Props) {
  // имя груза для экранного читателя: пресетный идентификатор («box-600x400x400»)
  // ему ничего не говорит — как и в сообщениях валидации, зовём место номером
  const cargoName = itemName(item.type_id, index);
  // свёрнутая строка списка раскрыта по умолчанию: inline-ошибки валидации должны
  // быть видны сразу, иначе заблокированная кнопка не объясняется
  const [open, setOpen] = useState(true);
  const fieldErr = (field: string) => errors.find((e) => e.item === index && e.field === field)?.message;
  const errId = (field: string) => `err-${index}-${field}`;
  // пояснение к выбранной категории: что она значит и когда применяется
  const currentCategoryHint = CARGO_CATEGORIES.find((c) => c.id === item.category)?.hint;
  // наливные/насыпные грузы (liquid, bulk, dumpcar): мест нет, предел считает
  // сервер по объёму котла/бункеров. Габариты и масса обязательны по контракту
  // сервера (>0 у каждого места) — поля не скрываем, форма места — box
  const volumetric = item.category === "liquid" || item.category === "bulk" || item.category === "dumpcar";
  // повороты, которые знает ядро сервера (валидатор allowed_orientations):
  // остальное панель не предлагает — заявка с ними уходит в 422
  const coreOrientations = CORE_ORIENTATIONS;
  // варианты категории: только принимаемые этой моделью. Каталог не загружен или
  // модель без списка — показываем все, иначе выбор стал бы угадайкой.
  const categoryOptions = useMemo(() => {
    if (!allowedCategories || allowedCategories.length ===  0) return CARGO_CATEGORIES;
    const allowed = new Set(allowedCategories);
    return CARGO_CATEGORIES.filter((c) => allowed.has(c.id));
  }, [allowedCategories]);
  // вес этого типа в комплекте: масса одной штуки × количество, словами с единицами
  const typeMass = Number.isFinite(item.mass) && Number.isFinite(item.quantity)
    ? item.mass * item.quantity
    : null;
  const typeMassText = typeMass && typeMass > 0
    ? `${item.quantity} шт × ${item.mass} кг = ${typeMass >= 1000 ? `${(typeMass / 1000).toFixed(1)} т` : `${typeMass} кг`}`
    : null;
  // подпись формы груза для чипа в свёрнутой строке
  const kindLabel = (item.kind && KIND_LABEL[item.kind]) || item.kind || "";
  const categoryLabel = CARGO_CATEGORIES.find((c) => c.id === item.category)?.title ?? item.category;
  return (
    <div className="item-card">
      {/* компактная строка: название, габариты, количество и масса; чипы формы и категории */}
      <div className="item-head">
        <button
          type="button"
          className="item-summary"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          title={open
            ? `свернуть позицию «${cargoName}» — список позиций станет компактнее`
            : `раскрыть позицию «${cargoName}» для правки`}
        >
          <span className="item-summary-name">{cargoName}</span>
          <span className="item-summary-dims">
            {item.length}×{item.width}×{item.height} · {item.mass} кг × {item.quantity}
          </span>
          <span className="item-chips">
            <span className="item-chip">{kindLabel}</span>
            {categoryLabel && categoryLabel !== kindLabel && <span className="item-chip">{categoryLabel}</span>}
          </span>
          <span className="item-chevron" aria-hidden="true">{open ? "▾" : "▸"}</span>
        </button>
        {onCopy && (
          <button
            type="button"
            className="icon-btn"
            onClick={onCopy}
            title="копировать этот тип груза — в комплекте появится карточка с теми же размерами и массой и именем на одно отличающимся"
            aria-label={`копировать груз «${cargoName}»`}
          >
            ⧉
          </button>
        )}
        <button
          type="button"
          className="icon-btn danger"
          onClick={onRemove}
          title={`убрать «${cargoName}» из запроса — другие типы груза не затрагиваются`}
          aria-label={`удалить груз «${cargoName}»`}
        >
          ✕
        </button>
      </div>
      {fieldErr("type_id") && (
        <p id={errId("type_id")} className="field-error">
          {fieldErr("type_id")}
        </p>
      )}

      {/* правка позиции: свёрнутая строка выше остаётся видимой */}
      <div className={open ? "item-body" : "item-body collapsed"}>
      <label className="subfield grow item-name-field" htmlFor={`cargo-${index}-type_id`}>
        <span className="sub-label">
          Название{" "}
          <Hint text="Любое ваше обозначение типа груза — например название из накладной или своё короткое имя." />
          {volumetric && (
            <Hint text="У наливных и насыпных грузов отдельных мест нет: опишите груз одним местом — его объём сервер сверит с объёмом котла цистерны или бункеров хоппера, массу и размеры уточните по своей партии." label="про наливной и насыпной груз" />
          )}
        </span>
        <input
          id={`cargo-${index}-type_id`}
          value={item.type_id}
          placeholder="например, ящик с инструментом"
          className={fieldErr("type_id") ? "invalid" : ""}
          aria-describedby={fieldErr("type_id") ? errId("type_id") : undefined}
          onChange={(e) => onChange("type_id", e.target.value)}
        />
      </label>
      <div className="num-grid">
        <>

        <label className="subfield" htmlFor={`cargo-${index}-length`}>
          <span className="sub-label">
            Длина, мм{" "}
            <Hint text="Размер одного места вдоль вагона, в миллиметрах, больше нуля. Если место не влезает в кузов выбранного вагона ни при каком повороте — сервер откажет в расчёте и назовёт причину." />
          </span>
          <input
            id={`cargo-${index}-length`}
            title="длина одного грузового места, мм"
            placeholder="L"
            type="number"
            min={1}
            value={item.length}
            className={fieldErr("length") ? "invalid" : ""}
            aria-describedby={fieldErr("length") ? errId("length") : undefined}
            onChange={(e) => onChange("length", e.target.value === "" ? 0 : Number(e.target.value))}
          />
        </label>
        <label className="subfield" htmlFor={`cargo-${index}-width`}>
          <span className="sub-label">
            Ширина, мм{" "}
            <Hint text="Ширина одного места поперёк вагона, в миллиметрах, больше нуля. Вместе с длиной и высотой определяет, влезет ли место в кузов: превышение — отказ сервера с причиной." />
          </span>
          <input
            id={`cargo-${index}-width`}
            title="ширина одного грузового места, мм"
            placeholder="W"
            type="number"
            min={1}
            value={item.width}
            className={fieldErr("width") ? "invalid" : ""}
            aria-describedby={fieldErr("width") ? errId("width") : undefined}
            onChange={(e) => onChange("width", e.target.value === "" ? 0 : Number(e.target.value))}
          />
        </label>
        <label className="subfield" htmlFor={`cargo-${index}-height`}>
          <span className="sub-label">
            Высота, мм{" "}
            <Hint text="Высота одного места по высоте кузова, в миллиметрах, больше нуля. У платформы стенок нет — место сверху ограничивает лишь габарит погрузки." />
          </span>
          <input
            id={`cargo-${index}-height`}
            title="высота одного грузового места, мм"
            placeholder="H"
            type="number"
            min={1}
            value={item.height}
            className={fieldErr("height") ? "invalid" : ""}
            aria-describedby={fieldErr("height") ? errId("height") : undefined}
            onChange={(e) => onChange("height", e.target.value === "" ? 0 : Number(e.target.value))}
          />
        </label>
        <label className="subfield" htmlFor={`cargo-${index}-mass`}>
          <span className="sub-label">
            Масса, кг{" "}
            <Hint text="Масса одной штуки вместе с упаковкой, в килограммах, больше нуля. Сумма масс всех мест не должна превышать грузоподъёмность вагона — иначе сервер откажет в расчёте." />
          </span>
          <input
            id={`cargo-${index}-mass`}
            title="масса одной штуки, кг"
            placeholder="кг"
            type="number"
            min={1}
            value={item.mass}
            className={fieldErr("mass") ? "invalid" : ""}
            aria-describedby={fieldErr("mass") ? errId("mass") : undefined}
            onChange={(e) => onChange("mass", e.target.value === "" ? 0 : Number(e.target.value))}
          />
        </label>
        </>
        <label className="subfield" htmlFor={`cargo-${index}-quantity`}>
          <span className="sub-label">
            Кол-во, шт{" "}
            <Hint text="Сколько таких мест надо погрузить: целое число больше нуля. Масса всех мест этого типа считается как масса штуки × количество." />
          </span>
          <input
            id={`cargo-${index}-quantity`}
            title="количество штук"
            placeholder="шт"
            type="number"
            min={1}
            value={item.quantity}
            className={fieldErr("quantity") ? "invalid" : ""}
            aria-describedby={fieldErr("quantity") ? errId("quantity") : undefined}
            onChange={(e) => onChange("quantity", e.target.value === "" ? 0 : Number(e.target.value))}
          />
        </label>
      </div>

      {fieldErr("length") && (
        <p id={errId("length")} className="field-error">
          {fieldErr("length")}
        </p>
      )}
      {fieldErr("width") && (
        <p id={errId("width")} className="field-error">
          {fieldErr("width")}
        </p>
      )}
      {fieldErr("height") && (
        <p id={errId("height")} className="field-error">
          {fieldErr("height")}
        </p>
      )}
      {fieldErr("mass") && (
        <p id={errId("mass")} className="field-error">
          {fieldErr("mass")}
        </p>
      )}
      {fieldErr("quantity") && (
        <p id={errId("quantity")} className="field-error">
          {fieldErr("quantity")}
        </p>
      )}
      {fieldErr("kind") && (
        <p id={errId("kind")} className="field-error">
          {fieldErr("kind")}
        </p>
      )}
      {fieldErr("category") && (
        <p id={errId("category")} className="field-error">
          {fieldErr("category")}
        </p>
      )}
      {fieldErr("allowed_orientations") && (
        <p id={errId("allowed_orientations")} className="field-error">
          {fieldErr("allowed_orientations")}
        </p>
      )}
      {item.kind === "metal" && fieldErr("metal_form") && (
        <p id={errId("metal_form")} className="field-error">
          {fieldErr("metal_form")}
        </p>
      )}
      {/* вес типа в комплекте: сколько этот груз даёт в общую массу */}
      {typeMassText && <p className="hint">Итого по типу: {typeMassText}</p>}

      <div className="meta">
        <label
          htmlFor={`cargo-${index}-stackable`}
          title="если отметить — на этот груз можно ставить другие места сверху"
        >
          <input
            id={`cargo-${index}-stackable`}
            type="checkbox"
            checked={item.stackable}
            onChange={(e) => onChange("stackable", e.target.checked)}
          />
          можно ставить сверху
        </label>
        {categoryEditable && (
          <>
            <label
              htmlFor={`cargo-${index}-category`}
              title="категория определяет, какие правила погрузки применить; у наливных и насыпных грузов расчёт идёт по объёму кузова, отдельных мест нет"
            >
              категория груза{" "}
              <Hint text={currentCategoryHint ?? "Груз этого вагона наливной или насыпной — отдельных мест нет. Выберите категорию груза и укажите массу: сервер считает допустимую нагрузку по объёму кузова (глава 6 ТУ ЦМ-943)."} label="что означает категория" />
              <select
                id={`cargo-${index}-category`}
                value={item.category}
                aria-describedby={fieldErr("category") ? errId("category") : undefined}
                onChange={(e) => {
                  const cat = e.target.value;
                  // смена категории у объёмного груза меняет и форму, и габариты
                  // одним патчем — иначе функциональные setState перетрут друг друга
                  if (cat === "liquid" || cat === "bulk" || cat === "dumpcar") {
                    // форма места по контракту сервера — box; габариты и массу
                    // не обнуляем: сервер требует их больше нуля у каждого места
                    onPatch?.({ category: cat, kind: "box", stackable: false, max_load_on_top: 0 });
                  } else {
                    onChange("category", cat);
                  }
                }}
              >
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id} title={c.hint}>
                    {c.title}
                  </option>
                ))}
                {/* выбранная категория вне списка модели (каталог сменился):
                    не прячем её — иначе в поле оказался бы пустой выбор */}
                {item.category && !categoryOptions.some((c) => c.id === item.category) && (
                  <option value={item.category}>{currentCategoryHint ?? item.category}</option>
                )}
              </select>
            </label>

          </>
        )}
        {!volumetric && (
        <label
          htmlFor={`cargo-${index}-kind`}
          title="форма груза определяет набор правил погрузки: ящик — общие правила, контейнер — глава 9 ТУ ЦМ-943, лесоматериалы — глава 2, металл — глава 3"
        >
          форма груза
          <select
            id={`cargo-${index}-kind`}
            value={item.kind}
            aria-describedby={fieldErr("kind") ? errId("kind") : undefined}
            onChange={(e) => {
              const kind = e.target.value as CargoItem["kind"];
              // несколько полей одним событием: один вызов onChange с полным патчем,
              // иначе функциональные обновления в updateItem перетирают друг друга
              const patch: Partial<CargoItem> = {
                kind,
                // форма задаёт категорию контракта: box→тарно-штучные, остальные —
                // одноимённая категория (container, timber, metal, …)
                category: kind === "box" ? "tarno-shtuchny" : kind,
              };
              if (kind !== "box") {
                patch.stackable = false;
                patch.max_load_on_top = 0;
              }
              onPatch?.(patch);
            }}
          >
            <option value="box">ящик (тарно-штучный)</option>
            <option value="container">контейнер</option>
            <option value="timber">лесоматериалы</option>
            <option value="metal">металлопродукция</option>
            <option value="coil">рулоны стали</option>
            <option value="scrap">лом чёрных металлов</option>
            <option value="wheeled">техника на колёсном ходу</option>
            <option value="tracked">техника на гусеничном ходу</option>
            <option value="cylinder">груз цилиндрической формы</option>
            <option value="rc">железобетонные изделия</option>
            <option value="long">длинномер (везём на сцепе вагонов)</option>
            <option value="sleeper">шпалы</option>
            {/* v369: насыпь — форма контракта (норма объёма кузова по плотности) */}
            <option value="bulk">насыпной груз (хоппер, думпкар)</option>
            {/* налив остаётся категорией (liquid) — формы у него нет; насыпь снова форма контракта (v369) */}
          </select>
        </label>
        )}
        {/* v369: плотность насыпного груза — по ней норма считает массу от объёма
            кузова (norms/bulk.py); без плотности норма не применяется вовсе */}
        {item.kind === "bulk" && (
          <label htmlFor={`cargo-${index}-density_kg_m3`}
            title="плотность насыпного груза, кг/м³ — по ней сервер считает массу от объёма кузова (глава 3)">
            плотность, кг/м³
            <input id={`cargo-${index}-density_kg_m3`} type="number" min={0} step={1} value={item.density_kg_m3 ?? ""}
              onChange={(e) => onChange("density_kg_m3", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
        )}
        {item.kind === "metal" && (
          <label
            htmlFor={`cargo-${index}-metal_form`}
            title="форма металлопродукции выбирает правила укладки и крепления"
          >
            форма металла
            <select
              id={`cargo-${index}-metal_form`}
              value={item.metal_form ?? ""}
              aria-describedby={fieldErr("metal_form") ? errId("metal_form") : undefined}
              onChange={(e) => {
                const val = e.target.value;
                onChange("metal_form", val === "" ? undefined : (val as "bundle" | "sheet"));
              }}
            >
              <option value="">— выбрать —</option>
              <option value="bundle">связка или штабель</option>
              <option value="sheet">пачка листов</option>
            </select>
          </label>
        )}
        {/* v183: kind-поля аудита v99/v104 — вводятся в карточке, иначе сервер их не увидит */}
        {item.kind === "metal" && (
          <>
            <label htmlFor={`cargo-${index}-profile_mm`} title="толщина профиля листа — влияет на число точек увязки">
              профиль, мм
              <input id={`cargo-${index}-profile_mm`} type="number" min={0} step={0.1} value={item.profile_mm ?? ""}
                onChange={(e) => onChange("profile_mm", e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
            <label htmlFor={`cargo-${index}-thickness_mm`}
              title="толщина листа или плиты, мм — от неё зависит необходимость подкладок под пачку (глава  3, пункт  4.1.3)">
              толщина листа, мм
              <input id={`cargo-${index}-thickness_mm`} type="number" min={0} step={0.1} value={item.thickness_mm ?? ""}
                onChange={(e) => onChange("thickness_mm", e.target.value === "" ? null : Number(e.target.value))} />
            </label>
            <label htmlFor={`cargo-${index}-oiled`} title="промасленные листы увязываются по другой таблице">
              <input id={`cargo-${index}-oiled`} type="checkbox" checked={!!item.oiled}
                onChange={(e) => onChange("oiled", e.target.checked)} /> промасленные листы
            </label>
          </>
        )}
        {item.kind === "wheeled" && (
          <>
            <label htmlFor={`cargo-${index}-wheel_type`} title="тип колёс задаёт предел массы на единицу техники">
              тип колёс
              <select id={`cargo-${index}-wheel_type`} value={item.wheel_type ?? "rubber"}
                onChange={(e) => onChange("wheel_type", e.target.value)}>
                <option value="rubber">резиновые</option>
                <option value="steel">стальные</option>
              </select>
            </label>
            <label htmlFor={`cargo-${index}-has_brakes`} title="наличие тормозов меняет таблицу предела массы">
              <input id={`cargo-${index}-has_brakes`} type="checkbox" checked={!!item.has_brakes}
                onChange={(e) => onChange("has_brakes", e.target.checked)} /> есть тормоза
            </label>
            <label htmlFor={`cargo-${index}-wheel_diameter_mm`}>диаметр колеса, мм
              <input id={`cargo-${index}-wheel_diameter_mm`} type="number" min={0} value={item.wheel_diameter_mm ?? ""}
                onChange={(e) => onChange("wheel_diameter_mm", e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
            <label htmlFor={`cargo-${index}-rim_width_mm`}
              title="ширина обода колеса, мм — от неё зависит число продольных подкладок (глава  7, пункт  1.4)">
              ширина обода, мм
              <input id={`cargo-${index}-rim_width_mm`} type="number" min={0} value={item.rim_width_mm ?? ""}
                onChange={(e) => onChange("rim_width_mm", e.target.value === "" ? null : Number(e.target.value))} />
            </label>
            <label htmlFor={`cargo-${index}-wheel_load_t`}>нагрузка на колесо, т
              <input id={`cargo-${index}-wheel_load_t`} type="number" min={0} step={0.01} value={item.wheel_load_t ?? ""}
                onChange={(e) => onChange("wheel_load_t", e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
            {item.wheel_type === "steel" && (
              <label htmlFor={`cargo-${index}-has_ridges`}>
                <input id={`cargo-${index}-has_ridges`} type="checkbox" checked={item.has_ridges ?? true}
                  onChange={(e) => onChange("has_ridges", e.target.checked)} /> гребни на ободе
              </label>
            )}
            {/* v305: единица над сцеплением — контракт сервера и норма §1.2 гл. 7.
                Без пометки норма молча берёт слабый предел зазора между единицами */}
            <label htmlFor={`cargo-${index}-over_coupling`}
              title="единица стоит над сцеплением вагона: предел зазора между единицами техники усиленный (глава  7, пункт  1.2)">
              <input id={`cargo-${index}-over_coupling`} type="checkbox" checked={!!item.over_coupling}
                onChange={(e) => onChange("over_coupling", e.target.checked)} /> единица над сцеплением
            </label>
          </>
        )}
        {item.kind === "tracked" && (
          <>
            <label htmlFor={`cargo-${index}-machine_type`} title="тип машины задаёт пределы массы/габаритов">
              тип машины
              <select id={`cargo-${index}-machine_type`} value={item.machine_type ?? ""}
                onChange={(e) => onChange("machine_type", e.target.value || undefined)}>
                <option value="">— выбрать —</option>
                <option value="bulldozer">бульдозер</option>
                <option value="excavator">экскаватор</option>
                <option value="crane">кран</option>
              </select>
            </label>
            <label htmlFor={`cargo-${index}-track_width_mm`}>ширина гусеницы, мм
              <input id={`cargo-${index}-track_width_mm`} type="number" min={0} value={item.track_width_mm ?? ""}
                onChange={(e) => onChange("track_width_mm", e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
          </>
        )}
        <label
          htmlFor={`cargo-${index}-allowed_orientations`}
          title="В каком положении программа может ставить это место в вагон: первая буква кода показывает сторону груза, которая идёт по ходу поезда"
        >
          разрешить повороты
          <select
            id={`cargo-${index}-allowed_orientations`}
            multiple
            value={item.allowed_orientations}
            aria-describedby={fieldErr("allowed_orientations") ? errId("allowed_orientations") : undefined}
            onChange={(e) => {
              const selected = Array.from(e.target.selectedOptions, (o) => o.value);
              onChange("allowed_orientations", selected);
            }}
          >
            {/* подписи — из того же словаря, что и подписи поворотов в результатах:
                форма и план называют поворот одинаково (приёмка блока ввода).
                Варианты — только повороты ядра: сервер отвечает 422 на остальные */}
            {coreOrientations.map((code) => (
              <option key={code} value={code}>{ORIENTATION_LABEL[code]}</option>
            ))}
          </select>
        </label>
        <label
          htmlFor={`cargo-${index}-max_load_on_top`}
          title="сколько килограммов выдержит это грузовое место сверху; пустое поле — без ограничения"
        >
          Нагрузка сверху, кг
          <input
            id={`cargo-${index}-max_load_on_top`}
            type="number"
            min={0}
            value={item.max_load_on_top ?? ""}
            aria-describedby={fieldErr("max_load_on_top") ? errId("max_load_on_top") : undefined}
            onChange={(e) => onChange("max_load_on_top", e.target.value === "" ? null : Number(e.target.value))}
          />
        </label>
        <Hint text="«Можно ставить сверху» — на это место можно поставить другое. «Нагрузка сверху» — сколько килограммов выдержит место под грузом; пустое поле — без ограничения." />
        {/* v89: атрибуты груза, которые читает сервер (нормы); без них соответствующее правило не сработает */}
        <details className="cargo-attrs">
          <summary>Дополнительно: центр тяжести, выступы, опоры, сцеп</summary>
          <label htmlFor={`cargo-${index}-diameter_mm`} title="наружный диаметр рулона/цилиндра, мм">
            Диаметр, мм
            <input id={`cargo-${index}-diameter_mm`} type="number" min={0}
                   value={item.diameter_mm ?? ""}
                   onChange={(e) => onChange("diameter_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-ct_height_mm`} title="высота центра тяжести груза над опорной плоскостью, мм">
            Высота центра тяжести, мм
            <input id={`cargo-${index}-ct_height_mm`} type="number" min={0}
                   value={item.ct_height_mm ?? ""}
                   onChange={(e) => onChange("ct_height_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-unit_protrusion_mm`} title="выход единицы из связки, мм (гл. 3 §2.1)">
            Выступ из связки, мм
            <input id={`cargo-${index}-unit_protrusion_mm`} type="number" min={0}
                   value={item.unit_protrusion_mm ?? ""}
                   onChange={(e) => onChange("unit_protrusion_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-support_longitudinal_mm`} title="опорная длина техники, мм (гл. 7/8)">
            Опора по длине, мм
            <input id={`cargo-${index}-support_longitudinal_mm`} type="number" min={0}
                   value={item.support_longitudinal_mm ?? ""}
                   onChange={(e) => onChange("support_longitudinal_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-support_transverse_mm`} title="опорная ширина техники, мм (гл. 7/8)">
            Опора по ширине, мм
            <input id={`cargo-${index}-support_transverse_mm`} type="number" min={0}
                   value={item.support_transverse_mm ?? ""}
                   onChange={(e) => onChange("support_transverse_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-iced`}>
            <input id={`cargo-${index}-iced`} type="checkbox" checked={item.iced ?? false}
                   onChange={(e) => onChange("iced", e.target.checked)} />
            обледеневший лес (§2.1.5)
          </label>
          <label htmlFor={`cargo-${index}-fresh_bark`}>
            <input id={`cargo-${index}-fresh_bark`} type="checkbox" checked={item.fresh_bark ?? false}
                   onChange={(e) => onChange("fresh_bark", e.target.checked)} />
            свежеокоренный лес (§2.1.5)
          </label>
          {/* v117: шапка леса (гл. 2) — основание, вершина и высота пачки */}
          <label htmlFor={`cargo-${index}-cap_base_width_mm`} title="ширина основания пачки брёвен/пиломатериалов, мм (гл. 2)">
            Ширина основания, мм
            <input id={`cargo-${index}-cap_base_width_mm`} type="number" min={0}
                   value={item.cap_base_width_mm ?? ""}
                   onChange={(e) => onChange("cap_base_width_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-cap_top_width_mm`} title="ширина вершины пачки брёвен/пиломатериалов, мм (гл. 2)">
            Ширина вершины, мм
            <input id={`cargo-${index}-cap_top_width_mm`} type="number" min={0}
                   value={item.cap_top_width_mm ?? ""}
                   onChange={(e) => onChange("cap_top_width_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
          <label htmlFor={`cargo-${index}-cap_height_mm`} title="высота пачки брёвен/пиломатериалов, мм (гл. 2)">
            Высота пачки, мм
            <input id={`cargo-${index}-cap_height_mm`} type="number" min={0}
                   value={item.cap_height_mm ?? ""}
                   onChange={(e) => onChange("cap_height_mm", e.target.value === "" ? null : Number(e.target.value))} />
          </label>
        </details>
      </div>
      </div>
    </div>
  );
}
