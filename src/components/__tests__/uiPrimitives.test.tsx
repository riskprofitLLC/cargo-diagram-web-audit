// Базовые UI-примитивы (Field, StatusRow, Panel) и карточки метрик/норм:
// поведение, а не разметка ради разметки.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Field } from "../ui/Field";
import { StatusRow } from "../ui/StatusRow";
import { Panel } from "../ui/Panel";
import { MetricCard, PlanMetrics } from "../MetricCard";
import { NormsChecks } from "../NormsChecks";
import type { Plan } from "../../api/types";

describe("Field", () => {
  it("показывает подпись и содержимое", () => {
    render(<Field label="Масса места"><input aria-label="масса" /></Field>);
    expect(screen.getByText("Масса места")).toBeInTheDocument();
    expect(screen.getByLabelText("масса")).toBeInTheDocument();
  });

  it("без hint кнопки-подсказки нет, с hint — есть", () => {
    const { rerender } = render(<Field label="Поле"><input /></Field>);
    expect(screen.queryByRole("button", { name: "пояснение" })).not.toBeInTheDocument();
    rerender(<Field label="Поле" hint="пояснение к полю"><input /></Field>);
    expect(screen.getByRole("button", { name: "пояснение" })).toBeInTheDocument();
  });

  it("ошибка показывается только при наличии error", () => {
    const { rerender } = render(<Field label="Поле"><input /></Field>);
    expect(screen.queryByText("обязательное поле")).not.toBeInTheDocument();
    rerender(<Field label="Поле" error="обязательное поле"><input /></Field>);
    expect(screen.getByText("обязательное поле")).toBeInTheDocument();
  });
});

describe("StatusRow", () => {
  it("по умолчанию role=status и нейтральный тон без модификаторов", () => {
    const { container } = render(<StatusRow>готово</StatusRow>);
    const el = screen.getByRole("status");
    expect(el).toHaveClass("statusbar");
    expect(el).not.toHaveClass("warn");
    expect(el).not.toHaveClass("fail");
    expect(container.querySelector(".statusbar")).toBe(el);
  });

  it("tone=warn и tone=bad добавляют класс тона", () => {
    const { rerender } = render(<StatusRow tone="warn">внимание</StatusRow>);
    expect(screen.getByRole("status")).toHaveClass("warn");
    rerender(<StatusRow tone="bad">отказ</StatusRow>);
    expect(screen.getByRole("status")).toHaveClass("fail");
  });

  it("role=alert переопределяет роль по умолчанию", () => {
    render(<StatusRow role="alert">ошибка</StatusRow>);
    expect(screen.getByRole("alert")).toHaveTextContent("ошибка");
  });
});

describe("Panel", () => {
  it("без title шапка не рендерится, тело с отступами по умолчанию", () => {
    const { container } = render(<Panel>содержимое</Panel>);
    expect(container.querySelector(".head")).toBeNull();
    expect(container.querySelector(".body.pad")).toHaveTextContent("содержимое");
  });

  it("с title рендерит заголовок и действия со spacer", () => {
    render(<Panel title="Заголовок" actions={<button>действие</button>}>тело</Panel>);
    expect(screen.getByRole("heading", { name: "Заголовок" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "действие" })).toBeInTheDocument();
  });

  it("pad=false убирает отступы тела, className дописывается к секции", () => {
    const { container } = render(<Panel pad={false} className="extra">тело</Panel>);
    expect(container.querySelector(".body")).not.toHaveClass("pad");
    expect(container.querySelector("section")).toHaveClass("panel", "extra");
  });
});

describe("MetricCard", () => {
  it("показывает значение, подпись и подсказку", () => {
    render(<MetricCard value="42" label="мест" title="подсказка" />);
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("мест")).toBeInTheDocument();
    expect(screen.getByTitle("подсказка")).toBeInTheDocument();
  });
});

const basePlan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [
    { type_id: "a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", length: 1000, width: 800, height: 500, mass: 1000 },
    { type_id: "a", index: 2, x: 0, y: 0, z: 500, orientation: "xyz", length: 1000, width: 800, height: 500, mass: 1000 },
    { type_id: "b", index: 3, x: 0, y: 0, z: 0, orientation: "xyz", length: 1000, width: 800, height: 500, mass: 500 },
  ],
  unplaced: [{ type_id: "c", quantity: 2 }],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  result_status: "PARTIALLY_PLACED",
  solver_status: "OPTIMAL",
  plan_source: "L1",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [],
  warnings: [],
  versions: {},
} as unknown as Plan;

describe("PlanMetrics", () => {
  it("считает размещённые, неразмещённые, ярусы и заполнение грузоподъёмности", () => {
    render(<PlanMetrics plan={basePlan} payloadT={10} />);
    // 3 размещено из 5 (3 + 2 неразмещённых)
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("размещено мест из 5")).toBeInTheDocument();
    // масса 2500 кг из 10 т = 25.0 %
    expect(screen.getByText("25.0 %")).toBeInTheDocument();
    // два яруса: z=0 и z=500
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("без грузоподъёмности заполнение не выдумывается — прочерк", () => {
    render(<PlanMetrics plan={basePlan} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("вес груза")).toBeInTheDocument();
  });

  it("без неразмещённых подпись «размещено мест» без общего числа", () => {
    const plan = { ...basePlan, unplaced: [] } as Plan;
    render(<PlanMetrics plan={plan} payloadT={10} />);
    expect(screen.getByText("размещено мест")).toBeInTheDocument();
  });
});

describe("NormsChecks", () => {
  const planWith = (checks: unknown[]): Plan =>
    ({ ...basePlan, norms: { ...basePlan.norms, checks } } as unknown as Plan);

  it("пустой перечень проверок — честное сообщение вместо пустого списка", () => {
    render(<NormsChecks plan={planWith([])} />);
    expect(screen.getByText(/Сервер не прислал построчный перечень/)).toBeInTheDocument();
  });

  it("проверка со статусом PASSED — чип «проверена» и подпись нормы", () => {
    render(<NormsChecks plan={planWith([{ name: "ГЛАВА_11_ПРОВЕРКА_ГАБАРИТОВ", status: "PASSED" }])} />);
    expect(screen.getByText("пройдена")).toBeInTheDocument();
    expect(screen.getByText(/габарит/i)).toBeInTheDocument();
  });

  it("строка промежуточного расчёта (без статуса и имени) — чип «промежуточный расчёт», без подписи", () => {
    render(<NormsChecks plan={planWith([{ formula: "a + b", result_mm: 451.34 }])} />);
    expect(screen.getByText("промежуточный расчёт")).toBeInTheDocument();
    expect(screen.getByText(/451\.3 мм/)).toBeInTheDocument();
  });

  it("неприменимость с указанием вагона дописывает вид вагона", () => {
    render(
      <NormsChecks
        plan={planWith([{ name: "X", status: "NOT_APPLICABLE", not_applicable: "вне области применимости: только крытые" }])}
        wagonType="open"
        openKind="gondola"
      />,
    );
    expect(screen.getByText(/этот вагон — полувагон/)).toBeInTheDocument();
  });

  it("отказная проверка получает чип bad", () => {
    const { container } = render(
      <NormsChecks plan={planWith([{ name: "ГЛАВА_11_ПРОВЕРКА_ЦТ", status: "FAILED" }])} />,
    );
    expect(container.querySelector(".chip.bad")).not.toBeNull();
  });
});
