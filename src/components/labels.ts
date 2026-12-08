// Общие словари панели: одно и то же называем одинаково на всех экранах.
// Раньше подписи копировались по файлам и расходились («глава 11» в карточке
// модели против «глава 11 — проверка центра тяжести груза» в нормах).
import { WAGON_LIST } from "../api/wagons";

/** Служебные части названий проверок норм (ГЛАВА_11_ПРОВЕРКА_ГАБАРИТОВ и т.п.). */
const CHAPTER_PARTS: Record<string, string> = {
  ПРОВЕРКА: "проверка",
  ГАБАРИТОВ: "габаритов груза",
  ОПОРЫ: "опоры груза снизу",
  ЦТ: "центра тяжести груза",
  СЦЕП: "сцепа вагонов",
  КОНТЕЙНЕРЫ: "размещения контейнеров",
  УКЛАДКА: "укладки груза",
  В: "в",
};

/** «ГЛАВА_11_ПРОВЕРКА_ЦТ» → «глава 11 — проверка центра тяжести груза». */
export function chapterText(code: string): string {
  const rich = code.match(/^ГЛАВА_(\d+)(?:_(.+))?$/);
  if (rich) {
    const head = `глава ${rich[1]}`;
    if (!rich[2]) return head;
    const words = rich[2].split("_").map((w) => CHAPTER_PARTS[w] ?? w.toLowerCase());
    return `${head} — ${words.join(" ")}`;
  }
  // «ГЛАВА_2 §3.1.1» → «глава 2 §3.1.1»: номер главы строчными, остаток как пришёл
  const plain = code.match(/^ГЛАВА_(\d+)\b(.*)$/);
  return plain ? `глава ${plain[1]}${plain[2]}` : code;
}

/** Статус выпуска модели: сокращения «в произв.» не показываем нигде. */
export const PRODUCTION_STATUS_LABEL: Record<string, string> = {
  in_production: "в производстве",
  discontinued: "снят с производства",
  unknown: "нет данных",
};

/** Статус выпуска с годом: «в производстве с 1984», у снятой модели — год
 *  НАЧАЛА выпуска словами («выпускался с 1975 г.»). Год снятия (production_until)
 *  ответы рекомендации и сравнения не несут, поэтому «снят с производства в
 *  1975 г.» выдавал бы годом снятия год начала выпуска — факт не выдумываем. */
export function productionStatusLabel(status?: string, since?: number | null): string {
  // поля нет вовсе — «нет данных»; код вне словаря — так и говорим, что он не
  // расшифрован: сервер прислал статус, которого панель не знает, и молчаливое
  // «нет данных» выдавало бы живой код за пробел
  if (!status) return PRODUCTION_STATUS_LABEL.unknown;
  if (status === "in_production") return since ? `в производстве с ${since}` : PRODUCTION_STATUS_LABEL.in_production;
  if (status === "discontinued") {
    return since
      ? `снят с производства (начало выпуска — ${since} г.)`
      : PRODUCTION_STATUS_LABEL.discontinued;
  }
  return PRODUCTION_STATUS_LABEL[status] ?? `статус выпуска не расшифрован (${status})`;
}

/** Положение дверного проёма словами: код позиции из модели вагона пользователю
 *  не показываем — тот же принцип, что у статусов и кодов форм. */
export const DOOR_POSITION_LABEL: Record<string, string> = {
  center_side: "посередине длинного борта",
};

/** Положение проёма: словарь, а для позиции вне словаря — честная причина вместо
 *  сырого кода (точное значение остаётся в подсказке). */
export function doorPositionLabel(position?: string | null): string {
  if (!position) return "положение проёма не опубликовано";
  return DOOR_POSITION_LABEL[position] ?? "положение проёма уточните по паспорту модели";
}

/** Дверной проём подписью: «3794×2343 мм». Высота проёма у части моделей не
 *  опубликована (null в паспорте, например 11-287) — называем причину, а не
  «null» и не «×0»: ноль выглядел бы фактом, null — поломкой. */
