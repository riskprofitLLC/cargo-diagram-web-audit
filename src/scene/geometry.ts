// Единый источник геометрии вагона (аудит: пункты 1, 2, 15 — раньше 2D и 3D расходились).
// Единицы: входные данные в мм (ADR-001), сцена 3D — 1 ед. = 1 м.
// Оси плана (мм, от угла пола): X — вдоль вагона (0..L), Y — поперёк (0..W), Z — вверх.
// Оси сцены r3f (м): X — вдоль вагона, Y — вверх, Z — поперёк; вагон центрирован в (0,0,0).
import type { WagonInfo } from "../api/types";
// слово о габаритах по устройству вагона: у цистерны котёл, у хоппера и думпкара
// кузов — тот же словарь, что в подписях видов (панель не должна спорить сама с собой)
import { sizeNoun, supportPrepositional } from "../components/planHead";
import { cargoCodeKind, doorDimsText, wagonShortLabel } from "../components/labels";

export const MM = 1000;

/** Сторона двери: +1 — дверь на борту z=+W/2 в 3D и на нижнем краю y=W в 2D-плане. */
export const DOOR_SIDE = 1 as const;

/** Вид вагона для 3D-модели: по type/open_kind и флагам; неизвестное — generic. */
export type WagonKind =
  | "covered" // крытый
  | "reefer" // рефрижератор / термос (крытый с машинным отделением)
  | "gondola" // полувагон
  | "dumpcar" // думпкар
  | "platform" // платформа
  | "fitting-platform" // фитинговая платформа (упоры под контейнеры)
  | "double-deck-platform" // двухъярусная платформа (автомобилевоз)
  | "tank" // цистерна
  | "hopper" // хоппер (цементовоз/зерновоз)
  | "hopper-dispenser" // хоппер-дозатор
  | "generic"; // неизвестный тип — прежний общий кузов

// фитинговые и двухъярусные платформы отдельным типом в данных не помечены —
// опознаём по номеру модели (каталог) и слову в названии
const FITTING_PLATFORM_IDS = new Set(["13-4085", "13-9009", "13-4095", "13-9004", "13-9004-01", "13-Н455", "13-1294", "23-469-07", "13-6903"]);
const DOUBLE_DECK_PLATFORM_IDS = new Set(["13-479", "13-479-02", "13-9752", "13-479-01"]);
const HOPPER_DISPENSER_IDS = new Set(["55-76", "55-76М", "ВПМ-770", "ЦНИИ-ДВ3", "ЦНИИ-ДВЗМ", "20-902"]);

/** Вид вагона для выбора 3D-модели. */
export function wagonKind(w: WagonInfo): WagonKind {
  const name = w.name ?? "";
  if (w.type === "tank" || w.tank) return "tank";
  if (w.type === "hopper" || w.hopper) {
    return /дозатор/i.test(name) || HOPPER_DISPENSER_IDS.has(w.wagon_id) ? "hopper-dispenser" : "hopper";
  }
  if (w.type === "open") {
    if (w.open_kind === "gondola") return "gondola";
    if (w.open_kind === "dumpcar") return "dumpcar";
    if (/фитинг/i.test(name) || FITTING_PLATFORM_IDS.has(w.wagon_id)) return "fitting-platform";
    if (/двухъярус/i.test(name) || DOUBLE_DECK_PLATFORM_IDS.has(w.wagon_id)) return "double-deck-platform";
    return "platform";
  }
  if (w.type === "covered") return w.reefer || w.insulated ? "reefer" : "covered";
  return "generic";
}

export interface WagonGeom {
  L: number; // длина пола, мм
  W: number; // ширина пола, мм
  couplingWagons: number; // число вагонов сцепа (1 — одиночный), мм-независимо
  wagonL: number; // длина одного кузова, мм (у сцепа — каждого)
  gapMm: number; // зазор между вагонами сцепа, мм (0 — стык в стык)
  H: number; // высота кузова, мм; у открытого ПС — max(верх груза, высота борта)
  doorW: number; // 0, если дверного проёма нет (открытый ПС)
  doorH: number;
  base: number; // база тележек, мм
  open: boolean; // открытый ПС: платформа (борта) или полувагон (стенки), без крыши и двери
  boardH: number; // высота борта платформы, мм (0 у крытого и у полувагона)
  wallH: number; // высота стенок полувагона, мм (0 у крытого и у платформы)
  openKind?: "platform" | "gondola" | "dumpcar";
  kind: WagonKind; // вид вагона для выбора 3D-модели
}

