// Пресеты грузов — зеркало сид-данных сервера (server/data/cargo_types.json, v2-B3).
// Габариты контейнеров — ISO 668 / ГОСТ Р 52202-2004 и таблицы универсальных
// контейнеров; массу брутто пользователь уточняет по паспорту контейнера.
// Названия и описания пресетов — человеческим языком: что это за груз, чем его
// можно возить и какие ограничения; внутренние идентификаторы (type_id) не
// меняем — по ним сервер находит типоразмер в своём справочнике.
import type { CargoItem } from "./types";

export interface CargoPreset {
  type_id: string;
  title: string;
  /** человеческое описание: что это за груз, чем возить, какие ограничения */
  desc: string;
  length: number;
  width: number;
  height: number;
  kind:
    | "box"
    | "container"
    | "timber"
    | "metal"
    | "coil"
    | "scrap"
    | "wheeled"
    | "tracked"
    | "cylinder"
    | "rc"
    | "long"
    | "sleeper";
  category: string;
  stackable: boolean;
  /** допускаемая нагрузка на упаковку, кг (нужна для штабелируемого груза) */
  max_load_on_top?: number;
  /** типовая масса места, кг — из номенклатуры сервера (catalog/cargo_nomenclature.json) */
  mass_kg?: number;
  /** сколько таких мест добавить по умолчанию (у груза «на весь вагон» — одно) */
  quantity?: number;
  allowed_orientations: string[];
  /** для metal: форма металлопродукции — bundle (связка/штабель) или sheet (пачка листов) */
  metal_form?: "bundle" | "sheet";
  // kind-поля v183
  profile_mm?: number;
  oiled?: boolean;
  wheel_type?: string;
  has_brakes?: boolean;
  wheel_diameter_mm?: number;
  wheel_load_t?: number;
  has_ridges?: boolean;
  track_width_mm?: number;
  machine_type?: string;
}

export const BOX_PRESETS: CargoPreset[] = [
  {
    type_id: "box-600x400x400",
    title: "Ящик 600×400×400",
    desc: "Небольшой ящик с оборудованием или комплектующими для перевозки в крытом вагоне или полувагоне; другие места можно ставить на него сверху.",
    length: 600,
    width: 400,
    height: 400,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    mass_kg: 20,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "box-800x600x500",
    title: "Ящик 800×600×500",
    desc: "Средний ящик тарно-штучного груза для крытого вагона или полувагона; штабелируется другими местами сверху.",
    length: 800,
    width: 600,
    height: 500,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "box-1200x800x600",
    title: "Ящик 1200×800×600",
    desc: "Крупный ящик на поддоне для крытого вагона или полувагона; ставить только длиной по вагону, сверху можно нагружать другими местами.",
    length: 1200,
    width: 800,
    height: 600,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "box-1000x1000x800",
    title: "Ящик 1000×1000×800",
    desc: "Кубический ящик для крытого вагона или полувагона; другой груз на него ставить нельзя — верхний ярус над ним не формируется.",
    length: 1000,
    width: 1000,
    height: 800,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "box-500x500x300",
    title: "Ящик 500×500×300",
    desc: "Плоский небольшой ящик с мелкими деталями для крытого вагона или полувагона; штабелируется другими местами сверху.",
    length: 500,
    width: 500,
    height: 300,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "box-1200x1000x1000",
    title: "Ящик 1200×1000×1000",
    desc: "Кубический ящик для крытого вагона или полувагона; другие места можно ставить на него сверху — предел нагрузки из номенклатуры сервера.",
    length: 1200,
    width: 1000,
    height: 1000,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    max_load_on_top: 1500,
    mass_kg: 500,
    allowed_orientations: ["xyz"],
  },
];

