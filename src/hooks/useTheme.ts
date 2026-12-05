// Тема панели: system / light / dark (аудит, пункт 3 — раньше тема не применялась
// после перезагрузки). Режим хранится в localStorage, эффективная тема выставляется
// в document.documentElement.dataset.theme; инлайн-скрипт в index.html делает то же
// до первого рендера, чтобы не было вспышки.
import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const KEY = "cargo-diagram:theme";

function readStored(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system"; // приватный режим
  }
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== "system") return mode;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  return resolved;
}

export function useTheme(): [ThemeMode, ResolvedTheme, (m: ThemeMode) => void] {
  const [mode, setMode] = useState<ThemeMode>(readStored);
  const [resolved, setResolved] = useState<ResolvedTheme>(() => applyTheme(readStored()));

  const set = useCallback((m: ThemeMode) => {
    setMode(m);
    try { localStorage.setItem(KEY, m); } catch { /* без сохранения */ }
    setResolved(applyTheme(m));
  }, []);

  // смена системной темы в режиме system
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => setResolved(applyTheme("system"));
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [mode]);

  return [mode, resolved, set];
}
