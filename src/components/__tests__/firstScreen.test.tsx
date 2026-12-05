// Первый экран панели: что это за сервис, куда идти и какой первый шаг.
// Проверяем легенду и путь — без технических терминов.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FirstScreen } from "../FirstScreen";

describe("FirstScreen — легенда сервиса", () => {
  it("объясняет, что делает панель, словами без технических терминов", () => {
    render(<FirstScreen />);
    expect(screen.getByRole("heading", { level: 2, name: "Что делает эта панель" })).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/схему размещения и крепления груза в вагоне/i);
    // приветствие без жаргона: сервис объясняется обычными словами
    for (const term of [/API/i, /uuid/i, /решател/i, /gейт/i, /JSON/i, /endpoint/i, /HTTP/i, /\bID\b/]) {
      expect(term.test(text), `в приветствии не должно быть «${term.source}»`).toBe(false);
    }
  });

  it("показывает явный путь «выбрать вагон → указать груз → получить план»", () => {
    render(<FirstScreen />);
    const steps = screen.getByRole("list");
    const items = [...steps.querySelectorAll("li")].map((li) => li.textContent ?? "");
    expect(items).toHaveLength(3);
    // порядок шагов именно такой: вагон, груз, расчёт
    expect(items[0]).toMatch(/выберите вагон/i);
    expect(items[1]).toMatch(/укажите груз/i);
    expect(items[2]).toMatch(/нажмите «Рассчитать»/i);
  });

  it("шаги нумерованы списком, а не просто абзацами", () => {
    render(<FirstScreen />);
    const list = screen.getByRole("list");
    expect(list.tagName).toBe("OL");
  });

  it("сохраняет призыв задать комплект и нажать «Рассчитать»", () => {
    render(<FirstScreen />);
    expect(screen.getByText(/Задайте комплект груза слева и нажмите «Рассчитать»/)).toBeInTheDocument();
  });

  it("говорит, что пользователь получит в результате", () => {
    render(<FirstScreen />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/план вагона/i);
    expect(text).toMatch(/порядок погрузки/i);
    expect(text).toMatch(/ведомость крепления/i);
  });
});
