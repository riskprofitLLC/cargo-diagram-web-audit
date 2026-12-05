// Типы клиента — зеркало контрактов сервера (schemas/models.py, ADR-003/015/016)
export type GoalMode = "fit_all" | "max_fit";

// Оси статусов (ADR-003) — зеркало серверных enum
export type ResultStatus = "SUCCESS" | "PARTIALLY_PLACED" | "FAILED" | "NEEDS_DATA" | "NO_PLAN";
export type SolverStatus = "OPTIMAL" | "FEASIBLE" | "INFEASIBLE" | "UNKNOWN" | "TIMEOUT" | "NOT_APPLICABLE";
export type GateStatus = "PASSED" | "FAILED" | "NOT_CHECKED" | "NOT_APPLICABLE";
export type NormsStatus = "PASSED" | "VIOLATION" | "INSUFFICIENT_DATA" | "NOT_CHECKED" | "ERROR";
export type ComplianceStatus = "TYPICAL_SCHEME" | "NON_TYPICAL" | "NOT_CHECKED";
export type PlanSource = "CATALOG" | "L1" | "L1+L2";

export interface CargoItem {
  type_id: string;
  length: number; // мм, ось X (вдоль вагона)
  width: number;  // мм, ось Y
  height: number; // мм, ось Z
  mass: number;   // кг
  quantity: number;
  stackable: boolean;
  // транспортный пакет (схема typical-2, задача 1.7)
  is_package?: boolean;
  // форма груза (v2-B3): box — тарно-штучный ящик, container — контейнер
  // (штабелирование только на угловых фитингах, engine/containers.py),
  // timber — лесоматериалы штабелем (ЦМ-943 гл. 2, norms/timber.py),
  // metal — металлопродукция (ЦМ-943 гл. 3, norms/metal.py),
  // coil — рулоны стали (гл. 3 §15.1, norms/coils.py),
  // scrap — лом черных металлов (гл. 3 §17, norms/scrap.py),
  // wheeled — техника на колёсном ходу (гл. 7, norms/wheeled.py),
  // tracked — техника на гусеничном ходу (гл. 8, norms/tracked.py),
  // cylinder — грузы цилиндрической формы (гл. 6, norms/cylinders.py),
  // rc — железобетонные изделия (гл. 4, norms/rc.py),
  // long — длинномерные грузы и сцепы (гл. 10, norms/long_cargo.py),
  // sleeper — шпалы (гл. 2 §3.1.1, norms/timber.py)
  // формы груза — ровно как валидатор kind сервера (schemas/models.py): налив и
  // насыпь формами не являются, это категории (liquid/bulk/dumpcar), их род
  // сервер узнаёт по category, а форму места всегда отдаёт box
  // формы груза — ровно как валидатор kind сервера (schemas/models.py): насыпь
  // (bulk) снова форма контракта (v369 — под неё работает норма объёма кузова),
  // налив остаётся категорией liquid, его род сервер узнаёт по category
  kind?: "box" | "container" | "timber" | "metal" | "coil" | "scrap"
       | "wheeled" | "tracked" | "cylinder" | "rc" | "long" | "sleeper"
       | "bulk";
  // категория груза для матрицы «груз→вагон» (precheck, S1)
  category?: string;
  // для metal: форма металлопродукции — bundle (связка/штабель) или sheet (пачка листов)
  metal_form?: "bundle" | "sheet";
  // kind-поля v183 (контракт сервера, аудиты v99/v104)
  profile_mm?: number | null;
  oiled?: boolean | null;
  wheel_type?: string | null;
  has_brakes?: boolean | null;
  wheel_diameter_mm?: number | null;
  wheel_load_t?: number | null;
  has_ridges?: boolean | null;
  // v305: единица стоит над сцеплением — норма §1.2 гл.  7 применяет усиленный
  // предел зазора между единицами техники; без поля норма молча считает по
  // слабому пределу, и ведомость крепления выходит заниженной
  over_coupling?: boolean | null;
  // v369: плотность насыпного груза, кг/м³ — по ней норма считает массу от
  // объёма кузова (norms/bulk.py); без плотности норма не применяется
  density_kg_m3?: number | null;
  // v99/v305: ширина обода колеса — норма §1.4 гл.  7 выбирает число продольных
  // подкладок по ней; без поля норма берёт самый узкий обод и минимум подкладок
  rim_width_mm?: number | null;
  // v99: толщина листа/плиты — норма §4.1.3 гл.  3 добавляет подкладки под пачку
  // только для листов толще  10 мм; без поля норма всегда считает лист тонким
  thickness_mm?: number | null;
  track_width_mm?: number | null;
  machine_type?: string | null;
  max_load_on_top: number | null;
  // только повороты, которые знает ядро boxstacks; остальное — явная ошибка 422
  allowed_orientations?: string[];
  // v89: атрибуты груза, которые читает сервер (нормы): без них правило не сработает
  iced?: boolean;               // обледеневшие лесоматериалы (§2.1.5)
  fresh_bark?: boolean;         // свежеокоренные (§2.1.5)
  diameter_mm?: number | null;  // наружный диаметр (рулоны §15.1, цилиндры гл. 6)
  ct_height_mm?: number | null; // высота ЦТ груза (гл. 6/7/8)
  unit_protrusion_mm?: number | null;      // выход единицы из связки (гл. 3 §2.1)
  support_longitudinal_mm?: number | null; // опорная длина техники (гл. 7/8)
  support_transverse_mm?: number | null;   // опорная ширина техники (гл. 7/8)
  // v117: шапка леса (гл. 2) — основание, вершина и высота пачки
  cap_base_width_mm?: number | null;  // ширина основания, мм
  cap_top_width_mm?: number | null;   // ширина вершины, мм
  cap_height_mm?: number | null;      // высота пачки, мм
}

