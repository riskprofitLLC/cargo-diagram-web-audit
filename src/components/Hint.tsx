// Всплывающее пояснение к полю: краткий заголовок + кнопка «?» (клик — на телефоне,
// hover/focus — на десктопе). Текст показывается в поповере рядом с заголовком.
// Escape — закрыть подсказку.
import { useState, useEffect, useId } from "react";

export function Hint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const popId = useId();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <span className={`hint-wrap${open ? " open" : ""}`}>
      <button type="button" className="hint-btn" aria-label="пояснение" aria-expanded={open}
        aria-describedby={open ? popId : undefined}
        onClick={() => setOpen((o) => !o)} onBlur={() => setOpen(false)}>?</button>
      {/* закрытый поповер скрыт от скринридера — текст зачитывается только по запросу */}
      <span id={popId} className="hint-pop" role="tooltip" aria-hidden={!open}>{text}</span>
    </span>
  );
}