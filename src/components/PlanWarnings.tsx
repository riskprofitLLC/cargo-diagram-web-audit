// Предупреждения плана (v37): срок службы модели и прочие рекомендации,
// не блокирующие выдачу плана. Формулировки — бытовым языком, коды только в подсказках.
import { memo } from "react";
import type { Plan } from "../api/types";
import { warningText } from "./reasons";

interface Warning {
  code?: string;
  objects?: string[];
  value?: number | null;
}

export const PlanWarnings = memo(function PlanWarnings({ plan }: { plan: Plan }) {
  const warnings = (plan.warnings ?? []) as Warning[];
  if (!warnings.length) return null;
  return (
    <section className="panel plan-warnings">
      <div className="head"><h2>Предупреждения</h2></div>
      <div className="body pad">
        <ul>
          {warnings.map((w, i) => {
            // текст предупреждения берём из общего словаря reasons
            const text = w.code ? warningText(w.code, w.objects, w.value) : "";
            return (
              <li key={i}>
                {text ? text
                  // новый код сервера: сырой код в тексте — мусор, прячем в подсказку
                  : w.code
                    ? <span title={w.code}>предупреждение сервера без расшифровки (код в подсказке) — передайте код разработчикам</span>
                    : "предупреждение без описания — подробности в аудите плана"}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
});
