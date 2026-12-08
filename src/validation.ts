// Предрасчётная валидация запроса (аудит, пункт 12): Number("") === 0 раньше позволял
// нулевые размеры, пустой и дублирующийся type_id ломали цвета/легенду.
import { WAGON_LIST } from "./api/client";
import type { CalcRequest, CatalogWagon, WagonInfo } from "./api/types";
import { cargoCategoryLabel, wagonModelLabel } from "./components/labels";

export interface FieldError { item?: number; field?: string; message: string }

/** Модель парка для предрасчётной проверки «вместится ли вообще». */
export interface FleetWagon {
  wagon_id: string;
  payload_t: number;
  inner: { length: number; width: number; height?: number };
}

/** Парк для проверки до сервера: каталог сервера и клиентский сид (офлайн-фолбэк).
 *  Модель без опубликованных грузоподъёмности и габаритов не судим — молчим о ней. */
export function buildFleet(serverCatalog?: CatalogWagon[] | null): FleetWagon[] {
  const out = new Map<string, FleetWagon>();
  for (const w of WAGON_LIST) {
    out.set(w.wagon_id, { wagon_id: w.wagon_id, payload_t: w.payload_t, inner: { ...w.inner } });
  }
  for (const w of serverCatalog ?? []) {
    if (!w.payload_t || !w.inner_mm?.length || !w.inner_mm?.width) continue;
    out.set(w.wagon_id, {
      wagon_id: w.wagon_id,
      payload_t: w.payload_t,
      inner: { length: w.inner_mm.length, width: w.inner_mm.width, height: w.inner_mm.height },
    });
  }
  return [...out.values()];
}

/** Все повороты места: длина, ширина и высота по трём сторонам кузова. */
function orientations(l: number, w: number, h: number): [number, number, number][] {
  return [
    [l, w, h],
    [w, l, h],
    [l, h, w],
    [h, l, w],
    [w, h, l],
    [h, w, l],
  ];
}

/** Пресетный идентификатор позиции («box-600x400x400»): серверу он нужен для
 *  справочника, но в сообщениях на экране — жаргон. Такое имя позиции в
 *  сообщении заменяем номером карточки; своё название и «без названия» —
 *  как есть. */
const PRESET_ID_RE = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)+$/;

/** Имя позиции для сообщений пользователю: своё название, «место N» для
 *  пресетного идентификатора или «без названия» для пустого поля. */
export function itemName(typeId: string | undefined, index: number): string {
  const t = (typeId ?? "").trim();
  if (!t) return "без названия";
  if (PRESET_ID_RE.test(t)) return `место ${index + 1}`;
  return t;
}

/** Имя для копии места: кнопка «копировать» обещает те же размеры и массу, но
 *  имя обязано отличаться — два места с одним названием валидация зовёт дублем
 *  и блокирует расчёт («один тип = один цвет»), а копию делают, чтобы править
 *  её, а не объединять с исходником. Занятые имена не повторяем. */
export function uniqueCopyName(name: string, taken: string[]): string {
  const base = name.trim() || "груз";
  const occupied = new Set(taken.map((t) => t.trim()));
  let candidate = `${base} (копия)`;
  let n = 2;
  while (occupied.has(candidate)) candidate = `${base} (копия ${n++})`;
  return candidate;
}

/** Повороты места, которые знает ядро (валидатор allowed_orientations сервера):
 *  остальное сервер отвечает 422 — панель такое не предлагает и не отправляет. */
const CORE_ORIENTATIONS = ["xyz", "yxz"];

/** Пределы сцепа из контракта сервера (CouplingParams, models.py). */
const COUPLING_LIMITS = {
  wagons: { min: 1, max: 4 },
  cover_platforms: { min: 0, max: 4 },
} as const;

/** Предупреждения до отправки на сервер: заведомо невозможный комплект — груз
 *  тяжелее самой грузоподъёмной модели парка или место крупнее любого кузова.
 *  Причина — числами и моделью, чтобы исправить до расчёта. */