/** cargoTopMm — верх самого высокого груза, мм (для fallback высоты открытого ПС).
 *  couplingWagons — число вагонов сцепа (длинномер, ЦМ-943 гл. 10).
 *  interWagonGapMm — зазор между грузонесущими вагонами сцепа (v281): пола над
 *  зазором нет, поэтому длина связки = n кузовов + (n−1) зазоров — именно по ней
 *  сервер размещает места. Без учёта зазора пол выходил короче реального, а
 *  места и тележки съезжали относительно вагонов. */
export function wagonGeom(
  w: WagonInfo,
  cargoTopMm =  0,
  couplingWagons =  1,
  interWagonGapMm =  0,
): WagonGeom {
  const boardH = w.board_height_mm ??  0;
  const wallH = w.wall_height_mm ??  0;
  const kind = wagonKind(w);
  const wagons = Math.max(1, Math.min(4, Math.floor(couplingWagons)));
  // зазор неотрицателен по контракту (ge=0); мусор не тянет длину вниз
  const gap = Math.max(0, Math.floor(interWagonGapMm) ||  0);
  // у цистерны и хоппера inner.height часто не опубликован: берём высоту крыши,
  // иначе высоту над УГР минус ходовая часть, иначе типовые 3 м
  const bulkFallback = w.height_roof_mm ?? (w.height_max_mm ? Math.max(1500, w.height_max_mm - 1300) : 3000);
  const isBulk = kind === "tank" || kind === "hopper" || kind === "hopper-dispenser";
  return {
    L: w.inner.length * wagons + gap * (wagons -  1),
    couplingWagons: wagons,
    wagonL: w.inner.length,
    gapMm: gap,
    W: w.inner.width,
    // у платформы высоты кузова нет — fallback по верху груза/борту;
    // у полувагона предел — стенки (inner.height); у цистерны/хоппера — высота крыши
    H: w.inner.height ?? (isBulk ? bulkFallback : Math.max(cargoTopMm, boardH)),
    doorW: w.door?.width ?? 0,
    doorH: w.door?.height ?? 0,
    // база тележек не может быть больше длины кузова: у части хопперов v100
    // (11-740-01, 19-923-01 и др.) паспортная база 8980 мм при длине кузова
    // 8623 мм — тележки оказывались за торцами, и подписи «тележка» выходили
    // за рамку чертежа. Ограничиваем базу длиной кузова
    base: Math.min(w.bogie_wheelbase_mm ?? 10000, w.inner.length),
    open: w.type === "open",
    boardH,
    wallH,
    openKind: w.open_kind,
    kind,
  };
}

/** Описание ограждений для шапки 3D простыми словами: у цистерны и хоппера
 *  дверного проёма нет, у полувагона вместо борта — стенки. */
export function sceneHint(g: WagonGeom): string {
  switch (g.kind) {
    case "reefer": return "рефрижератор/термос: крытый кузов с машинным отделением";
    case "fitting-platform": return "фитинговая платформа: рама с фитинговыми упорами, без бортов";
    case "double-deck-platform": return "двухъярусная платформа: два яруса стоек и балок";
    case "tank": return "цистерна: котёл на раме, дверного проёма нет";
    case "hopper": return "хоппер: кузов с воронками снизу, дверного проёма нет";
    case "hopper-dispenser": return "хоппер-дозатор: кузов с воронками и дозатором снизу";
    default: break;
  }
  if (g.openKind === "gondola") return `полувагон, стенки ${g.wallH} мм — груз лежит между ними`;
  if (g.openKind === "dumpcar") return "думпкар: кузов с откидными бортами";
  if (g.open) return `открытая платформа, борт ${g.boardH} мм — крыши нет`;
  return g.doorW > 0 ? "дверь посередине длинного борта" : "в этом вагоне дверного проёма нет";
}