export function doorDimsText(width?: number | null, height?: number | null): string {
  if (!width) return "проёма нет";
  return height != null ? `${width}×${height} мм` : `${width} мм, высота не опубликована`;
}

/** Вид одного вагона (ед. ч.): таблицы подбора и условий применимости. */
export const WAGON_KIND_LABEL: Record<string, string> = {
  covered: "крытый",
  open: "открытый",
  tank: "цистерна",
  hopper: "хоппер",
};

/** Уточнение открытого вагона: платформа или полувагон. */
export const OPEN_KIND_LABEL: Record<string, string> = {
  platform: "платформа",
  gondola: "полувагон",
  dumpcar: "думпкар",
};

/** Роды открытого парка во множественном числе — для сводок состояния каталога
 *  («платформы: 87»); неизвестный код сервера остаётся как пришёл. */
export const OPEN_KIND_SUMMARY_LABEL: Record<string, string> = {
  platform: "платформы",
  gondola: "полувагоны",
  dumpcar: "думпкары",
};

/** Вид вагона по типу и уточнению из каталога; неизвестное — прочерк. */
export function wagonKindLabel(type?: string, openKind?: string): string {
  if (type === "open") return OPEN_KIND_LABEL[openKind ?? ""] ?? WAGON_KIND_LABEL.open;
  return WAGON_KIND_LABEL[type ?? ""] ?? "";
}

/** Вагоны вне известных типов не показываем голым кодом сервера. */
export const OTHER_WAGONS = "Прочие вагоны";
export const OTHER_OPEN = "Открытые вагоны";

/** Название группы вагонов в каталоге и форме (мн. ч.): один словарь на все
 *  экраны — раньше был здесь, в CatalogPanel и в CargoCatalogPanel тремя копиями. */
export const WAGON_GROUP_LABEL: Record<string, string> = {
  covered: "Крытые вагоны",
  open: "Открытый подвижной состав",
  gondola: "Полувагоны",
  platform: "Платформы",
  dumpcar: "Думпкары",
  tank: "Цистерны",
  hopper: "Вагоны-хопперы",
};

/** Порядок групп: известные типы сначала, прочие — после них по алфавиту. */
export const WAGON_GROUP_ORDER = Object.keys(WAGON_GROUP_LABEL);

/** Группа вагона по его типу и уточнению; неизвестное — в «Прочие вагоны». */
export function wagonGroupLabel(type?: string, openKind?: string): string {
  if (type === "open") return WAGON_GROUP_LABEL[openKind ?? ""] ?? OTHER_OPEN;
  return WAGON_GROUP_LABEL[type ?? ""] ?? OTHER_WAGONS;
}

/** Вагоны, принимающие категорию груза (номенклатура): после «Вагоны:» короче
 *  без слова «вагоны», поэтому форма отличается от названий групп. */
export const CARGO_WAGON_LABEL: Record<string, string> = {
  covered: "крытые",
  open: "открытый подвижной состав",
  tank: "цистерны",
  hopper: "хопперы",
  dumpcar: "думпкары",
  container: "контейнер",
};

/** Род груза словами: коды категорий сервера («tarno-shtuchny») — названием.
 *  Набор родов — из /v1/catalog/cargo и /v1/catalog/fastening-schemes:
 *  панель схем крепления подписывает ими группы, форма расчёта — выбор рода.
 *  Неизвестный код показываем как пришёл: сервер мог добавить род раньше панели. */
export const CARGO_CATEGORY_LABEL: Record<string, string> = {
  "tarno-shtuchny": "Тарно-штучные грузы",
  container: "Контейнеры",
  timber: "Лесоматериалы",
  metal: "Металлопродукция",
  coil: "Рулоны стали",
  scrap: "Лом чёрных металлов",
  cylinder: "Грузы цилиндрической формы",
  rc: "Железобетонные изделия",
  wheeled: "Техника на колёсном ходу",
  tracked: "Техника на гусеничном ходу",
  long: "Длинномеры и сцепы",
  liquid: "Наливные грузы",
  bulk: "Насыпные грузы",
  dumpcar: "Кусковые и сыпучие грузы думпкара",
  container_inner: "Грузы внутри контейнера",
};

