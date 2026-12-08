// Чип статуса: точка и подпись словами, код уходит в подсказку.
import type { ReactNode } from "react";

export type ChipTone = "neutral" | "ok" | "warn" | "bad" | "info";

interface Props {
  tone?: ChipTone;
  title?: string;
  children: ReactNode;
}

export function Chip({ tone = "neutral", title, children }: Props) {
  return (
    <span className={tone === "neutral" ? "chip" : `chip ${tone}`} title={title}>
      <span className="dot" aria-hidden />
      {children}
    </span>
  );
}