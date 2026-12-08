// Мультивагонный расчёт «минимум вагонов» (v5): эндпоинт синхронный,
// отмена — AbortController как в useCalc.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import type { CalcRequest, MultiWagonResult } from "../api/types";

export type CalcMultiState = "idle" | "running" | "done" | "error" | "cancelled";

export interface UseCalcMulti {
  state: CalcMultiState;
  result: MultiWagonResult | null;
  error: string | null;
  elapsedS: number;
  run: (body: CalcRequest) => void;
  cancel: () => void;
  /** сброс в исходное состояние (перед запуском одиночного расчёта) */
  clear: () => void;
  /** сброс только причины отказа: правка запроса снимает устаревшую причину */
  clearError: () => void;
}

export function useCalcMulti(onDone?: (r: MultiWagonResult) => void): UseCalcMulti {
  const [state, setState] = useState<CalcMultiState>("idle");
  const [result, setResult] = useState<MultiWagonResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedS, setElapsedS] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setState((s) => (s === "running" ? "cancelled" : s));
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const clear = useCallback(() => {
    abortRef.current?.abort();
    setState("idle");
    setResult(null);
    setError(null);
    setElapsedS(0);
  }, []);

  // причина отказа описывает конкретный запрос — как в useCalc
  const clearError = useCallback(() => {
    setError(null);
    // как в useCalc: снятая причина отказа возвращает состояние из «отказа»
    setState((s) => (s === "error" ? "idle" : s));
  }, []);

  const run = useCallback((body: CalcRequest) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setState("running");
    setResult(null);
    setError(null);
    setElapsedS(0);
    const t0 = Date.now();
    void (async () => {
      try {
        const res = await api.calcMulti(body);
        if (ac.signal.aborted) return;
        setResult(res);
        setElapsedS((Date.now() - t0) / 1000);
        setState("done");
        onDoneRef.current?.(res);
      } catch (e) {
        if (ac.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
        setError(formatApiError(e));
        setState("error");
      }
    })();
  }, []);

  // объект стабилен между renders — как в useCalc: коллбэки App не меняют ссылку
  return useMemo(
    () => ({ state, result, error, elapsedS, run, cancel, clear, clearError }),
    [state, result, error, elapsedS, run, cancel, clear, clearError],
  );
}