export interface CouplingParams {
  wagons: number;                 // грузонесущих вагонов
  /** Зазор между грузонесущими вагонами сцепа, мм: пола под грузом над зазором
   *  нет — место над ним не ставится (v281; сервер принимает, панель молчала). */
  inter_wagon_gap_mm?: number;
  support: "one" | "two";         // опора на один/два вагона
  cover_platforms: number;
  shared_cover?: boolean;
  intermediate_platform?: boolean;
  turntable?: "fixed" | "movable" | null;
  scheme?: "single" | "two" | "intermediate";
  l_tpr_mm?: number;
  ct_shift_mm?: number | null;
  coupling_height_diff_mm?: number | null;
  sign_present?: boolean | null;
  levers_tied?: boolean | null;
  flush_to_board?: boolean; // груз вплотную к торцевому борту
}

export interface CalcRequest {
  wagon_id: string;
  items: CargoItem[];
  goal: GoalMode;
  // count | mass | volume (ADR-002); сервер использует значение по умолчанию "count"
  completeness_field?: string;
  seed?: number;
  time_limit_s: number;
  coupling?: CouplingParams | null; // сцеп для длинномеров (ЦМ-943 гл. 10)
  // год постройки вагона (сид-данные клиента): нужен для проверки срока службы
  wagon_build_year?: number;
  /** ЦМ-943 гл. 12: укладка груза ВНУТРИ универсального контейнера (v23) */
  container_id?: string;
}

export interface MultiWagonResult {
  wagon_id: string;
  total_wagons: number;
  estimated_min: number;
  plans: Plan[];
  unplaced: UnplacedItem[];
  all_placed: boolean;
}

export interface PlacedItem {
  type_id: string;
  index: number; // порядковый номер погрузки (от торцов к двери)
  x: number; y: number; z: number;
  orientation: string;
  kind?: string | null; // форма груза (box/container/...): контейнер рисуется иначе
  length?: number | null; width?: number | null; height?: number | null; // ADR-016
  mass?: number | null;
  // флаги груза из плана (K8): перепроверка не зависит от справочника
  stackable?: boolean;
  max_load_on_top?: number | null;
}

export interface UnplacedItem {
  type_id: string;
  quantity: number;
  /** Причина словами сервера; мультивагонный расчёт (/v1/calc/multi) её не
   *  называет — поле может отсутствовать. */
  reason?: string | null;
}

/** v158/v159: остаток «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА» (реестр passport_gaps.json). */
export interface PassportGap {
  model: string;
  fields: string[];
  requirement: string;
  searched: string;
  task: string;
  /** v87: дата последней проверки источника метки (ISO-дата) из реестра; если реестр не несёт — поле отсутствует. */
  checked?: string | null;
}
export interface PassportGapsResponse {
  total: number;
  by_field: Record<string, number>;
  gaps: PassportGap[];
  filtered: boolean;
}

/** v174: машинный отчёт состояния каталога (/v1/catalog/state). */
export interface CatalogState {
  total: number;
  by_type: Record<string, number>;
  /** Раскладка открытого парка по родам (platform/gondola/dumpcar): без неё
   *  206 открытых моделей выглядели одним числом «open». */
  by_open_kind?: Record<string, number>;
  second_source_covered: number;
  second_source_total: number;
  years_known: number;
  production_status: Record<string, number>;
  gaps_total: number;
}
export interface FailureReason {
  code: string;
  objects: string[];
  value?: number | null;
  /** v298: причина отказа словами (пробел данных модели и т.п.) — код отвечает
   *  ЧТО не так, это поле — ПОЧЕМУ именно так. */
  reason?: string | null;
}

