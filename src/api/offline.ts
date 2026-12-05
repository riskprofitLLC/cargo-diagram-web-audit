// Офлайн-кэш планов (ADR-021): рассчитанные планы хранятся в localStorage,
// при недоступном API панель показывает их из кэша (у вагона — офлайн).
import type { Plan } from "./types";

const KEY = "cargo-diagram:plans";
const LIMIT = 50;

/** Запись списка в localStorage; false — не влезло (квота или приватный режим). */
function write(list: Plan[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function savePlanOffline(plan: Plan): void {
  const fresh = [plan, ...loadOfflinePlans().filter((p) => p.plan_id !== plan.plan_id)].slice(0, LIMIT);
  // Квота localStorage конечна: план из сотен мест — это сотни КБ, и setItem падает
  // с QuotaExceededError. Прежний код молча терял новый план — пользователь не видел
  // его в «Истории» и не понимал почему. Вытесняем старые, пока новый не влезет.
  let list = fresh;
  while (!write(list)) {
    if (list.length <=  1) return; // не влезает даже один план — молчим, кэша нет
    list = list.slice(0, Math.floor(list.length /  2));
  }
}

export function loadOfflinePlans(): Plan[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Plan[]) : [];
  } catch {
    return [];
  }
}

export function loadOfflinePlan(planId: string): Plan | null {
  return loadOfflinePlans().find((p) => p.plan_id === planId) ?? null;
}