export function validateAgainstFleet(req: CalcRequest, fleet: FleetWagon[]): string[] {
  if (fleet.length === 0) return [];
  const out: string[] = [];
  const totalMassKg = req.items.reduce(
    (s, it) => s + (Number.isFinite(it.mass) ? it.mass : 0) * (Number.isFinite(it.quantity) ? it.quantity : 0),
    0,
  );
  const heaviest = fleet.reduce((a, b) => (b.payload_t > a.payload_t ? b : a));
  if (totalMassKg > heaviest.payload_t * 1000) {
    out.push(
      `Суммарная масса ${(totalMassKg / 1000).toFixed(1)} т тяжелее самой грузоподъёмной модели парка ` +
        `(${heaviest.payload_t} т — ${heaviest.wagon_id}) — сервер откажет в расчёте: ` +
        "разделите груз между вагонами или уменьшите массу",
    );
  }
  // самый большой кузов парка по площади пола — его и называем в причине
  const biggest = fleet.reduce((a, b) =>
    b.inner.length * b.inner.width > a.inner.length * a.inner.width ? b : a,
  );
  const bigDims =
    `${biggest.inner.length}×${biggest.inner.width}` +
    (biggest.inner.height ? `×${biggest.inner.height}` : "") + " мм";
  req.items.forEach((it, i) => {
    // недозаполненную карточку не судим: о ней говорят поля валидации
    if (![it.length, it.width, it.height].every((v) => Number.isFinite(v) && v > 0)) return;
    // объёмный груз (налив/насыпь/думпкар) сервер не размещает местами, а сверяет
    // ОБЪЁМ комплекта с объёмом котла/бункеров — геометрическая проверка кузова к
    // нему неприменима и обещала отказ там, где сервер считает по объёму
    const volumetric = it.category === "liquid" || it.category === "bulk" || it.category === "dumpcar";
    if (volumetric) return;
    const fits = orientations(it.length, it.width, it.height).some(([l, w, h]) =>
      fleet.some(
        (f) => l <= f.inner.length && w <= f.inner.width && h <= (f.inner.height ?? Number.POSITIVE_INFINITY),
      ),
    );
    if (!fits) {
      out.push(
        `Место «${itemName(it.type_id, i)}» ${it.length}×${it.width}×${it.height} мм крупнее самого большого ` +
          `кузова парка (${bigDims} — ${biggest.wagon_id}) ни при каком повороте — сервер откажет в расчёте: ` +
          "уменьшите габариты места или разделите его на части",
      );
    }
  });
  return out;
}

/** Предупреждение без блокировки: сервер отдаст NEEDS_DATA вместо плана (контракт /v1/calc). */
export function validateWarnings(req: CalcRequest, wagon?: WagonInfo): string[] {
  const out = req.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => it.max_load_on_top === null)
    .map(({ it, i }) =>
      `«${itemName(it.type_id, i)}»: не указана нагрузка сверху — сервер не сможет построить план, укажите предел в кг (0 — если груз не штабелируется)`,
    );
  // год постройки вне опубликованного диапазона выпуска модели: предупреждение
  // о сроке службы считается от этого года — опечатка дала бы ложную тревогу
  const year = req.wagon_build_year;
  if (year !== undefined && wagon) {
    const since = wagon.production_since;
    const until = wagon.production_until;
    if ((since !== undefined && year < since) || (until !== undefined && year > until)) {
      const range = [since, until].filter((v) => v !== undefined).join("–");
      out.push(
        `Год постройки ${year} вне опубликованного диапазона выпуска модели (${range}) — ` +
          "проверьте год: предупреждение о сроке службы считается от него",
      );
    }
  }
  // цистерна без опубликованного объёма котла: сервер не считает налив и отказывает
  // уже после расчёта («объём котла цистерны не размечен») — называем причину
  // заранее, чтобы пользователь не ждал заведомо отказавший расчёт
  if (
    wagon?.type === "tank" &&
    wagon.tank_volume_m3 == null &&
    req.items.some((it) => it.category === "liquid")
  ) {
    out.push(
      `Объём котла модели ${wagonModelLabel(wagon.wagon_id, wagon.name, wagon.type, wagon.open_kind)} не опубликован — ` +
        "сервер не сможет рассчитать налив и откажет: выберите модель цистерны с опубликованным объёмом",
    );
  }
  // v369: насыпь без плотности — норма объёма кузова (norms/bulk.py) не применится
  // вовсе (оркестратор пропускает место без density_kg_m3): предупреждаем, а не
  // молчим, будто норма проверена
  for (const { it, i: idx } of req.items.map((it, i) => ({ it, i }))) {
    if (it.kind !== "bulk") continue;
    const density = it.density_kg_m3;
    if (!(typeof density === "number" && Number.isFinite(density) && density >  0)) {
      out.push(
        `«${itemName(it.type_id, idx)}»: не указана плотность насыпного груза — сервер не сможет применить норму объёма кузова, укажите плотность в кг/м³`,
      );
    }
  }
  return out;
}


