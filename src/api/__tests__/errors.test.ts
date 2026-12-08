// Единый формат ошибки API: коды 429/401/403/5xx, обрыв связи и мусорные отказы.
import { describe, it, expect } from "vitest";
import { formatApiError } from "../errors";
import { ApiError } from "../client";

describe("formatApiError", () => {
  it.each([
    [429, "Слишком много запросов. Подождите немного и попробуйте снова."],
    [401, "Требуется авторизация — сервер не принял ключ доступа."],
    [403, "Доступ запрещён."],
    [500, "Ошибка сервера (500). Попробуйте позже."],
    [503, "Ошибка сервера (503). Попробуйте позже."],
  ])("код %i → понятный текст", (status, text) => {
    expect(formatApiError(new ApiError(status, "detail"))).toBe(text);
  });

  it("обрыв связи (статус 0) → текст клиента, а не «Failed to fetch»", () => {
    expect(formatApiError(new ApiError(0, "Сервер недоступен — проверьте связь и повторите запрос")))
      .toBe("Сервер недоступен — проверьте связь и повторите запрос");
  });

  it("обычный код без своего текста → сообщение сервера", () => {
    expect(formatApiError(new ApiError(422, "неизвестная форма груза 'bulk'"))).toBe("неизвестная форма груза 'bulk'");
  });

  it("шум сериализации в числах убираем: «20000.0×1500.0» → «20000×1500»", () => {
    expect(
      formatApiError(new ApiError(422, "место рельс (20000.0×1500.0 мм) крупнее кузова вагона 13-401 (13300 мм)")),
    ).toBe("место рельс (20000×1500 мм) крупнее кузова вагона 13-401 (13300 мм)");
    // настоящие десятые не трогаем
    expect(formatApiError(new ApiError(422, "допустимо 451.3 мм и 8.1 кг"))).toBe("допустимо 451.3 мм и 8.1 кг");
    expect(formatApiError(new ApiError(422, "вес 100.05 т"))).toBe("вес 100.05 т");
    // обычная Error тоже нормализуется
    expect(formatApiError(new Error("место 6000.0×200.0 мм"))).toBe("место 6000×200 мм");
  });

  it("пустое сообщение → «Ошибка <статус>», а не пустая строка", () => {
    expect(formatApiError(new ApiError(418, ""))).toBe("Ошибка 418");
  });

  it("обычная Error показывается сообщением", () => {
    expect(formatApiError(new Error("сбой сети"))).toBe("сбой сети");
  });

  it("строка показывается как есть", () => {
    expect(formatApiError("сбой 500")).toBe("сбой 500");
  });

  it("объект не превращается в «[object Object]»", () => {
    expect(formatApiError({ code: "E" })).toBe("Неизвестная ошибка — повторите запрос");
    expect(formatApiError(null)).toBe("Неизвестная ошибка — повторите запрос");
    expect(formatApiError(undefined)).toBe("Неизвестная ошибка — повторите запрос");
    expect(formatApiError(42)).toBe("Неизвестная ошибка — повторите запрос");
    expect(formatApiError("")).toBe("Неизвестная ошибка — повторите запрос");
  });

  it("исключение не из рода Error сохраняет сообщение (DOMException в jsdom)", () => {
    // в jsdom DOMException не наследник Error — раньше текст терялся
    const domLike = { name: "TimeoutError", message: "таймер", toString() { return `${this.name}: ${this.message}`; } };
    expect(formatApiError(domLike)).toContain("таймер");
  });
});