/** Род груза названием; неизвестный код сервера показываем как пришёл. */
export function cargoCategoryLabel(id?: string): string {
  return (id && CARGO_CATEGORY_LABEL[id]) || id || "";
}

/** Условия применимости схемы крепления: служебные ключи сервера — словами.
 *  Неизвестное не выдумываем, показываем как пришло. */
export const APPLICABILITY_KEY: Record<string, string> = {
  wagon_type: "вид вагона",
  one_layer: "один ярус",
  door_center: "дверь посередине борта",
  cargo: "вид груза",
};

/** Название типа вагона (ед. ч.) для пояснений выбора: крытый, платформа, … */
export const WAGON_TYPE_NAME: Record<string, string> = {
  covered: "крытый",
  platform: "платформа",
  gondola: "полувагон",
  dumpcar: "думпкар",
  tank: "цистерна",
  hopper: "хоппер",
};

/** Чем отличается каждый тип вагона и для каких грузов подходит: короткая
 *  помощь при выборе модели в форме расчёта и в каталоге. */
export const WAGON_TYPE_HINT: Record<string, string> = {
  covered: "Крытый вагон с дверями — для грузов, которые нельзя мочить: ящики, мешки, паллеты.",
  platform: "Платформа без крыши и стенок — для контейнеров, техники и длинномеров; груз крепят растяжками.",
  gondola: "Полувагон с высокими стенками и без крыши — для штучных и сыпучих грузов, которые не боятся осадков.",
  dumpcar: "Думпкар с откидными бортами — для камня, руды и других сыпучих грузов.",
  tank: "Цистерна — для наливных грузов: нефтепродукты, химия, пищевые жидкости.",
  hopper: "Хоппер с бункерами внизу — для зерна, щебня и других сыпучих грузов.",
};

/** Пояснение типа конкретного вагона: у открытого ПС различаем платформу и полувагон. */
export function wagonTypeHint(type?: string, openKind?: string): string | null {
  const key = type === "open" ? (openKind ?? "platform") : type;
  return (key && WAGON_TYPE_HINT[key]) || null;
}

/** Пояснение группы типов в фильтре каталога: «открытый подвижной состав» — платформы. */
export function wagonGroupHint(group: string): string | null {
  return WAGON_TYPE_HINT[group === "open" ? "platform" : group] ?? null;
}

/** Подпись группы вагонов в списках выбора и фильтрах каталога: известный тип —
 * из общего словаря, неизвестный код сервера — общим названием без сырого значения
 * в тексте (раньше в фильтрах печаталось «Другие (other)»). */
export function wagonGroupOptionLabel(key?: string): string {
  return (key && WAGON_GROUP_LABEL[key]) || OTHER_WAGONS;
}

/** Сводка каталога множественным числом («крытые: 12») — тот же набор групп,
 * что в фильтрах и таблицах; один словарь на все экраны вместо копии внутри
 * страницы каталога. Платформы приходят из каталога типом «open». */
export const WAGON_GROUP_SUMMARY_LABEL: Record<string, string> = {
  covered: "крытые",
  open: "платформы",
  platform: "платформы",
  gondola: "полувагоны",
  dumpcar: "думпкары",
  tank: "цистерны",
  hopper: "хопперы",
};

/** Типовой набор грузов по типу вагона: берём, когда название модели груза не называет. */
export const WAGON_TYPE_CARGO: Record<string, string> = {
  covered: "ящики, мешки, паллеты",
  platform: "контейнеры, техника",
  gondola: "уголь, щебень, руда",
  dumpcar: "щебень, руда, камень",
  tank: "нефтепродукты, химия",
  hopper: "зерно, щебень, цемент",
};