export interface Plan {
  plan_id: string;
  wagon_id: string;
  coupling_wagons?: number; // число вагонов сцепа (длинномер, ЦМ-943 гл. 10)
  placed: PlacedItem[];
  unplaced: UnplacedItem[];
  fastening: { means: Record<string, unknown>[]; sequence_ok: boolean; tie_points_ok: boolean };
  norms: { norms_status: NormsStatus; compliance_status: ComplianceStatus; checks: Record<string, unknown>[] };
  result_status: ResultStatus;
  solver_status: SolverStatus;
  plan_source: PlanSource;
  gate1_status: GateStatus;
  gate2_status: GateStatus;
  failure_reason: FailureReason[];
  /** рекомендации, не блокирующие выдачу плана (срок службы и подобные) */
  warnings?: FailureReason[];
  versions: Record<string, unknown>;
}

export interface WagonInfo {
  wagon_id: string;
  name?: string;  // полное название модели, например «Крытый вагон модели 11-217»
  type?: string;  // тип ПС: covered / open (платформа) / gondola / tank / hopper / dumpcar
  inner: { length: number; width: number; height?: number }; // height отсутствует у открытого ПС (платформы)
  // высота проёма может быть не опубликована в паспорте (null) — панель называет причину, а не «null»
  door?: { width: number; height: number | null; position: string }; // дверного проёма нет у открытого ПС
  floor_height_urg?: number;  // высота пола над УГР, мм (платформы)
  payload_t: number;
  tare_t?: number;            // Optional: у моделей без опубликованной паспортной тары поле пустое
  tare_ct_mm?: number;        // высота ЦТ порожнего вагона над УГР, мм
  bogie_wheelbase_mm?: number | null;
  /** Длина по раме/концевым балкам, мм (v73): её читают нормы гл. 2/3/8 при
   *  проверке выхода груза за концевую балку. */
  frame_length_mm?: number | null;
  board_height_mm?: number;   // высота борта платформы, мм
  wall_height_mm?: number;    // высота стенок полувагона, мм (v3)
  // открытый ПС: platform — платформа, gondola — полувагон, dumpcar — думпкар (вагон-самосвал)
  open_kind?: "platform" | "gondola" | "dumpcar";
  side_boards?: boolean; // есть ли боковые борта (false — только торцовые)
  tank?: boolean;            // цистерна: груз — жидкость с уровнем налива (v9)
  tank_volume_m3?: number;   // объём котла цистерны, м³ (v9)
  hopper?: boolean;          // хоппер: груз насыпной в бункерах (v10)
  hopper_volume_m3?: number; // объём кузова хоппера, м³ (v10)
  insulated?: boolean;      // изотермический вагон-термос (v11)
  reefer?: boolean;         // автономный рефрижераторный вагон (АРВ)
  wheels?: number;           // число колёс (4-осный — 8, 8-осный — 16)
  loading_gauge?: string;     // габарит погрузки, например «0-ВМ»
  max_stack_tiers?: number;   // макс. ярусов груза (у платформы — 1)
  // срок службы и статус выпуска (v18, v29)
  service_life_years?: number;
  production_status?: "in_production" | "discontinued" | "unknown";
  production_since?: number;
  production_until?: number;
  // промышленный/узкоколейный ПС — не магистральная сеть 1520 мм (v35)
  industrial?: boolean;
  // осевая нагрузка (v38)
  axle_load_t?: number;
  // число осей модели по паспорту (живой контракт /v1/catalog/models)
  axles?: number;
  // точный объём кузова из паспорта/каталога (v40)
  body_volume_m3?: number;
  // конструктивные данные хоппера (v35)
  bunker_angle_deg?: number;
  discharge_hatches?: number;
  loading_hatches?: number;
  // запрещённые зоны (выступы/зоны, куда нельзя ставить груз)
  forbidden_zones?: Array<{ x: number; y: number; width: number; height: number; type: string }>;
  // увязочные устройства
  tie_down_devices?: Array<{ type: string; position: { x: number; y: number }; capacity_t?: number }>;
  // несущая способность элементов кузова (СМГС Прил. 3, табл. 16-18)
  body_capacity?: Array<{ element: string; capacity_t: number }>;
  // точки, к которым крепить НЕ допускается (СМГС Прил. 3, п. 9.6)
  forbidden_tie_points?: string[];
  // высота крыши / макс. высота от УГР (v46)
  height_roof_mm?: number;
  height_max_mm?: number;
  // нормативный предел тары: оси × осевая нагрузка − грузоподъёмность (v38)
  tare_t_max_derived?: number;
  // источник данных
  source?: string;
  source_note?: string;
}