/** Матрица «груз→вагон» до запроса: сервер отвергает такую заявку текстом с
 *  внутренними кодами категорий и типов вагонов. Список родов груза модели
 *  берём из его же каталога; нормы не выдумываем — только причина и что сделать.
 *  Пустой или неизвестный список проверку не включает: клиент не блокирует расчёт
 *  по неполным данным. */
export function cargoNotAllowed(
  req: CalcRequest,
  allowed: string[] | undefined,
  wagonName: string,
): FieldError | null {
  if (!allowed || allowed.length === 0) return null;
  const bad = req.items.find((it) => it.category && !allowed.includes(it.category));
  if (!bad) return null;
  return {
    item: req.items.indexOf(bad),
    field: "category",
    message:
      // согласование по числу: «Тарно-шучные грузы не допускается» — резало глаз
      `По матрице «груз → вагон» вагон «${wagonName}» не принимает ` +
      `${cargoCategoryLabel(bad.category).toLowerCase()} — выберите другой вагон или другой груз`,
  };
}

export function validateRequest(
  req: CalcRequest,
  wagon: WagonInfo,
  allowedCategories?: string[],
): FieldError[] {
  const errs: FieldError[] = [];
  const totalMassKg = req.items.reduce((s, it) => s + (Number.isFinite(it.mass) ? it.mass : 0) * (Number.isFinite(it.quantity) ? it.quantity : 0), 0);
  if (req.items.length === 0) errs.push({ message: "В запросе нет ни одного груза — добавьте груз из справочника или кнопкой «+ груз»" });
  // пределы входа сервера (app/limits.py): больше типов или мест — отказ 422 до расчёта
  if (req.items.length > 50) {
    errs.push({ message: `Слишком много типов груза: ${req.items.length} > 50 — объедините позиции или разбейте на несколько расчётов` });
  }
  const totalQty = req.items.reduce((s, it) => s + (Number.isFinite(it.quantity) ? it.quantity : 0), 0);
  if (totalQty > 10000) {
    errs.push({ message: `Слишком много мест: ${totalQty} > 10000 — уменьшите количество или разбейте на несколько расчётов` });
  }
  // контракт сервера: time_limit_s — целое 1..600 (models.py)
  if (!Number.isInteger(req.time_limit_s) || req.time_limit_s < 1 || req.time_limit_s > 600) {
    errs.push({ field: "time_limit_s", message: "время на расчёт должно быть целым числом от 1 до 600 секунд" });
  }
  // контракт сервера: wagon_build_year — целое 1900..2100 (models.py); год
  // постройки включает проверку назначенного срока службы (РД 32 ЦВ-202)
  if (
    req.wagon_build_year !== undefined &&
    (!Number.isInteger(req.wagon_build_year) || req.wagon_build_year < 1900 || req.wagon_build_year > 2100)
  ) {
    errs.push({ field: "wagon_build_year", message: "год постройки должен быть целым числом от 1900 до 2100" });
  } else if (req.wagon_build_year !== undefined && req.wagon_build_year > new Date().getFullYear()) {
    // сервер отвергает год из будущего (app/limits.py) — называем это до отправки
    errs.push({ field: "wagon_build_year", message: `год постройки ${req.wagon_build_year} из будущего — укажите фактический год постройки вагона` });
  }
  // контракт сервера: seed — целое (CalcRequest.seed); дробное значение поля
  // «повторяемость» сервер отвечает 422, панель называет поле до отправки
  if (req.seed !== undefined && !Number.isInteger(req.seed)) {
    errs.push({ field: "seed", message: "повторяемость должна быть целым числом — она делает схему погрузки воспроизводимой" });
  }
  // контракт сервера: CouplingParams — вагонов сцепа 1..4, платформ прикрытия
  // 0..4, оба целыми; иначе /v1/calc отвечает отказом валидации
  const coupling = req.coupling;
  if (coupling) {
    // v281: зазор между грузонесущими вагонами сцепа — целый не меньше нуля;
    // место над зазором пола не имеет, и норма размещения считает по этому числу
    const gap = coupling.inter_wagon_gap_mm;
    if (gap !== undefined && (!Number.isInteger(gap) || gap < 0)) {
      errs.push({
        field: "coupling.inter_wagon_gap_mm",
        message: "зазор между вагонами сцепа должен быть целым числом не меньше нуля",
      });
    }
    for (const [f, lim] of [
      ["wagons", COUPLING_LIMITS.wagons],
      ["cover_platforms", COUPLING_LIMITS.cover_platforms],
    ] as const) {
      const v = coupling[f];
      if (!Number.isInteger(v) || v < lim.min || v > lim.max) {
        errs.push({
          field: `coupling.${f}`,
          message:
            f === "wagons"
              ? `вагонов в сцепе должно быть целым числом от ${lim.min} до ${lim.max} — длинномер везут на сцепе платформ`
              : `платформ прикрытия должно быть целым числом от ${lim.min} до ${lim.max}`,
        });
      }
    }
  }
  req.items.forEach((it, i) => {
    if (!it.type_id.trim()) errs.push({ item: i, field: "type_id", message: "Укажите название груза — по нему в плане различаются типы мест" });
    // каждое сообщение называет поле, причину и что сделать
    for (const [f, msg] of [
      ["length", "Длина места должна быть больше нуля — укажите размер в миллиметрах"],
      ["width", "Ширина места должна быть больше нуля — укажите размер в миллиметрах"],
      ["height", "Высота места должна быть больше нуля — укажите размер в миллиметрах"],
      ["mass", "Масса одной штуки должна быть больше нуля — укажите массу в килограммах"],
      ["quantity", "Количество мест должно быть целым числом больше нуля — укажите, сколько штук грузить"],
    ] as const) {
      const v = it[f];
      // контракт сервера: length/width/height/mass — float gt=0 (дробные меньше
      // единицы он принимает), quantity — int gt=0. Отсечка «меньше 1» блокировала
      // мелкую деталь массой 0,4 кг с сообщением «масса должна быть больше нуля»
      const bad =
        f === "quantity"
          ? !Number.isInteger(v) || v < 1
          : !Number.isFinite(v) || v <= 0;
      if (bad) errs.push({ item: i, field: f, message: msg });
    }
    // новые обязательные поля v2 (контракт сервера)
    if (!it.kind) errs.push({ item: i, field: "kind", message: "Укажите форму груза" });
    if (!it.category) errs.push({ item: i, field: "category", message: "Укажите категорию груза" });
    if (!it.allowed_orientations || it.allowed_orientations.length === 0) {
      errs.push({ item: i, field: "allowed_orientations", message: "Выберите хотя бы одну допустимую ориентацию" });
    }
    // повороты вне ядра (zxy и прочие) сервер отвечает 422 — называем поле и что оставить
    for (const o of it.allowed_orientations ?? []) {
      if (!CORE_ORIENTATIONS.includes(o)) {
        errs.push({
          item: i,
          field: "allowed_orientations",
          message:
            `Поворот «${o}» ядро расчёта не поддерживает — оставьте повороты «${CORE_ORIENTATIONS.join("» или «")}»`,
        });
      }
    }
    // для metal: metal_form обязателен
    if (it.kind === "metal" && !it.metal_form) {
      errs.push({ item: i, field: "metal_form", message: "Для металлопродукции укажите форму: связка/штабель или пачка листов" });
    }
    // груз должен помещаться в вагон хотя бы в одной ориентации
    // у открытого ПС (платформы) высоты кузова нет — проверяем только габариты пола.
    // Объёмные категории тут тоже судим: сервер отвечает на место крупнее кузова
    // отказом 422 для любой из них — цистерны, хоппера и думпкара (приёмка зоны
    // «думпкар»: панель молча отправляла заявку, которую сервер отвергнет)
    const wH = wagon.inner.height ?? Number.POSITIVE_INFINITY;
    const dims = [it.length, it.width, it.height];
    // предел длины для длинномера на сцепе платформ — вся связка (n кузовов
    // плюс зазоры): глава 10 перевозит такой груз на связке, и границы
    // размещения сервер считает по ней. Для остальных грузов и для крытого
    // вагона предел остается кузов одного вагона
    const wagons = Math.max(1, Math.min(COUPLING_LIMITS.wagons.max,
      Math.floor(req.coupling?.wagons ?? 1)));
    const gap = Math.max(0, Math.floor(req.coupling?.inter_wagon_gap_mm ?? 0));
    const coupledLong = it.kind === "long" && wagons >  1 && wagon.type === "open";
    const maxL = coupledLong
      ? wagon.inner.length * wagons + gap * (wagons -  1)
      : wagon.inner.length;
    // повороты — только те, что знает ядро сервера (CORE_ORIENTATIONS: xyz и
    // yxz): длина и ширина меняются местами, высота места остаётся высотой.
    // Прежние шесть перестановок пропускали груз «на ребро» — у открытого ПС
    // высота не ограничена кузовом, и панель считала годным место с любой
    // высокой стороной. Сервер такое место отвергает 422 («крупнее кузова»):
    // приёмка зоны «думпкар», пятый круг
    const fits = [
      [it.length, it.width, it.height],
      [it.width, it.length, it.height],
    ].some(([l, w, h]) => l <= maxL && w <= wagon.inner.width && h <= wH);
    if (Number.isFinite(it.length) && Number.isFinite(it.width) && Number.isFinite(it.height) && !fits) {
      errs.push({ item: i, field: "length", message: `Место ${dims.join("×")} мм не влезает в вагон ни при каком повороте (кузов ${maxL}×${wagon.inner.width} мм) — уменьшите габариты или выберите модель вагона побольше` });
    }
  });
  const trimmed = req.items.map((it) => it.type_id.trim());
  const dupIdx = trimmed.findIndex((id, i) => id && trimmed.indexOf(id) !== i);
  if (dupIdx >= 0) {
    errs.push({
      message:
        `Дубль типа «${itemName(req.items[dupIdx].type_id, dupIdx)}» — один тип = один цвет, ` +
        "объедините в одну позицию",
    });
  }
  if (totalMassKg > wagon.payload_t * 1000) {
    errs.push({ message: `Суммарная масса ${(totalMassKg / 1000).toFixed(1)} т превышает грузоподъёмность вагона ${wagon.payload_t} т` });
  }
  const matrix = cargoNotAllowed(req, allowedCategories, wagon.name ?? wagon.wagon_id);
  if (matrix) errs.push(matrix);
  return errs;
}
