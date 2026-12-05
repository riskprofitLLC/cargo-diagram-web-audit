// Цвета 2D SVG и 3D берутся из CSS-токенов темы (аудит, пункт 3.1: не хардкодить #0d1219).
import { useEffect, useState } from "react";

export interface ThemeColors {
  canvasBg: string;
  floor: string;
  wall: string;
  grid: string;
  gridMajor: string;
  border: string;
  textDim: string;
  door: string;
  bogie: string;
  ct: string;
}

const KEYS = {
  canvasBg: "--scene-bg",
  floor: "--scene-floor",
  wall: "--scene-wall",
  grid: "--scene-grid",
  gridMajor: "--scene-grid-major",
  border: "--border-strong",
  textDim: "--text-dim",
  door: "--bad",
  bogie: "--scene-bogie",
  ct: "--warn",
} as const;

function read(): ThemeColors {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string) => cs.getPropertyValue(k).trim() || "#888";
  return {
    canvasBg: v(KEYS.canvasBg),
    floor: v(KEYS.floor),
    wall: v(KEYS.wall),
    grid: v(KEYS.grid),
    gridMajor: v(KEYS.gridMajor),
    border: v(KEYS.border),
    textDim: v(KEYS.textDim),
    door: v(KEYS.door),
    bogie: v(KEYS.bogie),
    ct: v(KEYS.ct),
  };
}

export function useThemeColors(): ThemeColors {
  const [colors, setColors] = useState<ThemeColors>(read);
  useEffect(() => {
    const update = () => setColors(read());
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    mq?.addEventListener?.("change", update);
    return () => {
      mo.disconnect();
      mq?.removeEventListener?.("change", update);
    };
  }, []);
  return colors;
}
