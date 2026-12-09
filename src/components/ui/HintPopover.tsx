// Пояснение по запросу: кнопка «?» и поповер; hover/focus с задержкой ~300 мс,
// клик переключает (для касания), Escape закрывает.
import { useEffect, useId, useRef, useState } from "react";

const OPEN_DELAY_MS = 300;

export function HintPopover({ text, label = "пояснение" }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const popId = useId();
  const timer = useRef<number | null>(null);

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };
  // hover/focus открывают с задержкой, чтобы поповер не мигал при пробеге курсора
  const openSoon = () => {
    clearTimer();
    timer.current = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);
  };
  const close = () => {
    clearTimer();
    setOpen(false);
  };

  useEffect(() => () => clearTimer(), []);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <span className={`hint-wrap${open ? " open" : ""}`} onMouseEnter={openSoon} onMouseLeave={close}>
      <button type="button" className="hint-btn" aria-label={label} aria-expanded={open}
        aria-describedby={open ? popId : undefined}
        onClick={() => setOpen((o) => !o)} onFocus={openSoon} onBlur={close}>?</button>
      {/* закрытый поповер скрыт от скринридера — текст зачитывается только по запросу */}
      <span id={popId} className="hint-pop" role="tooltip" aria-hidden={!open}>{text}</span>
    </span>
  );
}
