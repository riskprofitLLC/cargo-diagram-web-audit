// Нормативные проверки плана списком: панель уровня 4 «Проверки норм».
// Строки и подписи — те же словари, что у статус-бара (reasons.ts, status.ts):
// сервер присылает и проверки со статусом, и строки промежуточного расчёта.
import { memo } from "react";
import type { Plan } from "../api/types";
import { checkStatusHint, checkStatusText } from "./status";
import { gateCheckDetail, gateCheckTitle, isGateTrace } from "./StatusBar";
import { wagonKindLabel } from "./labels";

interface Props {
  plan: Plan;
  /** тип и род вагона плана: причина неприменимости нормы называет ещё и его вид */
  wagonType?: string;
  openKind?: string;
}

export const NormsChecks = memo(function NormsChecks({ plan, wagonType, openKind }: Props) {
  const checks = Array.isArray(plan.norms.checks) ? plan.norms.checks : [];
  if (checks.length === 0) {
    return (
      <p className="muted small">
        Сервер не прислал построчный перечень проверок по этому плану — итог правил перевозки смотрите в вердикте.
      </p>
    );
  }
  return (
    <details className="norms-checks" open>
      <summary>Нормативные проверки по правилам ({checks.length})</summary>
      <ul>
        {checks.map((ch, i) => {
          const c = ch as Parameters<typeof gateCheckDetail>[0];
          const ok = c.status === "PASSED" || c.status === "OK";
          // строка промежуточного расчёта neutral-чипом: это не отказ и не проход
          const trace = isGateTrace(c);
          // уточнение сервера нормализуем: служебная пометка («ТРЕБУЕТСЯ») не несёт смысла
          const detailText = gateCheckDetail(c);
          // статус проверки словами: русский текст сервера с пометками и сокращениями не показываем
          const statusText = trace ? "промежуточный расчёт" : checkStatusText(c.status);
          return (
            <li key={i}>
              <span className={`chip ${trace ? "info" : ok ? "ok" : "bad"}`} title={trace ? undefined : checkStatusHint(c.status)}>
                <span className="dot" />
                {statusText}
              </span>{" "}
              {/* подпись строки: у промежуточного расчёта её несёт чип */}
              {trace ? null : <b title={c.name}>{gateCheckTitle(c)}</b>}
              {detailText ? (
                <span className="muted" title={String(c.detail ?? c.reason ?? c.not_applicable ?? c.formula ?? "")}>
                  {" "}— {detailText}
                  {/* норма вне области применимости: называем область правила И свой вид вагона */}
                  {wagonType && /^вне области применимости/.test(detailText)
                    ? `; этот вагон — ${wagonKindLabel(wagonType, openKind)}`
                    : ""}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
});