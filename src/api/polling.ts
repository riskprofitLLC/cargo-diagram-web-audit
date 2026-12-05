// Polling job до готовности плана (аудит, пункт 8): экспоненциальная пауза,
// таймаут, поддержка AbortSignal, «done» без плана — ошибка. Вынесено из хука,
// чтобы покрывалось юнит-тестами.
import { api } from "./client";
import type { Plan } from "./types";

const TIMEOUT_MS = 180_000;
const POLL_MIN_MS = 1000;
const POLL_MAX_MS = 8000;
const TERMINAL_FAIL = new Set(["failed", "poison", "retry_exhausted", "cancelled", "timeout"]);

export interface PollOptions {
  signal?: AbortSignal;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onTick?: (elapsedS: number, progress: number | null) => void;
  /** свой потолок ожидания (мс); по умолчанию — боевой лимит панели */
  timeoutMs?: number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Очень долгий расчёт объясняем словами и действием, а не жаргоном «воркер».
 *  Панель ждёт задания до этого предела и показывает причину в строке статуса. */
export function timeoutMessage(timeoutMs: number): string {
  return (
    `Расчёт не завершился за ${Math.round(timeoutMs / 1000)} с — уменьшите комплект груза ` +
    "или увеличьте время на расчёт и повторите"
  );
}

/** Задание завершено, но план вытеснен из памяти сервера (ретеншню): план
 *  существует, но уже не в кэше воркера — пользователю нужен не жаргон
 *  «done без plan/plan_id», а что план открывается из истории или пересчитывается. */
export function evictedPlanMessage(): string {
  return (
    "План вытеснен из памяти сервера — откройте его на вкладке «История» " +
    "или повторите расчёт"
  );
}

export async function awaitJob(jobId: string, opts: PollOptions = {}): Promise<Plan> {
  const now = opts.now ?? (() => Date.now());
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const t0 = now();
  let delay = POLL_MIN_MS;
  for (;;) {
    await sleep(delay);
    if (opts.signal?.aborted) throw new DOMException("отменено", "AbortError");
    const elapsed = Math.round((now() - t0) / 1000);
    if (now() - t0 > timeoutMs) throw new Error(timeoutMessage(timeoutMs));
    delay = Math.min(delay * 2, POLL_MAX_MS);
    const j = await api.job(jobId);
    if (opts.signal?.aborted) throw new DOMException("отменено", "AbortError");
    const prog = (j as { progress?: number }).progress;
    opts.onTick?.(elapsed, typeof prog === "number" ? prog : null);
    if (j.job_state === "done") {
      if (j.plan) return j.plan;
      // план вытеснен по ретеншну: сервер присылает plan_evicted — называем причину
      // словами и что делать, а не «done без plan/plan_id»
      if ((j as { plan_evicted?: boolean }).plan_evicted) throw new Error(evictedPlanMessage());
      if (j.plan_id) return await api.planById(j.plan_id);
      throw new Error("задание завершено без плана (done без plan/plan_id)");
    }
    if (TERMINAL_FAIL.has(j.job_state)) throw new Error(j.error ?? `задание: ${j.job_state}`);
  }
}
