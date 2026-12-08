// Расчёт с polling job (аудит, пункт 8): AbortController для отмены (кнопка/ unmount),
// прогресс и таймер — через api/polling. Idempotency-Key выводим из тела запроса:
// повтор того же запроса переигрывает план, новый запрос получает новый ключ.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { awaitJob } from "../api/polling";
import type { CalcRequest, Plan } from "../api/types";
import { idempotencyKey } from "../utils";

export type CalcState = "idle" | "running" | "done" | "error" | "cancelled";

export interface UseCalc {
  state: CalcState;
  plan: Plan | null;
  error: string | null;
  elapsedS: number;
  progress: number | null;
  run: (body: CalcRequest) => void;
  cancel: () => void;
  /** сброс в исходное состояние (перед запуском другого режима расчёта) */
  clear: () => void;
  /** сброс только причины отказа: правка запроса снимает устаревшую причину */
  clearError: () => void;
}

export function useCalc(onDone?: (p: Plan) => void): UseCalc {
  const [state, setState] = useState<CalcState>("idle");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedS, setElapsedS] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // задание на сервере (202 + job_id): «Отменить» обязано гасить и его, иначе
  // расчёт продолжается, а план отменённого запуска уходит в аудит-трейл
  const jobRef = useRef<string | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // серверное задание гасим одним вызовом: отмена локальная и серверная должны
  // быть одним действием пользователя
  const cancelServerJob = useCallback(() => {
    const job = jobRef.current;
    if (!job) return;
    jobRef.current = null;
    // лучшее усилие: сетевой сбой отмены не должен ронять экран
    void api.cancelJob(job).catch(() => undefined);
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    cancelServerJob();
    setState((s) => (s === "running" ? "cancelled" : s));
  }, [cancelServerJob]);

  // отмена при unmount
  useEffect(() => () => { abortRef.current?.abort(); cancelServerJob(); }, [cancelServerJob]);

  const clear = useCallback(() => {
    abortRef.current?.abort();
    cancelServerJob();
    setState("idle");
    setPlan(null);
    setError(null);
    setElapsedS(0);
    setProgress(null);
  }, [cancelServerJob]);

  // причина отказа описывает конкретный запрос: после правки формы она про
  // другой комплект и на бумаге уходила бы рядом с чужим содержимым
  const clearError = useCallback(() => {
    setError(null);
    // отказ снят — состояние перестаёт быть «отказом»: иначе панель продолжала
    // считать расчёт отказавшим и не показывала открытый план (приёмка зоны
    // «думпкар»: в офлане план думпкара открывается только из кэша)
    setState((s) => (s === "error" ? "idle" : s));
  }, []);

  const run = useCallback((body: CalcRequest) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setState("running");
    setPlan(null);
    setError(null);
    setElapsedS(0);
    setProgress(null);

    void (async () => {
      try {
        const res = await api.calc(body, idempotencyKey(body));
        if (ac.signal.aborted) return;
        if (!("job_id" in res)) {
          const p = res as Plan; // синхронный 200
          jobRef.current = null;
          setPlan(p);
          setState("done");
          onDoneRef.current?.(p);
          return;
        }
        // задание ушло в очередь — запоминаем, чтобы «Отменить» дошло до сервера
        jobRef.current = (res as { job_id: string }).job_id;
        // отмена во время опроса бросает AbortError из awaitJob — доп. проверка не нужна
        const p = await awaitJob((res as { job_id: string }).job_id, {
          signal: ac.signal,
          onTick: (s, prog) => {
            setElapsedS(s);
            setProgress(prog);
          },
        });
        setPlan(p);
        setState("done");
        onDoneRef.current?.(p);
      } catch (e) {
        if (ac.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
        setError(formatApiError(e));
        setState("error");
      }
    })();
  }, []);

  // объект стабилен между renders: иначе коллбэки App (runCalc/runMulti), зависящие
  // от хука, меняют ссылку на каждом render и форма запроса перерисовывается целиком
  return useMemo(
    () => ({ state, plan, error, elapsedS, progress, run, cancel, clear, clearError }),
    [state, plan, error, elapsedS, progress, run, cancel, clear, clearError],
  );
}
