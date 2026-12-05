// Общие утилиты клиента.

/** UUID v4: crypto.randomUUID доступен только в secure context — нужен fallback (аудит, пункт 8). */
export function newId(): string {
  // randomUID доступен только в secure context — нужен фолбэк (аудит, пункт 8)
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Канонический JSON (ключи отсортированы) — как json.dumps(sort_keys=True) на сервере. */
function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const keys = Object.keys(v as object).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
}

function fnv1a(s: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Ключ идемпотентности выводим из тела запроса: тот же запрос → тот же ключ
 * (сервер переигрывает план), изменённый запрос → новый ключ, иначе 422
 * «Idempotency-Key уже использован с другим телом запроса».
 */
export function idempotencyKey(body: unknown): string {
  const c = canonical(body);
  return fnv1a(c, 0x811c9dc5).toString(16).padStart(8, "0") + fnv1a(c, 0x9dc5811c).toString(16).padStart(8, "0");
}