/** Оценочные уточнения названий («универсальный», «8-осная»): в подписи их нет. */
const CARGO_QUALIFIER: RegExp[] = [
 /универсальн\w*/gi,
 /больш\w*\s+объ[её]м\w*/gi,
 /объ[её]м\w*\s+\d+[\d.,–—\- ]*м³/gi,
 /уширенн\w*\s+дверн\w*\s+про[её]м\w*/gi,
 /\d+\s*[-–]?\s*осев\w*/gi,
 /высо(?:кий|кая|кое|кие)/gi,
 /низк\w+\s+пол/gi,
 /удлин[ея][нн]\w*/gi,
 /л[еэ][гг]к\w+/gi,
 /широк\w+/gi,
];

/** Родительные формы частых грузов — именительный в подписи («цемента» → «цемент»). */
export const CARGO_NOUN_FORM: Record<string, string> = {
  цемента: "цемент", цементу: "цемент", цементом: "цемент", цементе: "цемент",
  зерна: "зерно", зерну: "зерно", зерном: "зерно", зерне: "зерно",
  угля: "уголь", углю: "уголь", углем: "уголь", углём: "уголь", угле: "уголь",
  щебня: "щебень", щебню: "щебень", щебнем: "щебень", щебнём: "щебень",
  руды: "руда", руде: "руда", руду: "руда", рудой: "руда",
  камня: "камень", камню: "камень", камнем: "камень",
  песка: "песок", песку: "песок", песком: "песок",
  гравия: "гравий", гравию: "гравий", гравием: "гравий",
  удобрений: "удобрения", удобрениям: "удобрения",
  нефтепродуктов: "нефтепродукты", нефтепродуктам: "нефтепродукты", нефтепродуктами: "нефтепродукты",
  контейнеров: "контейнеры", контейнерам: "контейнеры", контейнерами: "контейнеры",
  техники: "техника", технике: "техника", технику: "техника", техникой: "техника",
  грузов: "грузы", грузам: "грузы", грузами: "грузы",
  материалов: "материалы", изделий: "изделия", продуктов: "продукты", отходов: "отходы",
};
/** Номер модели подписью дословно как в данных, со всеми дефисами («11-715», «15-871-6»). */
export function wagonNumberText(id?: string | null): string {
  return id ?? "";
}

/** Границы грузового словосочетания в названии: «модели», номер модели и скобки его кончают. */
const CARGO_STOP = /(?<![А-Яа-яЁёA-Za-z])модел|\d+\s*[-–]\s*\d+|\)/;

/** Прилагательное рядом с грузом — именительным падежом («светлых» → «светлые»). */
function adjForm(word: string): string {
  return word
    .replace(/([а-яё])(ых|их)$/i, (_m, stem: string, end: string) => `${stem}${end === "ых" ? "ые" : "ие"}`)
    .replace(/([а-яё])ой$/i, "$1ая")
    .replace(/([а-яё])ей$/i, "$1яя");
}

/** Одно наименование груза: без оценочных уточнений и в именительном падеже. */
function cleanCargoItem(part: string): string {
  let out = part;
  for (const re of CARGO_QUALIFIER) out = out.replace(re, " ");
  const words = out.split(" ").filter(Boolean);
  // последнее слово — само наименование груза (существительное), перед ним прилагательные
  const lastIdx = words.length -  1;
  out = words.map((w, i) => (i === lastIdx ? CARGO_NOUN_FORM[w.toLowerCase()] ?? w : adjForm(w))).join(" ");
  return out.replace(/^[\s,—–-]+/, "").replace(/[\s,—–-]+$/, "").replace(/\s{2,}/g, " ").trim();
}

