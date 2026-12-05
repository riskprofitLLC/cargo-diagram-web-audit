// Сквозная проверка терминологии панелей результатов (v77): в видимом тексте
// нет сырых кодов сервера и сокращений без расшифровки (ЦТ, УГР, L1/L2, ГЛАВА_*).
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { StatusBar } from "../StatusBar";
import { SequenceTable } from "../SequenceTable";
import { MultiSummary } from "../MultiSummary";
import { Plan2D } from "../Plan2D";
import type { Plan, MultiWagonResult, WagonInfo } from "../../api/types";

const PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [{ type_id: "box-600x400x400", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", mass: 100 }],
  unplaced: [{ type_id: "box-600x400x400", quantity: 2, reason: "does_not_fit" }],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: {
    norms_status: "PASSED",
    compliance_status: "NON_TYPICAL",
    checks: [{ name: "ГЛАВА_11_ПРОВЕРКА_ЦТ", status: "PASSED", detail: "ок" }],
  },
  result_status: "PARTIALLY_PLACED",
  solver_status: "FEASIBLE",
  plan_source: "L1+L2",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [],
  warnings: [],
  versions: {},
};

/** План с грузом из справочника (код пресета) и со своим названием — оба случая подписи. */
const PLAN_MIXED: Plan = {
  ...PLAN,
  placed: [
    { type_id: "cont-20ft-iso", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", mass: 100 },
    { type_id: "ящик с инструментом", index: 2, x: 0, y: 0, z: 600, orientation: "xyz", mass: 100 },
  ],
};

const WAGON: WagonInfo = {
  wagon_id: "11-217",
  name: "Крытый вагон 11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "middle" },
  payload_t: 68,
};

describe("Терминология панелей результатов (v77)", () => {
  it("StatusBar: нет сырых кодов источника и имён проверок в тексте", () => {
    render(<StatusBar plan={PLAN} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("источник плана: рассчитано решателем с дорешиванием");
    expect(text).not.toMatch(/источник.*L1\+L2/);
    expect(text).toContain("глава 11 — проверка центра тяжести груза");
    expect(text).not.toContain("ГЛАВА_11_ПРОВЕРКА_ЦТ");
    expect(text).toContain("потому что не влезает по габаритам");
  });

  it("SequenceTable: частичный план объяснён словами с причиной", () => {
    render(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Размещена часть груза");
    expect(text).toContain("не влезает по габаритам");
    expect(text).not.toContain("does_not_fit");
  });

  it("SequenceTable: тип груза из справочника — названием, свой код остаётся в подсказке", () => {
    render(<SequenceTable plan={PLAN_MIXED} highlight={null} onHover={() => {}} />);
    const text = document.body.textContent ?? "";
    // название из справочника вместо кода пресета
    expect(text).toContain("Контейнер 20 футов");
    expect(text).not.toContain("cont-20ft-iso");
    // своё название груза не трогаем
    expect(text).toContain("ящик с инструментом");
    // сырой код пресета — в подсказке строки для трассировки к плану
    expect(document.querySelector('td[title="cont-20ft-iso"]')?.textContent).toBe("Контейнер 20 футов");
  });

  it("SequenceTable: внутренний код типа — родом, габаритами и массой, а не кодом", () => {
    const plan: Plan = {
      ...PLAN_MIXED,
      placed: [
        {
          type_id:
"cargo-1",
index:
1,
x:
0,
y:
0,
z:
0,
orientation:
"xyz",
length:
600,
width:
400,
height:
400,
mass:
100,
        },
      ],
    };
    render(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
    const text = document.body.textContent ?? "";
    // сырой код в разметку не попадает
    expect(text).not.toContain("cargo-1");
    // вместо кода — человекочитаемые род, габариты и масса
    expect(text).toContain("600×400×400 мм");
    expect(text).toContain("100 кг");
    // точный код остаётся в подсказке строки для трассировки к плану
    expect(document.querySelector('td[title="cargo-1"]')).not.toBeNull();
  });

  it("SequenceTable: в списке «не вошло» тип груза тоже названием", () => {
    const plan: Plan = {
      ...PLAN_MIXED,
      unplaced: [{ type_id: "cont-20ft-iso", quantity: 1, reason: "does_not_fit" }],
    };
    render(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Контейнер 20 футов");
    expect(text).not.toContain("cont-20ft-iso");
  });

  it("MultiSummary: ЦМ-943 расшифрован, причины — словами", () => {
    const multi: MultiWagonResult = {
      wagon_id: "11-217",
      total_wagons: 1,
      estimated_min: 1,
      all_placed: false,
      plans: [PLAN],
      unplaced: [{ type_id: "box", quantity: 1, reason: "overload" }],
    };
    render(<MultiSummary multi={multi} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("правилам перевозки грузов (ТУ ЦМ-943, глава 10)");
    expect(text).toContain("перегруз вагона");
    expect(text).not.toContain("overload");
  });

  it("MultiSummary: не поместившийся груз из справочника — названием", () => {
    const multi: MultiWagonResult = {
      wagon_id: "11-217",
      total_wagons: 1,
      estimated_min: 1,
      all_placed: false,
      plans: [],
      unplaced: [{ type_id: "cont-20ft-iso", quantity: 2, reason: "does_not_fit" }],
    };
    render(<MultiSummary multi={multi} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Контейнер 20 футов×2");
    expect(text).not.toContain("cont-20ft-iso");
  });

  it("Plan2D: центр тяжести подписан без аббревиатуры ЦТ", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGON} plan={PLAN} />);
    expect(html).toContain("центр тяжести груза: 0.1 т");
    expect(html).not.toMatch(/>ЦТ[\s<]/);
  });

  it("Plan2D: ярусы подписаны высотой в мм, а не координатой z", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGON} plan={PLAN_MIXED} />);
    expect(html).toContain("ярус 1 (высота 600 мм)");
    expect(html).not.toContain("z=600");
  });

  it("SequenceTable: положение груза словами, код ориентации — в подсказке", () => {
    const plan: Plan = {
      ...PLAN,
      placed: [{ type_id: "box-600x400x400", index: 1, x: 0, y: 0, z: 0, orientation: "zyx", mass: 100 }],
    };
    render(<SequenceTable plan={plan} highlight={null} onHover={() => {}} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("высота по ходу поезда, обратный порядок сторон");
    expect(text).not.toContain("zyx");
    // подсказка начинается словами, код поворота идёт в конце
    expect(document.querySelector('td[title^="высота по ходу поезда"]')).not.toBeNull();
    expect(document.querySelector('td[title$="код сервера: zyx"]')).not.toBeNull();
  });

  it("Plan2D: место из справочника названо названием, код — в подсказку", () => {
    const plan: Plan = {
      ...PLAN,
      placed: [{ type_id: "cont-20ft-iso", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", mass: 100 }],
    };
    const { container } = render(<Plan2D wagon={WAGON} plan={plan} />);
    const place = container.querySelector('g[role="img"]');
    expect(place).toHaveAttribute("aria-label", "место 1: Контейнер 20 футов, 0×0 мм");
    expect(container.textContent).not.toContain("cont-20ft-iso");
  });
});
