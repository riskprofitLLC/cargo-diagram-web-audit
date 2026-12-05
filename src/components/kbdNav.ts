// Общая клавиатурная навигация по списку: план сверху и последовательность
// погрузки держат одну остановку Tab, а места перебираются стрелками —
// иначе обход плана из сотен мест невозможен с клавиатуры.

/** Следующая позиция списка для клавиши навигации.
 *  current < 0 — фокус только что вошёл, шаг идёт с начала.
 *  null — клавиша не управляет обходом. */
export function listKeyStep(key: string, count: number, current: number): number | null {
  if (count === 0) return null;
  const last = count - 1;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return current >= last ? 0 : current + 1;
    case "ArrowLeft":
    case "ArrowUp":
      return current <= 0 ? last : current - 1;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}