/** Наименования груза из словосочетания: запятая и союз «и» разделяют, не больше трёх. */
function splitCargoItems(phrase: string): string[] {
  return phrase
    .split(/,|(?<![А-Яа-яЁёA-Za-z])и(?![А-Яа-яЁёA-Za-z])/)
    .map((part) => cleanCargoItem(part))
    .filter((item) => item && /[А-Яа-яЁё]{2}/.test(item));
}

/** Груз из названия модели: словосочетание после «для», в том числе внутри скобок. */
export function cargoItemsFromName(raw?: string | null): string[] {
  const text = (raw ?? "").trim();
  if (!text) return [];
  const marks = [...text.matchAll(/(?<![А-Яа-яЁёA-Za-z])для(?![А-Яа-яЁёA-Za-z])/g)];
  for (let i = marks.length - 1; i >=  0; i--) {
    const start = marks[i].index! + marks[i][0].length;
    const tail = text.slice(start);
    const stopAt = CARGO_STOP.exec(tail);
    const items = splitCargoItems(stopAt ? tail.slice(0 , stopAt.index) : tail);
    if (items.length) return items;
  }
  // название без слова «для» груза не называет — набор берём по типу вагона
  return [];
}

/** Часть номера модели: ведущие цифры и нецифровой остаток («282М» → «282» + «М», «740 ВЛ» → «740» + « ВЛ»). */
function splitWagonPart(part: string): { digits: string; rest: string } {
  const m = /^(\d*)([\s\S]*)$/.exec(part)!;
  return { digits: m[1], rest: m[2] };
}

/** Сортировка моделей по номеру: числовые части до дефиса, затем после, нецифровой остаток — строкой. */
export function compareWagonsById(a?: string | null, b?: string | null): number {
  const pa = (a ?? "").split("-");
  const pb = (b ?? "").split("-");
  const n = Math.max(pa.length, pb.length);
  for (let i =  0; i < n; i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === undefined) return -1;
    if (y === undefined) return  1;
    // ведущие цифры части — как число («282М» перед «9796»), при равенстве — остаток строкой
    const ax = splitWagonPart(x);
    const ay = splitWagonPart(y);
    const na = ax.digits === "" ? null : Number(ax.digits);
    const nb = ay.digits === "" ? null : Number(ay.digits);
    if (na !== null && nb !== null && na !== nb) return na < nb ? -1 :  1;
    // числовая часть идёт раньше нецифрового остатка того же разряда («11 К-001»)
    if ((na === null) !== (nb === null)) return na === null ?  1 : -1;
    const c = ax.rest.localeCompare(ay.rest, "ru");
    if (c !==  0) return c;
  }
  return  0;
}

/** Список моделей, отсортированный по номеру: фильтр и поиск сохраняются, порядок — всегда числовой. */
export function sortWagonsById(ids: string[]): string[] {
  return [...ids].sort(compareWagonsById);
}

/** Подпись вагона во всех списках и панелях: номер модели и груз в скобках —
 * «11-715 (цемент)». Груз берём из названия модели, нет названия — типовой набор
 * по типу вагона; неизвестный тип или нет данных — только номер без скобок. */
export function wagonShortLabel(
  id?: string | null,
  name?: string | null,
  type?: string | null,
  openKind?: string | null,
): string {
  if (!id) return "";
  const seed = WAGON_LIST.find((w) => w.wagon_id === id);
  let items = cargoItemsFromName(name);
  if (!items.length) items = cargoItemsFromName(seed?.name);
  if (!items.length) {
    const raw = type ?? seed?.type;
    const key = raw === "open" ? (openKind ?? seed?.open_kind ?? "platform") : raw;
    items = splitCargoItems(WAGON_TYPE_CARGO[key ?? ""] ?? "");
  }
  items = [...new Set(items)].slice(0 ,  3);
  return wagonNumberText(id) + (items.length ? ` (${items.join(", ")})` : "");
}

/** Название модели для панелей сравнения и рекомендаций: короткая подпись с грузом.
 * Голый идентификатор в тексте причины («Сравнимая модель одна — a») пользователю
 * ничего не говорит. */
