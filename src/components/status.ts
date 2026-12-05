// Статусы плана: подписи и классы чипов (§3.1 сервера).
// Сырые коды сервера (PASSED, VIOLATION, L1) пользователю не показываем:
// вместо кода говорим, что проверяли и чем закончилось.
import type { GateStatus, Plan, PlanSource } from "../api/types";
import { chapterText, normRefText } from "./labels";

export const STATUS_LABEL: Record<Plan["result_status"], string> = {
  SUCCESS: "размещено полностью",
  PARTIALLY_PLACED: "размещено частично",
  FAILED: "отказ",
  NEEDS_DATA: "нужны данные",
  NO_PLAN: "план не построен",
};

/** Статус плана словами для шапки панелей: сырые коды ResultStatus не показываем. */
export function resultStatusText(status: Plan["result_status"]): string {
  // все значения ResultStatus закрыты — ветка default не нужна
  switch (status) {
    case "SUCCESS": return "План полностью размещён — весь груз вошёл";
    case "PARTIALLY_PLACED": return "Размещена часть груза — остальное не поместилось (причины — в списке «Не вошло»)";
    case "FAILED": return "Расчёт не удался — причины отказа в строке статуса ниже";
    case "NEEDS_DATA": return "Требуются дополнительные данные для расчёта — дополните заявку";
    case "NO_PLAN": return "План не построен";
    // статус вне контракта (сервер добавит новый): фраза вместо undefined в шапке
    default: return STATUS_LABEL[status] ?? "статус плана не расшифрован";
  }
}

/** Статус гейта (проверки) человеческими словами: сырые PASSED/FAILED не показываем. */
export const GATE_STATUS_LABEL: Record<GateStatus, string> = {
  PASSED: "пройдена",
  FAILED: "не пройдена",
  NOT_CHECKED: "не проводилась",
  NOT_APPLICABLE: "не применялась",
};

/** Статус нормативной проверки: сырые коды PASSED/VIOLATION/... пользователю не показываем. */
export const NORMS_STATUS_LABEL: Record<Plan["norms"]["norms_status"], string> = {
  PASSED: "пройдена",
  VIOLATION: "не пройдена — есть нарушения правил",
  INSUFFICIENT_DATA: "не проведена — не хватает данных",
  NOT_CHECKED: "не проводилась",
  ERROR: "ошибка при проверке",
};

/** Статус отдельной проверки из norms.checks — тоже словами. */
export const CHECK_STATUS_LABEL: Record<string, string> = {
  PASSED: "пройдена",
  OK: "пройдена",
  FAILED: "не пройдена",
  VIOLATION: "нарушение",
  NOT_CHECKED: "не проводилась",
  NOT_APPLICABLE: "не применялась",
  // INSUFFICIENT_DATA приходит и как статус гейта — подпись та же, что у норм
  INSUFFICIENT_DATA: "не проведена — не хватает данных",
};

/** Статусы проверок, приходящие русским текстом с пометками и сокращениями:
 *  «НЕ ПРИМЕНИМО (ЦМ-943 гл. 11, ADR-018)», «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА».
 *  Сравниваем по части до скобки: уточнение в скобках — не часть статуса. */
const CHECK_STATUS_PROSE: Record<string, string> = {
  "проверено": "проверена",
  "не применимо": "не применялась",
  // нормативное значение не опубликовано в первоисточнике — причина, а не код
  "требуется из первоисточника": "не проведена — нормативное значение не опубликовано",
  // нормы устойчивости (norms/stability.py): ТУ требует расчёта устройств с
  // дополнительными нагрузками — условие отчёта, а не пробел данных
  "требуется расчёт устройств": "требуется расчёт устройств с дополнительными нагрузками",
};

/** Статус отдельной проверки словами: коды контракта — из словаря, русский текст
 *  сервера с сокращениями и пометками происхождения — человекочитаемой фразой,
 *  неизвестное — общим словом (точное значение остаётся в подсказке строки). */
