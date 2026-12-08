// Z1 приёмки: доведение вердикта до пользователя на телефонной ширине.
// Помощник не знает ничего о расчёте — проверяем его решения и работу с DOM:
// узкая ширина доводит, широкая не трогает ни прокрутку, ни фокус.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom";
import {
  NARROW_VIEWPORT_PX,
  isNarrowViewport,
  prefersReducedMotion,
  revealVerdict,
  verdictOf,
} from "../resultReveal";

function scopeWithVerdict(): HTMLDivElement {
  const scope = document.createElement("div");
  const verdict = document.createElement("section");
  verdict.className = "verdict";
  scope.append(verdict);
  document.body.append(scope);
  return scope;
}

let scrolled: Element[] = [];

beforeEach(() => {
  scrolled = [];
  // jsdom не умеет прокручивать — считаем вызовы доведения шпионом
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this);
  }) as unknown as typeof Element.prototype.scrollIntoView;
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("resultReveal: когда доводить результат", () => {
  it("телефонная ширина и ниже порога — узкая", () => {
    expect(isNarrowViewport({ innerWidth: NARROW_VIEWPORT_PX } as Window)).toBe(true);
    expect(isNarrowViewport({ innerWidth: NARROW_VIEWPORT_PX + 1 } as Window)).toBe(false);
    expect(isNarrowViewport({ innerWidth: 390 } as Window)).toBe(true);
    expect(isNarrowViewport({ innerWidth: 1440 } as Window)).toBe(false);
  });

  it("отключённая анимация узнаётся из настроек системы", () => {
    const reduce = { matchMedia: () => ({ matches: true }) } as unknown as Window;
    const allow = { matchMedia: () => ({ matches: false }) } as unknown as Window;
    // среды без matchMedia (jsdom) плавную анимацию не отключают
    const none = {} as Window;
    expect(prefersReducedMotion(reduce)).toBe(true);
    expect(prefersReducedMotion(allow)).toBe(false);
    expect(prefersReducedMotion(none)).toBe(false);
  });
});

describe("resultReveal: доведение вердикта", () => {
  it("на узкой ширине прокручивает область к вердикту и фокусирует его", () => {
    const scope = scopeWithVerdict();
    expect(revealVerdict(scope, true)).toBe(true);
    expect(scrolled).toEqual([verdictOf(scope)]);
    // фокус ушёл на вердикт — скринридер зачитает статус плана
    expect(document.activeElement).toBe(verdictOf(scope));
    // в порядок табуляции вердикт не добавляем
    expect(verdictOf(scope)).toHaveAttribute("tabindex", "-1");
  });

  it("прокрутка плавная, пока система не попросила её отключить", () => {
    const scope = scopeWithVerdict();
    revealVerdict(scope, true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "smooth", block: "start" }),
    );
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    revealVerdict(scope, true);
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior: "auto" }),
    );
  });

  it("на широкой ширине не трогает ни прокрутку, ни фокус", () => {
    const scope = scopeWithVerdict();
    const before = document.activeElement;
    expect(revealVerdict(scope, false)).toBe(false);
    expect(scrolled).toEqual([]);
    expect(document.activeElement).toBe(before);
    // позиция фокуса сохраняется — вердикт остаётся вне табуляции
    expect(verdictOf(scope)).not.toHaveAttribute("tabindex");
  });

  it("без вердикта на экране доведение не выполняется", () => {
    const empty = document.createElement("div");
    document.body.append(empty);
    expect(revealVerdict(empty, true)).toBe(false);
    expect(revealVerdict(null, true)).toBe(false);
    expect(scrolled).toEqual([]);
  });
});