export function wagonModelLabel(
  id?: string | null,
  name?: string | null,
  type?: string | null,
  openKind?: string | null,
): string {
  if (!id) return "модель не указана";
  return wagonShortLabel(id, name, type, openKind);
}

/** Подпись модели, единая для рекомендации и сравнения на одной панели: у модели
 * сид-справочника берём его подпись — иначе одна модель в двух таблицах
 * подписывается по-разному. Вариант номера («13-9004М» против «13-9004») — другая
 * модель: имя соседа не заимствуется. */
export function modelLabelSameAsCompare(id: string | undefined | null, serverName?: string | null): string {
  if (!id) return "модель не указана";
  const seed = WAGON_LIST.find((w) => w.wagon_id === id);
  return seed ? wagonShortLabel(id) : wagonShortLabel(id, serverName);
}

/** Название модели для строк таблиц (сравнение, подбор, история): короткая подпись,
 * полное название есть во встроенном справочнике по точному номеру. */
export function wagonRowLabel(id?: string | null): string {
  if (!id) return "модель не указана";
  return wagonShortLabel(id);
}

/** Код поворота сервер присылает двумя видами: «xyz» и «Rotation.XYZ»
 *  (в строку сериализован Python-enum) — приводим к короткому коду до словаря. */
export function orientationCode(raw?: string | null): string {
  return (raw ?? "").trim().replace(/^rotation\./i, "").toLowerCase();
}

/** Подпись режима «минимум вагонов» на всех экранах одной формулировкой:
 * раньше сводка и строка статуса называли его по-разному. */
export const MULTI_MODE_NOTE =
  "минимальное число вагонов по правилам перевозки грузов (ТУ ЦМ-943, глава 10)";

/** Служебные части нормативных строк сервера: пути модулей и адреса источников. */
const REF_SERVICE: RegExp[] = [
  /[a-z0-9_\/]+\.py\b/g,
  /\s*\([^()]*\.(?:com|ua|ru|net|org)[^()]*\)/gi,
];

/** Сокращения в нормативных строках: расшифровываем при каждом показе.
 *  Сервер ссылается и сокращениями («гл.»), и символом пункта (§) — всё
 *  показываем словом, иначе строка правила не читается неспециалистом.
 *  Множественное число идёт раньше единственного: иначе «пп.» остаётся
 *  сокращением, ведь «п.» внутри него не в начале слова. */
const REF_ABBREV: [RegExp, string][] = [
  // род вагона называем вагоном: «открытый ПС» пользователю ничего не говорит,
  // а общее правило ПС ниже успело бы оставить «открытый подвижной состав»
  [/(?<![А-Яа-яЁёA-Za-z])открытый ПС(?![А-Яа-яЁёA-Za-z])/g, "открытый вагон"],
  [/(?<![А-Яа-яЁёA-Za-z])крытый ПС(?![А-Яа-яЁёA-Za-z])/g, "крытый вагон"],
  [/(^|[^А-ЯЁа-яё])гл\.\s*/gi, "$1глава "],
  // «пп.» до «п.»: множественное число не должно схлопнуться в одно
  [/(^|[^А-ЯЁа-яё])пп\.\s*/gi, "$1пункты "],
  [/(^|[^А-ЯЁа-яё])п\.\s*/g, "$1пункт "],
  // символ § — то же сокращение пункта
  [/(^|[^А-ЯЁа-яё\d])§\s*/g, "$1пункт "],
  [/(^|[^А-ЯЁа-яё])табл\.\s*/gi, "$1таблица "],
  [/(^|[^А-ЯЁа-яё])Прил\.\s*/gi, "$1приложение "],
  [/(^|[^А-ЯЁа-яё])ЦТ(?![А-ЯЁа-яё])/g, "$1центр тяжести"],
  [/(^|[^А-ЯЁа-яё])УГР(?![А-ЯЁа-яё])/g, "$1уровень головки рельса"],
  [/(^|[^А-ЯЁа-яё])ПС(?![А-ЯЁа-яё])/g, "$1подвижной состав"],
];

