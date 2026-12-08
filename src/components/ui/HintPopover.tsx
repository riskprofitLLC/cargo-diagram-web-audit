// Пояснение по запросу: кнопка «?» и поповер; Escape закрывает.
import { useEffect, useId, useState } from "react";

export function HintPopover({ text, label = "пояснение" }: { text: string; label?: string }) {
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
      <button type="button" className="hint-btn" aria-label={label} aria-expanded={open}
        aria-describedby={open ? popId : undefined}
        onClick={() => setOpen((o) => !o)} onBlur={() => setOpen(false)}>?</button>
      {/* закрытый поповер скрыт от скринридера — текст зачитывается только по запросу */}
      <span id={popId} className="hint-pop" role="tooltip" aria-hidden={!open}>{text}</span>
    </span>
  );
}