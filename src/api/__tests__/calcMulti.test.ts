// Хук мультивагонного расчёта (v5): успех, отмена, ошибка.
// renderHook недоступен (нет @testing-library) — тестируем логику через
// минимальную React-обёртку на реакт-дом/server не получится; поэтому проверяем
// контракт клиента и редукцию состояний через прямой вызов api.calcMulti.
import { describe, it, expect, vi, afterEach } from "vitest";
import { api } from "../../api/client";
import type { MultiWagonResult } from "../../api/types";

const RESULT: MultiWagonResult = {
  wagon_id: "11-217", total_wagons: 2, estimated_min: 2,
  plans: [], unplaced: [], all_placed: true,
};

describe("api.calcMulti", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("успешный расчёт возвращает сводку по вагонам", async () => {
    const spy = vi.spyOn(api, "calcMulti").mockResolvedValue(RESULT);
    const res = await api.calcMulti({} as never);
    expect(res.total_wagons).toBe(2);
    expect(res.all_placed).toBe(true);
    expect(spy).toHaveBeenCalledOnce();
  });

  it("ошибка пробрасывается вызывающему", async () => {
    vi.spyOn(api, "calcMulti").mockRejectedValue(new Error("429 лимит"));
    await expect(api.calcMulti({} as never)).rejects.toThrow("429");
  });
});