/** Нормативная ссылка словами: сервер присылает сокращения («гл.», «п.»), пути
 * модулей, адреса источников и метки происхождения значений («РЕШЕНИЕ ВЛАВЕЛЬЦА») —
 * о правилах перевозки они пользователю ничего не говорят. Точное значение
 * остаётся в подсказке строки; коды глав ГЛАВА_* идут через chapterText. */
export function normRefText(raw?: string | null): string {
  const text = (raw ?? "").trim();
  if (!text) return "";
  if (/^ГЛАВА_/.test(text)) return chapterText(text);
  let out = text;
  for (const re of REF_SERVICE) out = out.replace(re, "");
  // метка происхождения значения — обычными словами, код «ТРЕБУЕТСЯ» убираем
  out = out.replace(/РЕШЕНИЕ ВЛАВЕЛЬЦА/gi, "не норматив");
  out = out.replace(/\s*[—–]\s*ТРЕБУЕТСЯ(?![А-ЯЁа-яё])/g, "");
  // пометка происхождения в скобках внутри фразы сервера тоже не для экрана
  out = out.replace(/\s*\([^()]*ТРЕБУЕТСЯ[^()]*\)/gi, "");
  if (/^ТРЕБУЕТСЯ$/i.test(out)) return "";
  for (const [re, to] of REF_ABBREV) out = out.replace(re, to);
  return out
    .replace(/\s*\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    // служебный путь модуля убран, но тире перед ним осталось: «нормы массы —;
    // крепление не требуется» читается как обрыв предложения
    .replace(/\s*[—–]\s*(?=[;,])/g, "")
    // тот же случай внутри скобок: «степени наполнения — )» на экране основания
    // типовой схемы наливных грузов
    .replace(/\s*[—–]\s*\)/g, ")")
    .replace(/\s+([;,])/g, "$1")
    .replace(/([;,])\s*(?=[;,])/g, "$1")
    .replace(/^\s*[;,]\s*/, "")
    .replace(/\s*[;,]\s*$/, "")
    .replace(/\s*[—–]\s*$/, "")
    .trim();
}

/** Обозначения расчётных величин в следах расчёта сервера: «l_c», «b_c» —
 *  символы формул ТУ ЦМ-943, неспециалисту они ничего не говорят. */
export const CALC_SYMBOL_LABEL: Record<string, string> = {
  l_c: "допустимое продольное смещение центра тяжести",
  b_c: "допустимое поперечное смещение центра тяжести",
};

/** Обозначение величины в начале формулы сервера («l_c = …»). */
const CALC_FORMULA_HEAD = /^([a-z][a-z0-9]*(?:[-_][a-z0-9]+)+)\s*=\s*/;

/** Формула из следа расчёта словами: обозначение величины раскрываем, неизвестное
 *  обозначение не показываем — описание после «=» говорит само за себя. */
export function calcFormulaText(raw?: string | null): string {
  const text = normRefText(raw);
  if (!text) return "";
  const head = CALC_FORMULA_HEAD.exec(text);
  if (!head) return text;
  const label = CALC_SYMBOL_LABEL[head[1]];
  const rest = text.slice(head[0].length);
  return label ? `${label}: ${rest}` : rest;
}

/** Название средства крепления словами: сервер отдаёт имена с пометкой ссылки
 * («схема шпал (гл. 2 §3.1.1)») — расшифровываем теми же правилами, что
 * нормативные строки; безымянное средство называем родом, а не пустой ячейкой. */
export function meansNameText(raw?: string | null): string {
  return normRefText(raw) || "средство крепления";
}

/** Названия нормативных документов по именам файлов данных сервера: пользователю
 * важен документ, а не имя файла в хранилище; точное имя — в подсказке строки. */
