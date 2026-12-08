// Панель области: шапка с заголовком и действиями, тело с едиными отступами.
import type { ReactNode } from "react";

interface Props {
  title?: string;
  actions?: ReactNode;
  pad?: boolean;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, actions, pad = true, className, children }: Props) {
  return (
    <section className={`panel${className ? ` ${className}` : ""}`}>
      {title ? (
        <div className="head">
          <h2>{title}</h2>
          {actions ? <div className="spacer" /> : null}
          {actions}
        </div>
      ) : null}
      <div className={`body${pad ? " pad" : ""}`}>{children}</div>
    </section>
  );
}