// Тесты Hint: рендер кнопки, popover с текстом, open/close.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Hint } from "../Hint";

describe("Hint", () => {
  it("рендерит кнопку с aria-label и '?'", () => {
    const html = renderToStaticMarkup(<Hint text="Тестовое пояснение" />);
    expect(html).toContain("?");
    expect(html).toContain("aria-label=\"пояснение\"");
    expect(html).toContain("aria-expanded=\"false\"");
  });

  it("показывает текст в popover (role=tooltip)", () => {
    const html = renderToStaticMarkup(<Hint text="Тестовое пояснение" />);
    expect(html).toContain("Тестовое пояснение");
    expect(html).toContain("role=\"tooltip\"");
  });

  it("по умолчанию closed (нет класса open)", () => {
    const html = renderToStaticMarkup(<Hint text="Тест" />);
    expect(html).not.toContain("open");
  });

  it("длинный текст не ломает рендер", () => {
    const long = "Очень длинное пояснение. ".repeat(20);
    const html = renderToStaticMarkup(<Hint text={long} />);
    expect(html).toContain("Очень длинное");
  });
});

describe("Hint — связь кнопки и поповера", () => {
  it("закрытый поповер скрыт от скринридера и не связан с кнопкой", () => {
    const { container } = render(<Hint text="Тестовое пояснение" />);
    const btn = screen.getByRole("button", { name: "пояснение" });
    const pop = container.querySelector('[role="tooltip"]');
    expect(pop).toHaveAttribute("aria-hidden", "true");
    expect(btn).not.toHaveAttribute("aria-describedby");
  });

  it("открытый поповер связан с кнопкой через aria-describedby", () => {
    const { container } = render(<Hint text="Тестовое пояснение" />);
    const btn = screen.getByRole("button", { name: "пояснение" });
    fireEvent.click(btn);
    const pop = container.querySelector('[role="tooltip"]');
    expect(btn.getAttribute("aria-describedby")).toBe(pop?.id);
    expect(pop).toHaveAttribute("aria-hidden", "false");
  });
});