export const NORMS_DOC_LABEL: Record<string, string> = {
  "tu_cm943.json": "ТУ ЦМ-943 — правила размещения и крепления грузов",
  "open_ps_sources.json": "Реестр первоисточников по открытому подвижном составе и контейнерам",
};

/** Название документа редакции; файл вне словаря — как есть (сервер мог добавить). */
export function normsDocLabel(file: string): string {
  return NORMS_DOC_LABEL[file] ?? file;
}

/** Словарь слов в кодах типовых мест номенклатуры сервера, которых нет в
 *  клиентском справочнике: «tank-diesel», «bulk-coal» неспециалисту ничего не
 *  говорят, поэтому показываем род груза словом. Точный код остаётся в
 *  подсказке строки. */
export const CODE_WORD_RU: Record<string, string> = {
  tank: "цистерна",
  bulk: "насыпной груз",
  dump: "груз думпкара",
  cont: "контейнер",
  oil: "нефтепродукты",
  light: "светлые",
  black: "тёмные",
  acid: "кислота",
  lpg: "сжиженный газ",
  propane: "пропан",
  cement: "цемент",
  alkali: "щёлочь",
  diesel: "дизельное топливо",
  water: "вода",
  coal: "уголь",
  grain: "зерно",
  ore: "руда",
  fertilizer: "удобрения",
  crushed: "дроблёный",
  stone: "щебень",
  sand: "песок",
  gravel: "гравий",
  overburden: "вскрыша",
  rock: "камень",
  chunks: "куски породы",
  slag: "шлак",
};

/** Род груза из слов кода типа: «tank-diesel» → «цистерна, дизельное топливо».
 *  Размеры, зашитые в код, сюда не входят — их показывает отдельная часть
 *  подписи. Неизвестные слова опускаем: латиница в тексте не остаётся. */
export function cargoCodeKind(typeId?: string | null): string {
  const code = (typeId ?? "").trim();
  if (!code) return "";
  const words = code.split(/[-_]/).map((w) => CODE_WORD_RU[w.toLowerCase()]).filter(Boolean);
  return [...new Set(words)].join(", ");
}

/** Название типового места по коду сервера вне клиентского справочника:
 *  «box-1200x800x800» — родом и габаритами, «bulk-coal» — словом из словаря.
 *  Пустая строка значит «название вывести не из чего» — вызывающий код
 *  подставляет род груза, а сырой идентификатор не показывает никто. */
export function cargoCodeLabel(typeId?: string | null): string {
  const code = (typeId ?? "").trim();
  if (!code) return "";
  // габариты в самом коде: род + размеры в мм
  const sized = code.match(/^([a-z]+)[-_]((?:\d+)(?:x\d+)*)(?:[-_](.*))?$/i);
  if (sized) {
    const kind = CODE_WORD_RU[sized[1].toLowerCase()] ?? sized[1];
    const dims = sized[2].split("x").join("×");
    return `${kind} ${dims} мм`;
  }
  // словарные слова кода; неизвестные опускаем, а не печатаем латиницей
  return cargoCodeKind(code);
}

/** Число средств крепления с согласованием: «1 средство», «2 средства». */
export function meansCountText(n: number): string {
  if (n === 1) return "1 средство";
  return `${n} средств`;
}

/** Число планов в кэше с согласованием: «1 план», «2 плана», «5 планов».
 *  Чип офлайна показывал «1 планов» после первого же расчёта. */
export function plansCountText(n: number): string {
  // согласование по последним цифрам: «1 план», «2 плана», «5 планов», «11 планов»,
  // «21 план» — правило русского для чисел до предела кэша (50)
  const mod100 = n %  100;
  const mod10 = n %  10;
  if (mod10 ===  1 && mod100 !==  11) return `${n} план`;
  if (mod10 >=  2 && mod10 <=  4 && (mod100 <  10 || mod100 >=  20)) return `${n} плана`;
  return `${n} планов`;
}