/** Описание габаритов и ограждений для шапки плана сверху — те же правила,
 *  что в sceneHint; размеры пола подписаны, что есть длина, а что ширина. */
export function planHint(g: WagonGeom): string {
  const floor = `пол ${g.L}×${g.W} мм (длина × ширина)`;
  switch (g.kind) {
    case "reefer": return `${floor} · рефрижератор/термос · машинное отделение в торце`;
    case "fitting-platform": return `${floor} · фитинговые упоры · бортов нет`;
    case "double-deck-platform": return `${floor} · два яруса стоек и балок · бортов нет`;
    case "tank": return `${floor} · котёл цистерны · дверного проёма нет`;
    case "hopper": return `${floor} · воронки снизу · дверного проёма нет`;
    case "hopper-dispenser": return `${floor} · воронки и дозатор снизу · дверного проёма нет`;
    default: break;
  }
  if (g.openKind === "gondola") return `${floor} · стенки ${g.wallH} мм · дверного проёма нет`;
  if (g.openKind === "dumpcar") return `${floor} · откидные борта · дверного проёма нет`;
  if (g.open) return `${floor} · борт ${g.boardH} мм · дверного проёма нет`;
  return g.doorW > 0
    // высота проёма не опубликована — причиной, а не «×0»: ноль выглядел бы фактом
    ? `${floor} · дверь ${doorDimsText(g.doorW, g.doorH || null)} посередине борта`
    : `${floor} · дверного проёма нет`;
}

/** Как показан объёмный вид, словами. Продольного разреза сцена не делает —
 *  она рисует вагон целиком: у крытого стены и крыша полупрозрачные (груз внутри
 *  виден), у открытого ПС крыши нет вовсе. Подпись не обещает скрытую половину
 *  кузова: обещание, которого вид не выполняет, хуже отсутствия обещания
 *  (приёмка зоны «думпкар»). */
export function sceneViewHint(g: WagonGeom): string {
  // ограждения называет шапка вида (sceneHint) — тут не дублируем их словами
  const shown = g.open
    ? "Крыши нет — груз виден сверху, стены и борта показаны полупрозрачными"
    : g.kind === "tank"
      ? "Котёл показан полупрозрачным — груз внутри виден"
      : g.kind === "hopper" || g.kind === "hopper-dispenser"
        ? "Кузов показан полупрозрачным — груз внутри виден"
        : "Стены и крыша показаны полупрозрачными — груз внутри виден";
  return `${shown}. Поверните вид мышью, чтобы посмотреть на вагон с других сторон.`;
}

/** Дверной проём в план-координатах: строго посередине борта по X. */
export function doorRectMm(g: WagonGeom): { x: number; y: number; w: number; h: number } {
  // дверь на стороне DOOR_SIDE=+1: y=W в плане (нижний борт), z=+W/2 в сцене
  return { x: (g.L - g.doorW) / 2, y: g.W, w: g.doorW, h: g.doorH };
}

/** Габариты тележки, мм: длина вдоль вагона × ширина поперёк. */
export const BOGIE_LENGTH_MM = 1800;
export const BOGIE_WIDTH_MM = 2200;

/** Центры тележек по X в план-координатах: у каждого вагона свои две, симметрично
 *  относительно середины своего вагона. У сцепа из n вагонов тележек 2n — иначе на
 *  чертеже связки точек опоры не хватало (рисовались только тележки торцов). */
export function bogieCentersMm(g: WagonGeom): number[] {
  const wagons = Math.max(1, g.couplingWagons);
  // шаг связки — кузов плюс зазор: делить общую длину на число вагонов нельзя,
  // иначе при зазоре тележки съезжают относительно своих вагонов
  const step = g.wagonL + g.gapMm;
  const out: number[] = [];
  for (let i = 0; i < wagons; i++) {
    const start = i * step;
    out.push(start + (g.wagonL - g.base) / 2, start + (g.wagonL + g.base) / 2);
  }
  return out;
}

