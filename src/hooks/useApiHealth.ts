// Доступность API определяется отдельным запросом /health (аудит, пункт 4:
// раньше wagon() гашал ошибку фолбэком и индикатор «API недоступен» не работал).
import { useEffect, useState } from "react";
import { api } from "../api/client";

// degraded — сервер отвечает, но его компонент (БД или очередь) недоступен:
// /health отдаёт 200 с {"status": "degraded"}. Код ответа при этом 200, поэтому
// смотреть только на r.ok недостаточно — иначе панель объявляет «на связи»
// сервер, расчёты на котором падают.
export type HealthStatus = "online" | "degraded" | "offline" | "reconnecting";

const INTERVAL_MS = 15_000;

export function useApiHealth(): HealthStatus {
  const [status, setStatus] = useState<HealthStatus>("reconnecting");

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;

    const check = async () => {
      try {
        const h = await api.health();
        if (!alive) return;
        // первый успех после offline сразу снимает «переподключение…»
        setStatus(h?.status === "ok" ? "online" : "degraded");
      } catch {
        if (!alive) return;
        setStatus("offline");
      } finally {
        if (alive) timer = window.setTimeout(check, INTERVAL_MS);
      }
    };    check();
    return () => {
      alive = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  return status;
}
