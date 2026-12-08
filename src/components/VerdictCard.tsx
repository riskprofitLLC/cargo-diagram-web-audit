// Уровень 1 экрана результата — вердикт: статус простыми словами, одна главная
// причина и одно следующее действие. Источник смысла — словари status.ts и
// reasons.ts, сырые коды сервера остаются в подсказках.
import { memo } from "react";
import type { Plan } from "../api/types";
import { Button, Chip } from "./ui";
import {
  chipClass,
  COMPLIANCE_LABEL,
  GATE_STATUS_LABEL,
  NORMS_STATUS_LABEL,
  planSourceHint,
  planSourceLabel,
  statusChip,
} from "./status";
import { failureAction, failureChip, failureReasonNote, unplacedChip } from "./reasons";

interface Props {
  plan: Plan;
  /** у цистерны и хоппера дверного проёма нет — отказ по проёму звучит иначе */
  hasDoor?: boolean;
  /** одно следующее действие вердикта: куда ведёт его кнопка */
  onNextAction: () => void;
}

/** Заголовок вердикта словами: что случилось с планом, без кодов статуса. */
const VERDICT_TITLE: Record<Plan["result_status"], string> = {
  SUCCESS: "План годится — груз размещён и укреплен",
  PARTIALLY_PLACED: "План годится частично — часть груза не поместилась",
  FAILED: "План не годится — расчёт завершился отказом",
  NEEDS_DATA: "План неполный — нужны дополнительные данные",
  NO_PLAN: "План не построен",
};

/** Одно следующее действие по статусу: шаг, который двигает план вперёд. */
const VERDICT_NEXT: Record<Plan["result_status"], string> = {
  SUCCESS: "Сверить план с нормативом",
  PARTIALLY_PLACED: "Сверить план с нормативом",
  FAILED: "Разобрать отказ в проверке норм",
  NEEDS_DATA: "Посмотреть, каких данных не хватает",
  NO_PLAN: "Разобрать причину в проверке норм",
};

/** NEEDS_DATA вместо сырого кода вида схемы — понятная причина нехватки данных. */
function complianceHint(status: Plan["norms"]["compliance_status"]): string {
  if (!status || status === "NOT_CHECKED") return "серверу не хватает информации для полного расчёта";
  return COMPLIANCE_LABEL[status] ?? "сервер вернул неизвестный вид схемы — уточните нормативные данные";
}

/** Главная причина вердикта одной строкой. */
export function verdictReason(plan: Plan, hasDoor = true): string {
  const unplacedCount = plan.unplaced.reduce((s, u) => s + u.quantity, 0);
  if (plan.result_status === "FAILED" || plan.result_status === "NO_PLAN") {
    const codes = [...new Set(plan.failure_reason.map((f) => f.code))];
    if (codes.length === 0) return "причина отказа не передана — подробности в аудите плана";
    // код говорит ЧТО не так, поле reason — ПОЧЕМУ («высота проёма не размечена»)
    const notes = [...new Set(plan.failure_reason.map((f) => failureReasonNote(f.reason)))].filter(
      (n): n is string => n !== null,
    );
    const head = codes.map((c) => failureChip(c, hasDoor).text).join("; ");
    return notes.length > 0 ? `${head}. Причина: ${notes.join("; ")}` : head;
  }
  if (plan.result_status === "NEEDS_DATA") return complianceHint(plan.norms.compliance_status);
  const total = plan.placed.length + unplacedCount;
  const why = [...new Set(plan.unplaced.map((u) => unplacedChip(u.reason).text))];
  const placed =
    unplacedCount > 0 ? `Размещено ${plan.placed.length} из ${total} мест` : `Размещено все ${total} места`;
  const rest = why.length > 0 ? `, остальное не поместилось: ${why.join("; ")}` : "";
  return `${placed}${rest}.`;
}

export const VerdictCard = memo(function VerdictCard({ plan, hasDoor = true, onNextAction }: Props) {
  const unplacedCount = plan.unplaced.reduce((s, u) => s + u.quantity, 0);
  // статус гейта словами; значение вне контракта — фраза, код в подсказку чипа
  const gateLabel = (s: string) => statusChip(GATE_STATUS_LABEL as Record<string, string>, s).text;
  // коды отказных причин без поводов схлопываем со счётчиком
  const failCounts = plan.failure_reason.reduce<Record<string, number>>((acc, f) => {
    acc[f.code] = (acc[f.code] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <section className={`verdict ${chipClass(plan.result_status)}`} aria-label="Вердикт по плану">
      <h2 className="verdict-title">
        <span className="mark" aria-hidden />
        {VERDICT_TITLE[plan.result_status] ?? "Статус плана не расшифрован"}
      </h2>
      <p className="verdict-reason">{verdictReason(plan, hasDoor)}</p>
      {/* причина названа — рядом говорим, что изменить, чтобы обойти отказ */}
      {Object.keys(failCounts).length > 0 && (
        <ul className="verdict-actions">
          {Object.entries(failCounts).map(([code]) => (
            <li key={code}>Что сделать: {failureAction(code)}</li>
          ))}
        </ul>
      )}
      <div className="verdict-next">
        <Button variant="primary" size="sm" onClick={onNextAction}>
          {VERDICT_NEXT[plan.result_status] ?? "Открыть проверку норм"}
        </Button>
      </div>
      {/* второстепенные чипы под вердиктом: они перестали быть равнозначными ему */}
      <div className="verdict-chips">
        <Chip tone="info" title={planSourceHint(plan.plan_source)}>
          источник плана: {planSourceLabel(plan.plan_source)}
        </Chip>
        <Chip tone={plan.gate1_status === "PASSED" ? "ok" : "bad"} title={plan.gate1_status}>
          проверка размещения: {gateLabel(plan.gate1_status)}
        </Chip>
        <Chip
          tone={plan.gate2_status === "PASSED" || plan.gate2_status === "NOT_APPLICABLE" ? "ok" : "bad"}
          title={plan.gate2_status}
        >
          проверка крепления: {gateLabel(plan.gate2_status)}
        </Chip>
        <Chip tone={plan.norms.norms_status === "PASSED" ? "ok" : "warn"} title={plan.norms.norms_status}>
          правила перевозки: {statusChip(NORMS_STATUS_LABEL as Record<string, string>, plan.norms.norms_status).text}
        </Chip>
        <Chip tone="info">
          {plan.result_status === "PARTIALLY_PLACED"
            ? `размещено ${plan.placed.length} из ${plan.placed.length + unplacedCount} — остальное не поместилось`
            : `размещено мест: ${plan.placed.length}`}
        </Chip>
      </div>
    </section>
  );
});