export function checkStatusText(status?: string | null): string {
  if (status == null || status === "") return "статус не передан";
  const known = CHECK_STATUS_LABEL[status];
  if (known) return known;
  const head = status.split("(")[0].trim().toLowerCase();
  if (CHECK_STATUS_PROSE[head]) return CHECK_STATUS_PROSE[head];
  // новый статус вне контракта: машинный код не показываем сырым, а русский
  // текст без пометок остаётся как пришёл — факт не выдумываем
  const text = normRefText(status);
  return text && !looksLikeCode(text) ? text : "статус не расшифрован";
}

/** Точное значение статуса для подсказки: подсказка — доступное имя элемента,
 *  поэтому начинается словами, а код сервера идёт в конце для сверки. */
export function checkStatusHint(status?: string | null): string | undefined {
  if (status == null || status === "") return undefined;
  const text = checkStatusText(status);
  // статус контракта уже расшифрован в тексте строки — дублировать нечего
  if (CHECK_STATUS_LABEL[status]) return undefined;
  return `${text}; точное значение сервера: ${status}`;
}

/** Вид схемы размещения из гейта норм. */
export const COMPLIANCE_LABEL: Record<Plan["norms"]["compliance_status"], string> = {
  TYPICAL_SCHEME: "типовая схема",
  NON_TYPICAL: "нетиповая схема",
  NOT_CHECKED: "не проверялось",
};

/** Названия гейтов человеческим языком вместо «гейт 1/2». */
export const GATE_NAME = {
  gate1: "размещение и нагрузки",
  gate2: "крепление и проход к двери",
} as const;

export type GateKey = keyof typeof GATE_NAME;

/** Откуда взялся план: сырые коды источника (CATALOG/L1/L1+L2) — словами. */
export const PLAN_SOURCE_LABEL: Record<PlanSource, string> = {
  CATALOG: "типовая схема из каталога",
  L1: "рассчитано решателем",
  "L1+L2": "рассчитано решателем с дорешиванием",
};

/** Известные имена проверок из гейта норм → человекочитаемые названия.
 *  Неизвестное имя показываем как есть — сервер мог добавить проверку раньше панели. */
export const CHECK_NAME_TEXT: Record<string, string> = {
  gate1: GATE_NAME.gate1,
  // имена из engine/orchestrator (NO_PLAN и отказ матрицы «груз → вагон»): без
  // подписи строка выходила общей фразой и эксперт не видел причину
  no_plan: "план не построен: солвер не дал раскладку",
  cargo_not_allowed_in_wagon: "груз не допускается в этот вагон (матрица «груз → вагон»)",
  ct_height_above_rail:
    "высота центра тяжести вагона с грузом над уровнем головки рельса",
  // коды правил применимости (server/norms/applicability.py): сервер отдаёт их
  // как имена проверок гейта — без словаря на экран попадали «GAP» и «CT_HEIGHT»
  CT_LONG: "продольное смещение центра тяжести (таблица 10)",
  CT_LAT: "поперечное смещение центра тяжести (таблица 11)",
  CT_HEIGHT: "высота центра тяжести над уровнем головки рельса (не выше 2300 мм)",
  // «стенками» было неверно для открытого ПС: у платформы и полувагона груз
  // ограничивают борта и стенки — правило общее для крытого и открытого вагона
  GAP: "зазоры между грузом и бортами (стенками) вагона (в сумме не более 200 мм)",
  BOGIE_DIFF: "разность нагрузок на тележки (не более 10 т)",
  FORKLIFT: "нагрузка от колёс погрузчика (18/22 кН, ГОСТ 22235-2023)",
  // коды нарушений открытого ПС и устойчивости (server/norms/open_ps.py,
  // engine/orchestrator.py): без словаря строка выходила общей фразой
  УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8: "запас поперечной устойчивости (коэффициент не ниже 0,8)",
  МАССА_МЕСТА_ПРЕВЫШЕНА: "масса одного места (не выше нормы главы 5)",
  МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА: "масса груза на платформе (не выше грузоподъёмности)",
  НАВЕТРЕННАЯ_ПОВЕРХНОСТЬ_ПРЕВЫШЕНА: "наветренная поверхность груза",
  // думпкар: таблица 18 главы 10 покрывает только полувагон и платформу —
  // коэффициент ветровой нагрузки для него взять неоткуда, и каждый план
  // думкара получает эти две проверки без подписи (приёмка зоны «думпкар»)
  КОЭФФИЦИЕНТ_ВЕТРА_НЕ_ИЗ_ПЕРВОИСТОЧНИКА:
    "коэффициент ветровой нагрузки для запаса устойчивости (таблица 18 главы 10)",
  БОРТ_НЕ_РАЗМЕЧЕН:
    "высота борта для учёта ветра на груз, выступающий над бортами",
  ЗАЗОР_ТРЕБУЕТ_КРЕПЛЕНИЯ: "зазор, который требует крепления",
  НЕТ_ТОЧЕК_ПРИВЯЗКИ: "точки привязки на вагоне",
  // норма наполнения цистерны (server/norms/tanks.py, v498): заметка о
  // непроверенной степени наполнения приходит на каждый план цистерны — без
  // подписи строка выходила общей фразой без имени нормы
  НАПОЛНЕНИЕ_ЦИСТЕРНЫ_НЕ_ПРОВЕРЕНО:
    "степень наполнения котла и предел перелива (пункты 3.2.11–3.2.13)",
};

