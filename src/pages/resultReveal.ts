// Z1 приёмки: на телефонной ширине экран результата скроллится внутри .app-main,
// и вердикт уезжает под форму на тысячи пикселей — пользователь листал её вручную.
// После успешного расчёта доводим вердикт до пользователя сами: прокрутка области
// к нему и фокус на нём. На широкой ширине вердикт над сгибом — там ничего не
// делаем, поведение не меняется.

/** Ширина, ниже которой экрана считаем телефонным (совпадает с @media 860px). */
export const NARROW_VIEWPORT_PX = 860;

/** Пользователь попросил отключить плавную анимацию — прокрутка без неё. */
export function prefersReducedMotion(win: Window = window): boolean {
  return typeof win.matchMedia === "function" && win.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Телефонная ширина: результат живёт во внутренней прокрутке области. */
export function isNarrowViewport(win: Window = window): boolean {
  return win.innerWidth <= NARROW_VIEWPORT_PX;
}

/** Блок вердикта внутри области результата. */
export function verdictOf(scope: ParentNode | null | undefined): HTMLElement | null {
  if (!scope) return null;
  return scope.querySelector<HTMLElement>(".verdict");
}

/** Довести вердикт до пользователя. true — доведение выполнено.
 *  narrow задают тесты и вызывающий код: на широкой ширине возвращаем false,
 *  не трогая ни прокрутку, ни фокус. */
export function revealVerdict(
  scope: ParentNode | null | undefined,
  narrow: boolean = isNarrowViewport(),
): boolean {
  if (!narrow) return false;
  const verdict = verdictOf(scope);
  if (!verdict) return false;
  // плавная прокрутка только когда её не отключили в настройках системы
  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  verdict.scrollIntoView?.({ behavior, block: "start" });
  // фокус на вердикте — чтобы его зачитал скринридер и с него продолжала
  // клавиатура; в порядок табуляции элемент не добавляем (tabindex="-1"),
  // а свою позицию прокрутки уже выставили выше
  if (!verdict.hasAttribute("tabindex")) verdict.setAttribute("tabindex", "-1");
  verdict.focus({ preventScroll: true });
  return true;
}