export const CONTAINER_PRESETS: CargoPreset[] = [
  {
    type_id: "cont-20ft-iso",
    title: "Контейнер 20 футов",
    desc: "Стандартный морской контейнер для перевозки на платформе; размеры по ISO 668 / ГОСТ Р 52202-2004, массу брутто уточните по паспорту контейнера.",
    length: 6058,
    width: 2438,
    height: 2591,
    kind: "container",
    category: "container",
    stackable: false,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "cont-40ft-iso",
    title: "Контейнер 40 футов",
    desc: "Сорокафутовый морской контейнер для перевозки на платформе; размеры по ISO 668 / ГОСТ Р 52202-2004, массу брутто уточните по паспорту контейнера.",
    length: 12192,
    width: 2438,
    height: 2591,
    kind: "container",
    category: "container",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "cont-40ft-hc-iso",
    title: "Контейнер 40 футов повышенной высоты",
    desc: "Морской контейнер увеличенной высоты для перевозки на платформе; размеры по ISO 668 / ГОСТ Р 52202-2004, массу брутто уточните по паспорту контейнера.",
    length: 12192,
    width: 2438,
    height: 2896,
    kind: "container",
    category: "container",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    // тип и габариты — из номенклатуры сервера (catalog/cargo_nomenclature.json):
    // прежний «cont-45ft-iso» 13716×2438×2693 со ссылкой на ISO 668 в каталоге
    // сервера отсутствовал, а высота 2693 не соответствует ни одной опубликованной
    // разновидности 45-футового контейнера (в номенклатуре — HC, 2896 мм)
    type_id: "cont-45ft-hc-iso",
    title: "Контейнер 45 футов повышенной высоты",
    desc: "Удлинённый морской контейнер для перевозки на платформе; размеры по ISO 668 / ГОСТ Р 52202-2004, массу брутто уточните по паспорту контейнера.",
    length: 13716,
    width: 2438,
    height: 2896,
    kind: "container",
    category: "container",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "cont-3t-ru",
    title: "Малый универсальный контейнер (3 т)",
    desc: "Небольшой жёсткий контейнер для перевозки на платформе; массу брутто и тару уточните по паспорту — они зависят от изготовителя.",
    length: 2100,
    width: 1325,
    height: 2400,
    kind: "container",
    category: "container",
    stackable: false,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "cont-5t-ru",
    title: "Средний универсальный контейнер (5 т)",
    desc: "Жёсткий контейнер среднего размера для перевозки на платформе; массу брутто и тару уточните по паспорту — они зависят от изготовителя.",
    length: 2650,
    width: 2100,
    height: 2400,
    kind: "container",
    category: "container",
    stackable: false,
    allowed_orientations: ["xyz", "yxz"],
  },
];

// Типовые грузовые единицы открытого ПС: штабель брёвен и связка проката.
// Габариты — типовые (РЕШЕНИЕ ВЛАДЕЛЬЦА для быстрого ввода), не норматив:
// длину/толщину/массу пользователь уточняет под свою партию.
export const OPEN_PS_PRESETS: CargoPreset[] = [
  {
    type_id: "timber-stack-6m",
    title: "Штабель брёвен 6 м",
    desc: "Связка брёвен для перевозки в полувагоне или на платформе; размеры типовые — длину, толщину и массу уточните под свою партию, крепление считает сервер по правилам главы 2.",
    length: 6000,
    width: 2400,
    height: 2000,
    kind: "timber",
    category: "timber",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "metal-bundle-6m",
    title: "Связка проката 6 м",
    desc: "Связка металлопродукции для перевозки в полувагоне или на платформе; размеры типовые — массу и габариты уточните под свою партию, крепление считает сервер по правилам главы 3.",
    length: 6000,
    width: 1200,
    height: 800,
    kind: "metal",
    category: "metal",
    stackable: false,
    allowed_orientations: ["xyz"],
    metal_form: "bundle",
    profile_mm: 20,
    oiled: false,
  },
];

