// Строка состояния расчёта: считается / отменено / отказ / офлайн / деградация.
import type { ReactNode } from "react";

export type StatusTone = "neutral" | "warn" | "bad";

interface Props {
  tone?: StatusTone;
  role?: "status" | "alert";
  children: ReactNode;
}

const TONE_CLASS: Record<StatusTone, string> = { neutral: "", warn: " warn", bad: " fail" };

export function StatusRow({ tone = "neutral", role = "status", children }: Props) {
  return (
    <div className={`statusbar${TONE_CLASS[tone]}`} role={role}>
      {children}
    </div>
  );
}