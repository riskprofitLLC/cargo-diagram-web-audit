// Клавиатурный обход списка (план сверху, последовательность): стрелки, Home/End,
// пустой список. Общий помощник — в kbdNav.ts.
import { describe, it, expect } from "vitest";
import { listKeyStep } from "../kbdNav";

describe("listKeyStep", () => {
  it("стрелка вправо/вниз идёт к следующей позиции", () => {
    expect(listKeyStep("ArrowRight", 3, 0)).toBe(1);
    expect(listKeyStep("ArrowDown", 3, 1)).toBe(2);
  });

  it("с последней позиции стрелка вперёд возвращается к первой", () => {
    expect(listKeyStep("ArrowRight", 3, 2)).toBe(0);
    expect(listKeyStep("ArrowDown", 1, 0)).toBe(0);
  });

  it("стрелка влево/вверх идёт к предыдущей позиции", () => {
    expect(listKeyStep("ArrowLeft", 3, 2)).toBe(1);
    expect(listKeyStep("ArrowUp", 3, 1)).toBe(0);
  });

  it("с первой позиции стрелка назад уходит на последнюю", () => {
    expect(listKeyStep("ArrowLeft", 3, 0)).toBe(2);
    expect(listKeyStep("ArrowUp", 1, 0)).toBe(0);
  });

  it("Home и End переводят на крайние позиции", () => {
    expect(listKeyStep("Home", 5, 3)).toBe(0);
    expect(listKeyStep("End", 5, 1)).toBe(4);
  });

  it("фокус только что вошёл (current < 0): шаг с начала списка", () => {
    expect(listKeyStep("ArrowRight", 3, -1)).toBe(0);
    expect(listKeyStep("End", 3, -1)).toBe(2);
    expect(listKeyStep("ArrowLeft", 3, -1)).toBe(2);
    expect(listKeyStep("Home", 3, -1)).toBe(0);
  });

  it("пустой список: шага нет ни для одной клавиши", () => {
    expect(listKeyStep("ArrowRight", 0, -1)).toBeNull();
    expect(listKeyStep("End", 0, -1)).toBeNull();
    expect(listKeyStep("Home", 0, -1)).toBeNull();
    expect(listKeyStep("ArrowLeft", 0, -1)).toBeNull();
    expect(listKeyStep("ArrowDown", 0, -1)).toBeNull();
    expect(listKeyStep("ArrowUp", 0, -1)).toBeNull();
});

  it ("прочие клавиши обход не двигают", () => {
    expect(listKeyStep("Enter", 3, 0)).toBeNull();
    expect(listKeyStep(" ", 3, 0)).toBeNull();
    expect(listKeyStep("Tab", 3, 0)).toBeNull();
    expect(listKeyStep("a", 3, 0)).toBeNull();
  });
});