// Рулоны стали и лом (ЦМ-943 гл. 3 §15.1, §17): типовые единицы, размеры и
// массу пользователь уточняет; нормативы считает сервер.
export const COIL_SCRAP_PRESETS: CargoPreset[] = [
  {
    type_id: "coil-2t",
    title: "Рулон стали до 2 т",
    desc: "Стальной рулон для перевозки в полувагоне стоя на подкладках; размеры типовые — массу уточните по своей партии, сервер рассчитает зазоры и крепление по правилам главы 3.",
    length: 1200,
    width: 1200,
    height: 1200,
    kind: "coil",
    category: "coil",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "coil-frame",
    title: "Рулон стали на раме (3–10 т)",
    desc: "Тяжёлый стальной рулон на транспортной раме для перевозки в полувагоне; размеры типовые — массу уточните по паспорту партии, сервер рассчитает крепление по правилам главы 3.",
    length: 1400,
    width: 1400,
    height: 1400,
    kind: "coil",
    category: "coil",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "scrap-bulk",
    title: "Лом чёрных металлов",
    // думпкар в подсказку не входит: матрица «груз→вагон» лом в думпкар не
// допускает (сервер отвечает отказом) — подсказка вела пользователя прямо в отказ
desc: "Лом навалом на весь полувагон или платформу — одна позиция на кузов; массу и плотность уточните по своей партии, сервер определит необходимость наращивания бортов по правилам главы 3.",
    length: 12000,
    width: 2800,
    height: 1500,
    kind: "scrap",
    category: "scrap",
    stackable: false,
    max_load_on_top: 0,
    mass_kg: 60000,
    quantity: 1,
    allowed_orientations: ["xyz"],
  },
];