/** Прямоугольник тележки в план-координатах (центр тележки = точка базы). */
export function bogieRectMm(centerX: number, g: WagonGeom): { x: number; y: number; w: number; h: number } {
  return {
    x: centerX - BOGIE_LENGTH_MM / 2,
    y: g.W / 2 - BOGIE_WIDTH_MM / 2,
    w: BOGIE_LENGTH_MM,
    h: BOGIE_WIDTH_MM,
  };
}

/** План-координаты (мм, от угла) → координаты сцены r3f (м, центр вагона в 0,0,0). */
export function planToScene(g: WagonGeom, x: number, y: number, z: number): [number, number, number] {
  return [(x - g.L / 2) / MM, z / MM, (DOOR_SIDE * (y - g.W / 2)) / MM];
}

export interface PlacedLike {
  x: number;
  y: number;
  z: number;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  kind?: string | null;
}

/** Бокс места груза в сцене: размер [l, h, w] (x, вверх, поперёк) и центр, м. */
export function itemBoxScene(
  g: WagonGeom,
  p: PlacedLike,
): { size: [number, number, number]; position: [number, number, number] } {
  const l = Math.max((p.length ?? 0) / MM, 0.01);
  const w = Math.max((p.width ?? 0) / MM, 0.01);
  const h = Math.max((p.height ?? 0) / MM, 0.01);
  const position = planToScene(g, p.x + (p.length ?? 0) / 2, p.y + (p.width ?? 0) / 2, p.z + (p.height ?? 0) / 2);
  // в r3f ось вверх — Y: размер (l по X, h по Y, w по Z)
  return { size: [l, h, w], position };
}

/** Признак контейнера: форма груза с сервера, иначе — имя типа (cont/контейнер).
 *  Длина не используется: 6-метровый лес/связка/техника — не контейнеры. */
export function isContainer(p: { type_id: string; kind?: string | null }): boolean {
  return p.kind === "container" || /cont|контейн/i.test(p.type_id);
}

/** Рёбра одного бокса: 12 отрезков плоским массивом вершин (x, y, z).
 *  Отдельной функцией — чтобы рёбра всех мест собрать в ОДИН LineSegments:
 *  ребро на каждое место давало лишний вызов отрисовки на каждое место плана. */
export function boxEdgePositions(
  size: [number, number, number],
  position: [number, number, number],
): number[] {
  const [sx, sy, sz] = size;
  const [cx, cy, cz] = position;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  // восемь углов бокса: низ (0..3), верх (4..7)
  const corners: [number, number, number][] = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  // двенадцать рёбер куба: низ, верх и стойки
  const edges: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const out: number[] = [];
  for (const e of edges) {
    out.push(...corners[e[0]], ...corners[e[1]]);
  }
  return out;
}

/** Рёбра всех мест одним массивом вершин: один LineSegments на весь план. */
export function cargoEdgesPositions(g: WagonGeom, items: PlacedLike[]): Float32Array {
  const out: number[] = [];
  for (const p of items) {
    const box = itemBoxScene(g, p);
    out.push(...boxEdgePositions(box.size, box.position));
  }
  return new Float32Array(out);
}

