// Сводка режима «минимум вагонов»: строка на каждый вагон комплекта (глава 10 ТУ ЦМ-943).
// Без неё на экране оставался только план первого вагона — сколько мест ушло в
// остальные вагоны и по какому из них отказ, пользователь не видел.
import { memo } from "react";
import type { MultiWagonResult, Plan } from "../api/types";
// подпись режима и человекочитаемые чипы: терминология из общей волны v82,
// коды причин — только в подсказках (коммит прочинил их утечку в текст)
import { chipClass, STATUS_LABEL, statusChip } from "./status";
import { MULTI_MODE_NOTE, wagonRowLabel } from "./labels";
import { cargoNameOf, failureChip, failureReasonNote, unplacedChip } from "./reasons";

interface Props {
  multi: MultiWagonResult;
  /** у цистерны и хоппера дверного проёма нет — отказ по проёму звучит иначе */
  hasDoor?: boolean;
  /** Показать план этого вагона комплекта на экране расчёта: без него сводка
   *  оставалась снимком — места, последовательность и ведомость любого вагона,
   *  кроме первого, были недоступны. */
  onShowPlan?: (plan: Plan) => void;
  /** Номер вагона комплекта, план которого показан сейчас (для кнопки). */
  shownIndex?: number;
}

/** Масса размещённого в вагоне груза, т. */
function placedMassT(plan: Plan): number {
  return plan.placed.reduce((s, p) => s + (p.mass ?? 0), 0) / 1000;
}

/** Коды отказа с числом повторов: одинаковые схлопываем, иначе строка заваливается чипами. */
function reasonCounts(plan: Plan): [string, number][] {
  const counts: Record<string, number> = {};
  for (const f of plan.failure_reason) counts[f.code] = (counts[f.code] ?? 0) + 1;
  return Object.entries(counts);
}

/** Ячейка статуса и причины: без кодов показываем статус плана, с кодами — текст причины.
 *  Значение вне контракта сервера — человеческой фразой, сам код в подсказке чипа. */
function StatusCell({ plan, hasDoor }: { plan: Plan; hasDoor: boolean }) {
  const reasons = reasonCounts(plan);
  // причина отказа словами (v298): код говорит ЧТО не так, поле reason — ПОЧЕМУ
  const notes = [
    ...new Set(
      plan.failure_reason.map((f) => failureReasonNote(f.reason)).filter((n): n is string => n !== null),
    ),
  ];
  if (reasons.length === 0) {
    const chip = statusChip(STATUS_LABEL, plan.result_status);
    return (
      <span className={`chip ${chipClass(plan.result_status)}`} title={chip.title}>
        <span className="dot" />
        {chip.text}
      </span>
    );
  }
  return (
    <>
      {reasons.map(([code, n]) => {
        const chip = failureChip(code, hasDoor);
        return (
          <span key={code} className="chip bad" title={chip.title}>
            <span className="dot" />
            {chip.text}
            {n > 1 ? ` ×${n}` : ""}
          </span>
        );
      })}
      {/* причина отказа словами (v298): без неё оператор не отличает «груз не
          проходит» от «высота проёма модели не размечена» */}
      {notes.length > 0 && <div className="muted small">Причина: {notes.join("; ")}</div>}
    </>
  );
}

export const MultiSummary = memo(function MultiSummary({
  multi,
  hasDoor = true,
  onShowPlan,
  shownIndex,
}: Props) {
  return (
    <section className="panel multi-summary" aria-label="Сводка по вагонам комплекта">
      <div className="head">
        <h2>Вагоны комплекта ({multi.total_wagons})</h2>
        <span className="muted small">{MULTI_MODE_NOTE}</span>
      </div>
      <div className="body pad">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Вагон</th>
              <th scope="col">Мест</th>
              <th scope="col">Масса, т</th>
              <th scope="col">Статус и причина</th>
            </tr>
          </thead>
          <tbody>
            {multi.plans.map((p, i) => (
              // номер плана у вагонов комплекта одинаковый («local»): ключ с
              // индексом, иначе React видит дубли строк и путает их личность
              <tr key={`${p.plan_id}-${i}`}>
                {/* модель вагона в строке: раньше колонка показывала только номер
                    вагона в комплекте — по сводке нельзя было понять, в какой
                    модели что разместилось */}
                <td title={`вагон ${i + 1} комплекта; модель: ${p.wagon_id}`}>
                  {wagonRowLabel(p.wagon_id)}
                  {/* показать план этого вагона: места, последовательность и
                      ведомость крепления любого вагона комплекта, не только первого */}
                  {onShowPlan && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      aria-label={`Показать план вагона ${i + 1} комплекта`}
                      aria-pressed={i === shownIndex}
                      onClick={() => onShowPlan(p)}
                    >
                      {i === shownIndex ? "показан" : "показать"}
                    </button>
                  )}
                </td>
                <td>{p.placed.length}</td>
                <td>{placedMassT(p).toFixed(1)}</td>
                <td><StatusCell plan={p} hasDoor={hasDoor} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {multi.unplaced.length > 0 && (
          <p className="warn">
            Не поместилось ни в один вагон:{" "}
            {multi.unplaced.map((u) => `${cargoNameOf(u.type_id)}×${u.quantity} — ${unplacedChip(u.reason).text}`).join("; ")}
          </p>
        )}
      </div>
    </section>
  );
});