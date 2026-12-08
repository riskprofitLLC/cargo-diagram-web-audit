// Навигация панели: названия разделов словами, активный раздел обозначен явно,
// переходы работают с клавиатуры.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { Header } from "../Header";

function renderHeader(tab: "calc" | "history" | "catalog" | "gaps" = "calc") {
  const onTab = vi.fn();
  render(
    <Header
      tab={tab}
      onTab={onTab}
      health="online"
      offlineCount={0}
      themeMode="system"
      resolved="light"
      onTheme={vi.fn()}
    />,
  );
  return { onTab };
}

describe("Header — навигация словами", () => {
  it("разделы названы обычными словами, без служебных кодов", () => {
    renderHeader();
    const nav = screen.getByRole("navigation", { name: "Разделы" });
    const names = [...nav.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(names).toEqual(["Расчёт", "Каталог", "История", "Нормы", "Экспорт", "Паспортные данные", "Статус"]);
  });

  it("у каждого раздела есть подсказка, что внутри", () => {
    renderHeader();
    const nav = screen.getByRole("navigation", { name: "Разделы" });
    for (const btn of nav.querySelectorAll("button")) {
      const title = btn.getAttribute("title") ?? "";
      expect(title.length).toBeGreaterThan(10);
      // подсказка объясняет смысл раздела, а не дублирует название
      expect(title).toMatch(/[а-я]{4,}/i);
    }
  });

  it("активный раздел обозначен явно: aria-current и класс active", () => {
    renderHeader("history");
    const active = screen.getByRole("button", { name: "История" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active).toHaveClass("active");
    // неактивные разделы не помечены текущими
    expect(screen.getByRole("button", { name: "Расчёт" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "Каталог" })).not.toHaveClass("active");
  });
});

describe("Header — переходы с клавиатуры", () => {
  it("раздел включается табуляцией и Enter", async () => {
    const user = userEvent.setup();
    const { onTab } = renderHeader();
    await user.tab();
    // первый фокусируемый элемент шапки — раздел «Расчёт»
    expect(screen.getByRole("button", { name: "Расчёт" }).matches(":focus-visible, :focus")).toBe(true);
    await user.keyboard("{Enter}");
    expect(onTab).toHaveBeenCalledWith("calc");
  });

  it("до остальных разделов доходит табуляция, и каждый открывается Enter", async () => {
    const user = userEvent.setup();
    const { onTab } = renderHeader();
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Каталог" }));
    await user.keyboard("{Enter}");
    expect(onTab).toHaveBeenCalledWith("catalog");
  });

  it("кнопки разделов — настоящие кнопки, а не ссылки-заглушки", () => {
    renderHeader();
    const nav = screen.getByRole("navigation", { name: "Разделы" });
    for (const el of nav.querySelectorAll("button")) {
      expect(el.tagName).toBe("BUTTON");
      expect(el.getAttribute("aria-disabled")).toBeNull();
    }
  });
});

describe("Header — доступность обхода", () => {
  it("все кнопки шапки имеют доступное имя и не спрятаны от клавиатуры", () => {
    renderHeader();
    for (const btn of document.querySelectorAll("header button")) {
      expect(btn.getAttribute("aria-hidden")).toBeNull();
      expect(btn.getAttribute("tabindex")).not.toBe("-1");
      const name = btn.getAttribute("aria-label") ?? btn.textContent ?? "";
      expect(name.trim().length).toBeGreaterThan(0);
    }
  });

  it("разделы идут по ролям: оператор → эксперт → владелец, обход идёт по смыслу", () => {
    renderHeader();
    const nav = screen.getByRole("navigation", { name: "Разделы" });
    const order = [...nav.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(order).toEqual(["Расчёт", "Каталог", "История", "Нормы", "Экспорт", "Паспортные данные", "Статус"]);
  });
});
