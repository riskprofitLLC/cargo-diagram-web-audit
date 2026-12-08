// Последовательность погрузки: сортировка по index, hover, колонки.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SequenceTable } from "../SequenceTable";
import type { Plan } from "../../api/types";

const PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [
    { type_id: "box3", index: 3, x: 5000, y: 300, z: 600, orientation: "xyz" },
    { type_id: "box1", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz" },
    { type_id: "box2", index: 2, x: 3000, y: 1000, z: 0, orientation: "xyz" },
  ],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  result_status: "SUCCESS",
  solver_status: "OPTIMAL",
  plan_source: "L1",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [],
  warnings: [],
  versions: {},
};

describe("SequenceTable", () => {
  it("сортирует строки по index (от 1 к N)", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    const firstTd = html.indexOf("<td>1</td>");
    const secondTd = html.indexOf("<td>2</td>");
    const thirdTd = html.indexOf("<td>3</td>");
    expect(firstTd).toBeLessThan(secondTd);
    expect(secondTd).toBeLessThan(thirdTd);
  });

  it("рендерит заголовки таблицы", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    expect(html).toContain("Порядок");
    expect(html).toContain("Тип груза");
    expect(html).toContain("Вдоль вагона, мм");
    expect(html).toContain("Поперёк вагона, мм");
    expect(html).toContain("Высота от пола, мм");
    expect(html).toContain("Поворот груза");
  });

  it("колонка высоты называет опору по устройству вагона плана", () => {
    // у цистерны пола нет: «Высота от пола» рядом с «пола нет» в нормах —
    // противоречие двух блоков одного экрана
    const tank = renderToStaticMarkup(
      <SequenceTable plan={PLAN} highlight={null} onHover={() => {}} wagonType="tank" />,
    );
    expect(tank).toContain("Высота от дна котла, мм");
    expect(tank).not.toContain("Высота от пола");
    // крытый вагон остаётся с полом
    const covered = renderToStaticMarkup(
      <SequenceTable plan={PLAN} highlight={null} onHover={() => {}} wagonType="covered" />,
    );
    expect(covered).toContain("Высота от пола, мм");
  });

  it("подсвечивает строку с highlight", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={2} onHover={() => {}} />);
    expect(html).toContain("hl");
  });

  it("в «Не вошло» рядом с причиной — что изменить", () => {
    const plan = {
      ...PLAN,
      result_status: "PARTIALLY_PLACED" as const,
      unplaced: [{ type_id: "box", quantity: 2, reason: "overload" }],
    };
    const html = renderToStaticMarkup(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
    // причина словами
    expect(html).toContain("перегруз вагона");
    // действие из UNPLACED_ACTION
    expect(html).toContain("Что сделать: разделите груз на две партии или выберите вагон грузоподъёмнее");
  });

  it("объясняет практический смысл порядка погрузки", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} hasDoor />);
    // зачем такое порядок: проход к двери и опора раньше опираемого
    expect(html).toContain("Зачем такой порядок");
    expect(html).toContain("иначе оно запрёт проход");
    expect(html).toContain("служит опорой, ставят раньше груза, который на него опирается");
  });

  it("объясняет порядок погрузки и как пользоваться таблицей", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} hasDoor />);
    // логика порядка словами
    expect(html).toContain("Порядок загрузки: сначала дальние от двери места");
    // практика: грузить по возрастанию номера, номера те же, что на плане
    expect(html).toContain("грузите строго по возрастанию номера");
    expect(html).toContain("Номер места тот же, что на плане сверху и в ведомости крепления");
  });

  it("пустой план показывает сообщение", () => {
    const emptyPlan = { ...PLAN, placed: [] };
    const html = renderToStaticMarkup(<SequenceTable plan={emptyPlan} highlight={null} onHover={() => {}} />);
    expect(html).toContain("Пустой план — нет размещённых мест.");
  });

  it("частично размещённый план показывает статус", () => {
    const partialPlan = { ...PLAN, placed: [], result_status: "PARTIALLY_PLACED" as const };
    const html = renderToStaticMarkup(<SequenceTable plan={partialPlan} highlight={null} onHover={() => {}} />);
    expect(html).toContain("Размещена часть груза — остальное не поместилось");
    expect(html).toContain("Груз не размещён — проверьте параметры и повторите расчёт.");
  });

  it("показывает недоступные места с причинами", () => {
    const planWithUnplaced = {
      ...PLAN,
      unplaced: [
        { type_id: "box", quantity: 5, reason: "does_not_fit" },
        { type_id: "box2", quantity: 2, reason: "no_support" },
        { type_id: "box3", quantity: 1, reason: "weird_reason" },
      ],
    };
    render(<SequenceTable plan={planWithUnplaced} highlight={null} onHover={() => {}} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    // причины человекочитаемые (unplacedText), а не сырые коды сервера
    expect(items[0]).toHaveTextContent("box: 5 шт — не влезает по габаритам");
    expect(items[1]).toHaveTextContent("box2: 2 шт — нет опоры снизу");
    // неизвестная причина — фразой на виду, сырой код в подсказке строки
    expect(items[2]).toHaveTextContent("причина не расшифрована");
    expect(items[2]).not.toHaveTextContent("weird_reason");
  });

it("невошедшее место думпкара названо родом из кода, а не сырым идентификатором", () => {
  // приёмка зоны «думпкар», третий круг: частичный план думпкара отдаёт unplaced
  // с type_id номенклатуры сервера («dump-ore») — список «Не вошло» печатал его
  // сырым, хотя последовательность тот же груз называет словом
  const planWithUnplaced = {
    ...PLAN,
    unplaced: [{ type_id: "dump-ore", quantity: 2, reason: "does_not_fit" }],
  };
  render(<SequenceTable plan={planWithUnplaced} highlight={null} onHover={() => {}} />);
  const items = screen.getAllByRole("listitem");
  expect(items[0]).toHaveTextContent("груз думпкара");
  expect(items[0]).not.toHaveTextContent("dump-ore");
});

it("невошедшее место без причины (мультивагон) — честный факт, а не «неизвестный код»", () => {
    // /v1/calc/multi отдаёт unplaced без reason: врать про разработчиков нельзя
    const planWithUnplaced = {
      ...PLAN,
      unplaced: [{ type_id: "box", quantity: 5 }],
    };
    render(<SequenceTable plan={planWithUnplaced} highlight={null} onHover={() => {}} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("причина не названа сервером");
    expect(items[0]).not.toHaveTextContent("не расшифрована");
});

it("клавиатурная навигация: таблица — одна остановка Tab, стрелки ведут активную строку", () => {
    const seen: (number | null)[] = [];
    render(<SequenceTable plan={PLAN} highlight={null} onHover={(i) => seen.push(i)} />);
    const grid = screen.getByRole("grid");
    expect(grid).toHaveAttribute("tabindex", "0");
    // строки не табулируются по одной: в реальном плане их сотни
    expect(document.querySelectorAll('[tabindex="0"]').length).toBe(1);
    fireEvent.focus(grid);
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-1");
    expect(seen).toContain(1);
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-2");
    fireEvent.keyDown(grid, { key: "Enter" });
    expect(seen).toContain(2);
  });

  it("клавиатурная навигация: Home и End переводят на крайние строки", () => {
    const seen: (number | null)[] = [];
    render(<SequenceTable plan={PLAN} highlight={null} onHover={(i) => seen.push(i)} />);
    const grid = screen.getByRole("grid");
    fireEvent.focus(grid);
    fireEvent.keyDown(grid, { key: "End" });
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-3");
    fireEvent.keyDown(grid, { key: "Home" });
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-1");
  });

  it("активная с клавиатуры строка подсвечена и отмечена как выбранная", () => {
    render(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    const grid = screen.getByRole("grid");
    fireEvent.focus(grid);
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    const active = document.getElementById("seq-row-2");
    expect(active).toHaveClass("hl");
    expect(active).toHaveAttribute("aria-selected", "true");
  });

  it("сортировка по index: разные index — правильный порядок", () => {
    const plan = {
      ...PLAN,
      placed: [
        { type_id: "third", index: 3, x: 5000, y: 300, z: 600, orientation: "xyz" },
        { type_id: "first", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz" },
        { type_id: "second", index: 2, x: 3000, y: 1000, z: 0, orientation: "xyz" },
      ],
    };
    const html = renderToStaticMarkup(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
    const firstIdx = html.indexOf("first");
    const secondIdx = html.indexOf("second");
    const thirdIdx = html.indexOf("third");
    expect(firstIdx).toBeLessThan(secondIdx);
    expect(secondIdx).toBeLessThan(thirdIdx);
  });

  it("дальнее от двери раньше: большее x (для крытого вагона) → раньше в последовательности", () => {
    const plan = {
      ...PLAN,
      placed: [
        { type_id: "near_door", index: 1, x: 2000, y: 500, z: 0, orientation: "xyz" },
        { type_id: "far_end", index: 2, x: 12000, y: 500, z: 0, orientation: "xyz" },
      ],
    };
    const html = renderToStaticMarkup(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
    const nearIdx = html.indexOf("near_door");
    const farIdx = html.indexOf("far_end");
    expect(nearIdx).toBeLessThan(farIdx);
  });

  it("рендерит все колонки: index, type_id, x, y, z, orientation", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    expect(html).toContain("1");
    expect(html).toContain("2");
    expect(html).toContain("3");
    expect(html).toContain("1000");
    expect(html).toContain("3000");
    expect(html).toContain("5000");
    expect(html).toContain("600");
    // положение груза — словами, сырой код ориентации только в подсказке (v77)
    expect(html).toContain("длина по ходу поезда");
    // подсказка начинается словами и заканчивается кодом сервера
    expect(html).toMatch(/title="длина по ходу поезда — как повёрнут груз[^"]*код сервера: xyz"/);
  });

  it("до фокуса активная строка не названа, Enter без фокуса не подсвечи", () => {
    const seen: (number | null)[] = [];
    render(<SequenceTable plan={PLAN} highlight={null} onHover={(i) => seen.push(i)} />);
    const grid = screen.getByRole("grid");
    expect(grid).not.toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(grid, { key: "Enter" });
    expect(seen).toEqual([]);
  });

  it("повторный фокус таблицы держит активную строк", () => {
    render(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    const grid = screen.getByRole("grid");
    fireEvent.focus(grid);
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-2");
    // фокус ушёл и вернулся на таблицу — активная строка сохраняется
    fireEvent.focus(grid);
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-2");
  });

  it("Стрелк", () => {
    const seen: (number | null)[] = [];
    render(<SequenceTable plan={PLAN} highlight={null} onHover={(i) => seen.push(i)} />);
    const grid = screen.getByRole("grid");
    // стрелка до фокуса: обход начинается с первой строки, а не с места потери фокуса
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    expect(grid).toHaveAttribute("aria-activedescendant", "seq-row-1");
    expect(seen).toContain(1);
  });
});
describe("SequenceTable — порядок погрузки словами (v76)", () => {
  it("показывает пояснение порядка: от торцов к двери, опора раньше опираемого", () => {
    render(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} hasDoor />);
    expect(screen.getByText(/сначала дальние от двери места у торцов вагона/)).toBeInTheDocument();
    expect(screen.getByText(/загружают раньше того, что на него опирается/)).toBeInTheDocument();
  });

  it("у вагона без проёма подсказка порядка не называет дверь (v90)", () => {
    // платформа, полувагон, цистерна, хоппер, думпкар проёма не имеют: слова о
    // двери описывали бы то, чего в вагоне нет
    const tankPlan = { ...PLAN , wagon_id : "15-1755" };
    render(<SequenceTable plan={tankPlan} highlight={null} onHover={() => {}} hasDoor={false} />);
    expect(screen.queryByText(/двер/i)).not.toBeInTheDocument();
    expect(screen.getByText(/места укладывают от торцов вагона к его середине/)).toBeInTheDocument();
    expect(screen.getByText(/дальнее от торца место кладут первым/)).toBeInTheDocument();
  });

  it("модель вне справочника — нейтральная подсказка без слов о двери (v90)", () => {
    // о проёме неизвестной модели ничего не утверждаем ни в одну сторону
    const unknownPlan = { ...PLAN , wagon_id : "99-9999" };
    render(<SequenceTable plan={unknownPlan} highlight={null} onHover={() => {}} />);
    expect(screen.queryByText(/двер/i)).not.toBeInTheDocument();
  });

  it("статус частичного плана объясняет, что остальное не поместилось", () => {
    const partialPlan = { ...PLAN, result_status: "PARTIALLY_PLACED" as const };
    render(<SequenceTable plan={partialPlan} highlight={null} onHover={() => {}} />);
    expect(screen.getByText(/остальное не поместилось/)).toBeInTheDocument();
    expect(screen.queryByText("PARTIALLY_PLACED")).not.toBeInTheDocument();
  });

  it("колонка поворота груза имеет подсказку вместо жаргона", () => {
    const html = renderToStaticMarkup(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    expect(html).toContain("Поворот груза");
    expect(html).toContain("порядок сторон");
    expect(html).not.toContain(">ориентация<");
  });
});