/** Чип статуса словами: человеческая подпись на виду, сырой код — в подсказке.
 *  Значение вне словаря (сервер добавит новое) — честная фраза, не «undefined». */
export function statusChip(labels: Record<string, string>, status: string): { text: string; title: string } {
  return {
    text: labels[status] ?? "статус вне известного перечня — подробности в аудите плана",
    title: status,
  };
}

/** Подпись источника плана; неизвестный код — общим словом, не сырым значением. */
export function planSourceLabel(source?: string): string {
  if (!source) return "источник не указан";
  return PLAN_SOURCE_LABEL[source as PlanSource] ?? "источник не расшифрован";
}

/** Подсказка источника плана: слова сначала, код сервера — в конце для сверки. */
export function planSourceHint(source?: string): string | undefined {
  if (!source) return undefined;
  return `источник плана: ${planSourceLabel(source)}; код сервера: ${source}`;
}

/** Название проверки из гейта норм: известное — человекочитаемо, новое — как есть. */
export function checkNameText(name?: string): string {
  if (!name) return "проверка без названия";
  return CHECK_NAME_TEXT[name] ?? name;
}

/** Похоже на машинный идентификатор: «ct_height_above_rail», «УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8».
 *  Человеческое название («Опора») таким не считаем — его не перекрываем. */
function looksLikeCode(name: string): boolean {
  return name.includes("_") || /^[a-z0-9-]+$/.test(name);
}

/** Подпись проверки для экрана: главы ТУ — словами, известные имена — из словаря,
 *  машинный код — общим названием (точный код остаётся в подсказке), имя без
 *  значения — подставляемым текстом. Иначе в списке проверок появлялись
 *  «ct_height_above_rail» и «УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8». */
export function checkLabel(name?: string, fallback = "проверка правил перевозки"): string {
  if (!name || name === "") return fallback;
  if (/^ГЛАВА_/.test(name)) return chapterText(name);
  if (CHECK_NAME_TEXT[name]) return CHECK_NAME_TEXT[name];
  return looksLikeCode(name) ? fallback : name;
}

export function chipClass(status: Plan["result_status"]): string {
  switch (status) {
    case "SUCCESS": return "ok";
    case "PARTIALLY_PLACED": return "warn";
    case "FAILED": case "NO_PLAN": return "bad";
    case "NEEDS_DATA": return "info";
    // код статуса вне контракта (сервер добавит новый) — нейтральный чип, не «undefined»
    default: return "warn";
  }
}