// K3 приёмки: текстовый поиск модели идёт по всем моделям каталога сервера —
// по номеру, по названию и по типу вагона. Раньше словом находились только
// именованные модели клиентского сида («цистерн» давал 3 совпадения при 366
// цистернах каталога), а остальные модели были доступны лишь фильтром по типу.
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { WagonInfo } from "../../api/types";
import { WagonPicker } from "../WagonPicker";

const COVERED: WagonInfo = {
  wagon_id: "11-217",
  name: "Крытый вагон модели 11-217",
  type: "covered",
  inner: { length: 13844, width: 2764, height: 2737 },
  payload_t: 68,
};

function groupsOf(): [string, string[]][] {
  return [
    ["Крытые вагоны", ["11-217", "11-066"]],
    ["Цистерны", ["15-1001", "15-1002", "15-1003"]],
  ];
}

function renderPicker() {
  const onChange = vi.fn();
  render(<WagonPicker value="11-217" wagon={COVERED} groups={groupsOf()} onChange={onChange} />);
  return onChange;
}

/** Номера моделей в списке выбора вагона (последний select панели). */
function optionIds(): string[] {
  const selects = document.querySelectorAll("select");
  const wagonSelect = selects[selects.length - 1];
  return [...wagonSelect.querySelectorAll("option")].map((o) => (o as HTMLOptionElement).value);
}

/** Счётчик «Найдено моделей» под полями выбора. */
function foundCount(): number {
  const text = screen.getByRole("status").textContent ?? "";
  return Number(/Найдено моделей:\s*(\d+)/.exec(text)?.[1] ?? "-1");
}

describe("WagonPicker — поиск по всем моделям каталога (K3)", () => {
  it("слово типа находит все модели этого типа, а не только именованные", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("Поиск модели вагона"), { target: { value: "цистерн" } });
    // три цистерны каталога без названий в сиде — все найдены
    expect(optionIds()).toEqual(expect.arrayContaining(["15-1001", "15-1002", "15-1003"]));
    // крытый вагон под запросом не остаётся (кроме выбранного — его не теряем)
    expect(optionIds()).not.toContain("11-066");
    expect(foundCount()).toBe(optionIds().length);
  });

  it("поиск по номеру модели точен", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("Поиск модели вагона"), { target: { value: "11-217" } });
    expect(optionIds()).toEqual(["11-217"]);
    expect(foundCount()).toBe(1);
  });

  it("поиск по названию модели из справочника работает", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("Поиск модели вагона"), {
      target: { value: "Крытый вагон модели" },
    });
    expect(optionIds()).toEqual(expect.arrayContaining(["11-217", "11-066"]));
    expect(foundCount()).toBe(2);
  });

  it("фильтр по типу по-прежнему сужает список и считается от каталога", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("Тип вагона"), { target: { value: "Цистерны" } });
    // под фильтром остаются только цистерны каталога — поведение прежнее
    expect(optionIds()).toEqual(["15-1001", "15-1002", "15-1003"]);
    // счётчик варианта фильтра называет число моделей группы каталога
    const typeOptions = [...document.querySelectorAll("select")][0].querySelectorAll("option");
    expect([...typeOptions].map((o) => o.textContent)).toContain("Цистерны (3)");
  });

  it("выбранная модель остаётся в списке под любым фильтром и запросом", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("Поиск модели вагона"), { target: { value: "платформ" } });
    // платформ в этом каталоге нет, но выбранная модель не потерялась
    expect(optionIds()).toEqual(["11-217"]);
  });
});
