// Единый текст ошибки API для всех панелей: 429/401/403/5xx и обрыв связи
// должны давать человекочитаемую причину, а не технический мусор.
// Признак ошибки API проверяем структурно (статус у Error), а не через
// instanceof: тесты панелей мокают модуль клиента без экспорта ApiError.

/** Ошибка API: статус HTTP (0 — обрыв связи) и сообщение. */
function isApiError(e: unknown): e is { status: number; message: string } {
  return e instanceof Error && typeof (e as { status?: unknown }).status === "number";
}

/** Числа в сообщении сервера: «20000.0×1500.0 мм» → «20000×1500 мм».
 *  Дробная часть .0 — шум сериализации, на экране она выглядит как поломка.
 *  Настоящие десятые («451.3», «8.1») не трогаем. */
function tidyNumbers(text: string): string {
  return text.replace(/(\d+)\.0+(?![\d])/g, "$1");
}

export function formatApiError(e: unknown): string {
  if (isApiError(e)) {
    if (e.status === 429) return "Слишком много запросов. Подождите немного и попробуйте снова.";
    if (e.status === 401) return "Требуется авторизация — сервер не принял ключ доступа.";
    if (e.status === 403) return "Доступ запрещён.";
    if (e.status >= 500) return `Ошибка сервера (${e.status}). Попробуйте позже.`;
    return tidyNumbers(e.message) || `Ошибка ${e.status}`;
  }
  if (e instanceof Error) return tidyNumbers(e.message);
  // строка из мока/чужого кода показывается как есть
  if (typeof e === "string") return e || "Неизвестная ошибка — повторите запрос";
  // у исключений не из рода Error (DOMException в jsdom) сообщение есть в строковом виде
  const text = typeof e === "object" && e !== null ? String(e) : "";
  return text && text !== "[object Object]" ? text : "Неизвестная ошибка — повторите запрос";
}