// Техника и специальные грузы (ЦМ-943 гл. 4/6/7/8): типовые единицы, габариты и
// массу пользователь уточняет; нормативы считает сервер.
export const TECH_PRESETS: CargoPreset[] = [
  {
    type_id: "truck-20t",
    title: "Грузовик около 20 т (колёсный)",
    desc: "Колёсная техника для перевозки на платформе; размеры типовые — массу уточните по паспорту машины, сервер рассчитает подкладки и растяжки по правилам главы 7.",
    length: 9000,
    width: 2500,
    height: 2500,
    kind: "wheeled",
    category: "wheeled",
    stackable: false,
    allowed_orientations: ["xyz"],
    wheel_type: "rubber",
    has_brakes: true,
    wheel_diameter_mm: 1000,
    wheel_load_t: 10,
  },
  {
    type_id: "bulldozer-20t",
    title: "Бульдозер около 20 т (гусеничный)",
    desc: "Гусеничная техника для перевозки на платформе; размеры типовые — массу уточните по паспорту машины, сервер рассчитает упорные бруски и увязку по правилам главы 8.",
    length: 5000,
    width: 2600,
    height: 2500,
    kind: "tracked",
    category: "tracked",
    stackable: false,
    allowed_orientations: ["xyz"],
    machine_type: "bulldozer",
    track_width_mm: 500,
  },
  {
    type_id: "boiler-15t",
    title: "Котёл или бак диаметром около 2 м",
    desc: "Цилиндрический груз для перевозки в полувагоне или на платформе; размеры типовые — массу уточните по паспорту изделия, сервер рассчитает подкладки и обвязки по правилам главы 6.",
    length: 9000,
    width: 2000,
    height: 2000,
    kind: "cylinder",
    category: "cylinder",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
  {
    type_id: "sleeper-stack",
    title: "Штабель железобетонных шпал",
    desc: "Штабель шпал Ш1/Ш2 для перевозки в полувагоне или на платформе; массу уточните по своей партии, сервер рассчитает прокладки между ярусами по правилам главы 4.",
    length: 2750,
    width: 1200,
    height: 800,
    kind: "rc",
    category: "rc",
    stackable: true,
    max_load_on_top: 6000,
    mass_kg: 3000,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "sleeper-2750",
    title: "Шпала длиной 2750 мм",
    desc: "Деревянная шпала для перевозки в полувагоне или на платформе; размеры типовые — массу уточните по своей партии, сервер рассчитает укладку и прокладки по правилам главы 2.",
    length: 2750,
    width: 250,
    height: 180,
    kind: "sleeper",
    category: "timber",
    stackable: true,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "rail-20m",
    title: "Длинномер 20 м (рельс, балка)",
    desc: "Груз длиной 20 метров для перевозки на сцепе из двух и более платформ; размеры типовые — массу уточните по своей партии, сервер рассчитает турникет и платформы прикрытия по правилам главы 10.",
    length: 20000,
    width: 1500,
    height: 1500,
    kind: "long",
    category: "long",
    stackable: false,
    allowed_orientations: ["xyz"],
  },
];

// Груз ВНУТРИ универсального контейнера (ЦМ-943 гл. 12): внутренние габариты
// контейнера — по ISO 668 / ГОСТ Р 52202-2004 (server/data/catalog/container_inner.json).
export const CONTAINER_INNER_PRESETS: CargoPreset[] = [
  {
    type_id: "in-box-600x400x400",
    title: "Ящик в контейнер 600×400×400",
    desc: "Небольшой ящик для перевозки внутри универсального контейнера; внутренние габариты контейнера — по ISO 668 / ГОСТ Р 52202-2004, правила погрузки — глава 12.",
    length: 600,
    width: 400,
    height: 400,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    max_load_on_top: 200,
    mass_kg: 20,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "in-box-1200x800x600",
    title: "Ящик в контейнер 1200×800×600",
    desc: "Крупный ящик на поддоне для перевозки внутри универсального контейнера; внутренние габариты контейнера — по ISO 668 / ГОСТ Р 52202-2004, правила погрузки — глава 12.",
    length: 1200,
    width: 800,
    height: 600,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    max_load_on_top: 1000,
    mass_kg: 350,
    allowed_orientations: ["xyz", "yxz"],
  },
  {
    type_id: "in-pallet-1200x800",
    title: "Паллета EUR в контейнер",
    desc: "Европейский поддон с грузом для перевозки внутри универсального контейнера; внутренние габариты контейнера — по ISO 668 / ГОСТ Р 52202-2004, правила погрузки — глава 12.",
    length: 1200,
    width: 800,
    height: 1440,
    kind: "box",
    category: "tarno-shtuchny",
    stackable: true,
    max_load_on_top: 1500,
    mass_kg: 500,
    allowed_orientations: ["xyz", "yxz"],
  },
];

export const ALL_PRESETS: CargoPreset[] = [
  ...BOX_PRESETS,
  ...CONTAINER_PRESETS,
  ...OPEN_PS_PRESETS,
  ...COIL_SCRAP_PRESETS,
  ...TECH_PRESETS,
  ...CONTAINER_INNER_PRESETS,
];

/** Масса пресета по умолчанию: у контейнера её нельзя придумать — брутто зависит
 *  от груза в нём, поэтому оставляем ноль, и форма просит указать массу. Раньше
 *  контейнер получал 20 кг, и расчёт шёл с массой коробки вместо контейнера. */
export function presetDefaultMass(preset: CargoPreset): number {
  if (preset.kind === "container") return 0;
  // масса из номенклатуры сервера: плоские 20 кг на ящик 500 кг давали
  // заниженную нагрузку в ЦТ и на оси
  return preset.mass_kg ?? 20;
}

/** Грузовая позиция из пресета: габариты и правила заполнены, массу задаёт пользователь. */
export function itemFromPreset(preset: CargoPreset, mass = presetDefaultMass(preset)): CargoItem {
  return {
    type_id: preset.type_id,
    length: preset.length,
    width: preset.width,
    height: preset.height,
    mass,
    // число мест: у груза «на весь вагон» (лом навалом) — одно, иначе прежние десять
    quantity: preset.kind === "container" ? 1 : (preset.quantity ?? 10),
    stackable: preset.stackable,
    // допускаемая нагрузка сверху — своя у пресета (паллета EUR — 1500 кг),
    // контейнер сверху не грузят; раньше всем ставили 200 кг и паллета в
    // контейнере получала заниженный предел штабелирования
    max_load_on_top: preset.max_load_on_top ?? (preset.kind === "container" ? 0 : 200),
    kind: preset.kind,
    category: preset.category,
    allowed_orientations: preset.allowed_orientations,
    // kind-поля v183 пресета доходят до сервера: без machine_type он фиксирует
    // пробел НЕИЗВЕСТНЫЙ_ТИП_МАШИНЫ, а без profile_mm / track_width_mm /
    // wheel_diameter_mm считает крепление по самым тонким значениям таблиц —
    // ведомость выходит заниженной (пресет эти данные знает)
    ...(preset.metal_form !== undefined ? { metal_form: preset.metal_form } : {}),
    ...(preset.profile_mm !== undefined ? { profile_mm: preset.profile_mm } : {}),
    ...(preset.oiled !== undefined ? { oiled: preset.oiled } : {}),
    ...(preset.wheel_type !== undefined ? { wheel_type: preset.wheel_type } : {}),
    ...(preset.has_brakes !== undefined ? { has_brakes: preset.has_brakes } : {}),
    ...(preset.wheel_diameter_mm !== undefined ? { wheel_diameter_mm: preset.wheel_diameter_mm } : {}),
    ...(preset.wheel_load_t !== undefined ? { wheel_load_t: preset.wheel_load_t } : {}),
    ...(preset.has_ridges !== undefined ? { has_ridges: preset.has_ridges } : {}),
    ...(preset.track_width_mm !== undefined ? { track_width_mm: preset.track_width_mm } : {}),
    ...(preset.machine_type !== undefined ? { machine_type: preset.machine_type } : {}),
  };
}

/** Категории груза для матрицы «груз→вагон» (зеркало /v1/catalog/cargo).
 *  Форма груза (kind) покрывает не все категории: наливные, насыпные и
 *  кусковые грузы цистерн/хопперов/думпкаров размещаются не по местам.
 *  У каждой категории — пояснение словами: что означает и когда применяется. */
export const CARGO_CATEGORIES: { id: string; title: string; hint?: string }[] = [
  { id: "tarno-shtuchny", title: "Тарно-штучные грузы", hint: "Ящики, мешки, паллеты и другая штучная упаковка — основной груз крытых вагонов и полувагонов." },
  { id: "container", title: "Контейнеры", hint: "Стандартные грузовые контейнеры везут на платформах; правила размещения и крепления — глава 9." },
  { id: "timber", title: "Лесоматериалы", hint: "Брёвна, пиломатериалы и шпалы — возят в полувагонах и на платформах; правила укладки — глава 2." },
  { id: "metal", title: "Металлопродукция", hint: "Связки проката и металлоизделий — возят в полувагонах; правила увязки и стоек — глава 3." },
  { id: "coil", title: "Рулоны стали", hint: "Стальные рулоны стоком — возят в полувагонах на подкладках или рамах; правила — глава 3." },
  { id: "scrap", title: "Лом чёрных металлов", hint: "Металлолом — возят в полувагонах и на платформах; при необходимости наращивают борта, правила — глава 3." },
  { id: "cylinder", title: "Грузы цилиндрической формы", hint: "Котлы, баки и трубы — возят в полувагонах и на платформах; правила крепления — глава 6." },
  { id: "rc", title: "Железобетонные изделия", hint: "Шпалы, плиты и другие железобетонные изделия — возят в полувагонах и на платформах; правила укладки — глава 4." },
  { id: "wheeled", title: "Техника на колёсном ходу", hint: "Грузовики и прицепы — везут на платформах; подкладки, подклинивание и растяжки — глава 7." },
  { id: "tracked", title: "Техника на гусеничном ходу", hint: "Бульдозеры и экскаваторы — везут на платформах; упорные бруски и увязка — глава 8." },
  { id: "long", title: "Длинномеры и сцепы", hint: "Рельсы и балки длиннее вагона — везут на сцепе платформ; турникет и прикрытие — глава 10." },
  { id: "liquid", title: "Наливные грузы", hint: "Нефтепродукты и химия льются в цистерну; отдельных мест нет — расчёт идёт по объёму котла." },
  { id: "bulk", title: "Насыпные грузы", hint: "Зерно, щебень и другие сыпучие грузы насыпают в хоппер; мест нет — расчёт по объёму бункеров." },
  { id: "dumpcar", title: "Кусковые и сыпучие грузы открытого думпкара", hint: "Камень, руда и порода погружают в думпкар; мест нет — расчёт по объёму кузова с откидными бортами." },
  // категория живого каталога сервера: груз внутри универсального контейнера
  { id: "container_inner", title: "Груз внутри контейнера", hint: "Мелкие места, которые едут внутри универсального контейнера; внутренние габариты — по ISO 668, правила погрузки — глава 12." },
  // категория живого каталога сервера: негабаритное и тяжёлое оборудование (гл. 5, открытый ПС)
  { id: "machinery", title: "Негабаритное и тяжёлое оборудование", hint: "Трансформаторы, реакторы, роторы, прессы — везут на открытом ПС; негабарит — по согласованию с перевозчиком, глава 5." },
];