export interface SchemeInfo { scheme_id: string; name: string; applicability: Record<string, unknown>; source: string; }
export interface JobInfo { job_id: string; job_state: string; plan?: Plan; plan_id?: string; error?: string }

// --- единый каталог (v20): вагоны в эксплуатации ↔ номенклатура грузов ---
export interface CargoCategory {
  category: string;
  name: string;
  chapter: string;
  items: number;
}

export interface CatalogWagon {
  wagon_id: string;
  type?: string;
  // цистерна и её котёл: объём принадлежит котлу, а не кузову — как у хоппера
  tank?: boolean;
  tank_volume_m3?: number;
  // автономный рефрижераторный вагон (АРВ)
  reefer?: boolean;
  // открытый ПС: platform — платформа, gondola — полувагон, dumpcar — думпкар (вагон-самосвал)
  open_kind?: "platform" | "gondola" | "dumpcar";
  insulated?: boolean;
  hopper?: boolean;
  payload_t?: number;
  inner_mm?: { length: number; width: number; height?: number };
  hopper_volume_m3?: number;
  service_life_years?: number;
  production_status?: string;
  cargo_categories: CargoCategory[];
}

export interface Catalog {
  doc: string;
  updated: string;
  gauge_mm: number;
  wagons: CatalogWagon[];
}

// --- типы для ответов API ---
export interface ManifestRow {
  "средство": string;
  // сервер оставляет эти поля пустыми, когда средство крепления не размечено:
  // панель рисует прочерк, поэтому контракт допускает null наравне со строкой
  "сечение_мм": string | null;
  "длина_мм": number | null;
  "количество": number | null;
  "усилие_тс": number | null;
  "гвозди": string | null;
  "проволока_мм": number | null;
  "места": string;
  "нормпункт": string;
}

export interface ManifestResponse {
  plan_id: string;
  wagon_id: string;
  result_status: string;
  gate1: string;
  gate2: string;
  norms: string;
  hardware_mass_kg: number;
  means: ManifestRow[];
  sequence: number[];
}

export interface CompareResponse {
  cargo_summary: {
    positions: number;
    total_mass_t: number;
  };
  compared: number;
  rows: CompareRow[];
  best: string | null;
}

export interface CompareRow {
  wagon_id: string;
  wagons_needed: number;
  payload_utilization: number;
  hardware_mass_kg: number;
  hardware_mass_total_t: number;
  tie_points_available: boolean;
  service_life_years?: number;
  production_status?: string;
}

export interface RecommendResponse {
  cargo_summary: {
    positions: number;
    total_mass_t: number;
    categories: string[];
  };
  wagons: WagonOption[];
  recommended_wagon_id: string | null;
  fastening: {
    means: FasteningMean[];
    hardware_mass_kg: number;
    payload_with_hardware_t: number;
    tie_points_available: boolean;
    alternatives: string[];
    door_guard_needed: boolean;
  } | null;
  loading: {
    mechanized_loading_needed: boolean;
    reasons: string[];
    loader_wheel_load_kn_options: number[];
    loader_norm: string;
    basis: string;
  };
  mode: string;
  warnings?: string[];
}

export interface WagonOption {
  wagon_id: string;
  name?: string;
  wagons_needed: number;
  payload_utilization: number;
  norm_chapters: string[];
  service_life_years?: number | null;
  production_status?: string;
  production_since?: number | null;
  industrial?: boolean;
  payload_t?: number;
  body_volume_m3?: number;
  note?: string | null;
}

export interface FasteningMean {
  type?: string;
  section_mm?: (number | null)[];
  length_mm?: number | null;
  count?: number | null;
  required_force_t?: number | null;
  nails?: (number | null)[];
  wire_diameter_mm?: number | null;
  norm_point?: string;
}

/** v-экспертиза §11: одна строка отчёта сверки редакций нормативов. */
export interface RevisionItem {
  file: string;
  ok: boolean;
  note: string;
}

/** Ответ /v1/norms/revisions: факт прогона сверки редакций + редакции документов. */
export interface RevisionsResponse {
  report: { ok: boolean; date?: string; items?: RevisionItem[] };
  documents: Record<string, string>;
}

export interface NormsForWagonResponse {
  wagon_id: string;
  kind: string;
  applicable_chapters: string[];
  fastening_scheme: FasteningScheme | null;
  service_life_years?: number;
  production_status?: string;
  withdrawal_estimate?: WithdrawalEstimate | null;
  norms_modules: string[];
}

export interface FasteningScheme {
  scheme_id: string;
  name: string;
  applicability: Record<string, unknown>;
  source: string;
}

export interface WithdrawalEstimate {
  service_life_years: number;
  production_status?: string;
  note?: string;
  normal_year?: number;
  extended_year?: number;
}
