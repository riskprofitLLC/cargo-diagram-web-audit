// Подписи видов («3D» и «План сверху»): общая часть о размерах.
/** Слово о габаритах в подписях видов: у цистерны это котло, у хоппера и думпкара —
 *  кузов; пола там нет вовсе. Характеристики той же модели называют именно так,
 *  и два блока одного экрана не должны спорить о части вагона.
 *  Крытый вагон и открытый ПС с местами остаются с «полом» — он там есть. */
export function sizeNoun(wagonType?: string, openKind?: string): string | null {
  // имятельный падеж: слово встаёт на место «пол» в подписи («котёл 10774×3000 мм»)
  if (wagonType === "tank") return "котёл";
  if (wagonType === "hopper" || openKind === "dumpcar") return "кузов";
  return null;
}

/** Пояснение единиц под видом: слово о габаритах — из характеристик той же
 *  модели. Рядом с подписью «котёл 11200×3200 мм» пояснение звало их полом —
 *  два блока одного экрана спорили о части вагона. */
export function unitsHint(wagonType?: string, openKind?: string): string {
  const noun = sizeNoun(wagonType, openKind) ?? "пол";
  return (
    "Все размеры — в миллиметрах (мм). База — расстояние между тележками вагона, " +
    `${noun} — полезные длина и ширина для груза.`
  );
}

/** Слово об опоре в родительном падеже: колонка «высота от …» и подписи на
 *  бумаге. У цистерны опора — дно котла, у хоппера и думпкара — дно кузова:
 *  «от пола» там, где панель сама называет «пола нет», спорит с собой. */
export function floorNoun(wagonType?: string, openKind?: string): string {
  if (wagonType === "tank") return "дна котла";
  if (wagonType === "hopper" || openKind === "dumpcar") return "дна кузова";
  return "пола";
}

/** Слово об опоре в предложном падеже: «нижний ярус стоит на …». У цистерны
 *  опора — дно котла, у хоппера и думпкара — дно кузова: подсказка сцены звала
 *  её полом там, где панель сама называет «пола нет». */
export function supportPrepositional(wagonType?: string, openKind?: string): string {
  if (wagonType === "tank") return "дне котла";
  if (wagonType === "hopper" || openKind === "dumpcar") return "дне кузова";
  return "полу";
}

/** Подпись вида с правильным словом о габаритах: заменяем «пол» на слово рода
 *  вагона там, где пола нет. Остальной текст подписи не трогаем. */
export function hintWithSizeNoun(
  hint: string,
  wagonType?: string,
  openKind?: string,
): string {
  const noun = sizeNoun(wagonType, openKind);
  if (!noun) return hint;
  // заменяем только первое слово «пол» как отдельное слово
  return hint.replace(/(^|\s)пол(\s)/u, `$1${noun}$2`);
}

/** Высота борта не опубликована: подписи видов печатали «борт  0 мм» — ноль
 *  выглядел фактом. Заменяем на причину, ту же что в характеристиках модели. */
export function hintWithoutZeroBoard(hint: string): string {
  return hint.replace(/борт\s*0\s*мм/u, "высота борта не опубликована");
}