/** Палитра: один цвет = один типоразмер (инвариант продукта). */
const PALETTE = ["#4f83cc", "#cc6a4f", "#63a375", "#b58900", "#8064a2", "#c2447c", "#4fa3a5", "#a8763e"];
export function colorForType(typeId: string): string {
  let h = 0;
  for (let i = 0; i < typeId.length; i++) h = (h * 31 + typeId.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Человеческие названия внутренних кодов формы груза (kind приходит из плана сервера). */
const KIND_LABELS: Record<string, string> = {
  box: "ящик",
  container: "контейнер",
  timber: "лесоматериалы",
  metal: "металлопродукция",
  coil: "рулон стали",
  scrap: "лом металла",
  wheeled: "техника на колёсах",
  tracked: "техника на гусеницах",
  cylinder: "цилиндрический груз",
  rc: "железобетонное изделие",
  long: "длинномерный груз",
  sleeper: "шпалы",
  bulk: "насыпной груз",
};

export function kindLabel(kind?: string | null): string | null {
  if (!kind) return null;
  return KIND_LABELS[kind] ?? kind;
}

/** Подпись типоразмера для легенды простыми словами: вместо кода формы —
 *  название и габариты места из плана (данные не выдумываем — берём из плана).
 *  Род груза берём из кода типа, когда он что-то говорит: у объёмных грузов
 *  (цистерна/хоппер/думпкар) контракт сервера отдаёт kind="box", и слово «ящик»
 *  называло бы камень думпкара ящиком — на одном экране с последовательностью,
 *  которая тот же груз называет родом из кода (приёмка зоны «думпкар»). */
export function typeLabel(p: { type_id: string; kind?: string | null; length?: number | null; width?: number | null; height?: number | null }): string {
  const fromCode = cargoCodeKind(p.type_id);
  const kind = fromCode || (kindLabel(p.kind) ?? (isContainer(p) ? "контейнер" : null));
  const dims = [p.length, p.width, p.height].every((d) => d != null && d > 0)
    ? `${p.length}×${p.width}×${p.height} мм`
    : null;
  if (kind && dims) return `${kind}, ${dims}`;
  if (kind) return kind;
  return p.type_id;
}

/** Легенда цветов словами: один цвет = один тип груза, контейнер всегда
 *  коричневый, жёлтая рамка — выбранное место. */
export const LEGEND_NOTE =
  "Один тип груза — один цвет. Контейнеры всегда коричневые. Жёлтая рамка — место, выбранное в списке погрузки.";

/** Подсказка по управлению сценой: поворот, приближение, выбор места, ярусы.
 *  Слово об опоре — по устройству вагона: у цистерны нижний ярус стоит на дне
 *  котла, у хоппера и думпкара — на дне кузова. Раньше текст был одной
 *  константой с полом и спорил с характеристиками модели о части вагона. */
export function sceneControlsHelp(wagonType?: string, openKind?: string): string {
  const support = supportPrepositional(wagonType, openKind);
  return (
    "Как смотреть сцену: поворот — зажмите левую кнопку мыши и двигайте, приближение — колесо мыши. " +
    "Место выбирается в таблице погрузки или на плане сверху — оно подсвечивается жёлтой рамкой. " +
    `Груз разложен ярусами: нижний ярус стоит на ${support}, каждый следующий — на нижнем.`
  );
}

/** Подпись канваса (aria-label) человекочитаемо: модель, габариты с пояснением
 *  осей и число размещённых мест. */
export function sceneAriaLabel(w: WagonInfo, g: WagonGeom, placedCount: number): string {
  // подпись модели единая с панелями: номер и груз, сырое название с «модели» не нужно
  const name = wagonShortLabel(w.wagon_id, w.name, w.type, w.open_kind);
  const hint = sceneHint(g);
  const hintSentence = hint.charAt(0).toUpperCase() + hint.slice(1);
  // часть вагона называем по его устройству: у цистерны котёл, у хоппера и думпкара
  // кузов — «Пол вагона» там, где пола нет, врало бы скринридеру
  const noun = sizeNoun(w.type, w.open_kind);
  const part = noun === "котёл" ? "Котёл цистерны" : noun === "кузов" ? "Кузов" : "Пол вагона";
  return `Объёмная схема: ${name}. ${part}: длина ${g.L} мм, ширина ${g.W} мм. ` +
    `${hintSentence}. Размещено мест: ${placedCount}.`;
}

/** Оповещение (aria-live) о выбранном месте: номер по порядку погрузки и его
 *  человеческое название. Без выбора — пустая строка, чтобы не тараторить. */
export function highlightAnnouncement(highlightIndex: number | null | undefined, items: (PlacedLike & { type_id: string; index: number })[]): string {
  if (highlightIndex == null) return "";
  const p = items.find((i) => i.index === highlightIndex);
  if (!p) return "";
  return `Выбрано место ${p.index} из ${items.length}: ${typeLabel(p)}`;
}
