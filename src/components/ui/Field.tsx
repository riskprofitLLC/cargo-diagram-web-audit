// Поле формы: подпись, пояснение «?», значение и ошибка. Валидацию не знает.
import type { ReactNode } from "react";
import { HintPopover } from "./HintPopover";

interface Props {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function Field({ label, hint, error, children }: Props) {
  return (
    <div className="field">
      <span className="field-label">
        {label}
        {hint ? <HintPopover text={hint} /> : null}
      </span>
      {children}
      {error ? <span className="field-error">{error}</span> : null}
    </div>
  );
}