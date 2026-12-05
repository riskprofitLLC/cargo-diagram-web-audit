// Предупреждения плана (v37) — полное покрытие состояний.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlanWarnings } from "../PlanWarnings";
import type { Plan } from "../../api/types";

const base = {
  plan_id: "local", wagon_id: "12-119", placed: [], unplaced: [],
  fastening: { means: [] }, norms: {}, result_status: "SUCCESS",
  solver_status: "OPTIMAL", plan_source: "L1",
} as unknown as Plan;

describe("PlanWarnings", () => {
  it("не рендерит ничего без предупреждений", () => {
    expect(renderToStaticMarkup(<PlanWarnings plan={base} />)).toBe("");
  });

  it("не рендерит ничего при пустом массиве warnings", () => {
    const plan = { ...base, warnings: [] };
    expect(renderToStaticMarkup(<PlanWarnings plan={plan} />)).toBe("");
  });

  it("выводит предупреждение об истёкшем сроке службы", () => {
    const plan = {
      ...base,
      warnings: [{ code: "СРОК_СЛУЖБЫ_ИСТЁК", objects: ["12-119"], value: 35 }],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("Предупреждения");
    expect(html).toContain("12-119");
    expect(html).toContain("истёк");
    expect(html).toContain("35");
    expect(html).toContain("СТО РЖД 1.09.004-2007");
  });

  it("выводит предупреждение о заканчивающемся сроке службы", () => {
    const plan = {
      ...base,
      warnings: [{ code: "СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ", objects: ["11-066"], value: 3 }],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("11-066");
    expect(html).toContain("остаток срока службы");
    expect(html).toContain("3");
  });

  it("неизвестный код — читаемый текст, а сырый код уходит в подсказку", () => {
    const plan = {
      ...base,
      warnings: [{ code: "UNKNOWN_CODE", objects: ["X"], value: 1 }],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("предупреждение сервера без расшифровки");
    expect(html).toContain('title="UNKNOWN_CODE"');
  });

  it("предупреждение без кода — общая формулировка", () => {
    const plan = { ...base, warnings: [{ objects: ["X"] }] } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("предупреждение");
    expect(html).not.toContain("undefined");
  });

  it("выводит несколько предупреждений", () => {
    const plan = {
      ...base,
      warnings: [
        { code: "СРОК_СЛУЖБЫ_ИСТЁК", objects: ["12-119"], value: 35 },
        { code: "СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ", objects: ["11-066"], value: 2 },
      ],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("12-119");
    expect(html).toContain("11-066");
  });

  it("доступность: секция с заголовком h2", () => {
    const plan = {
      ...base,
      warnings: [{ code: "СРОК_СЛУЖБЫ_ИСТЁК", objects: ["12-119"], value: 35 }],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("<h2>Предупреждения</h2>");
    expect(html).toContain("panel plan-warnings");
  });
});
describe("PlanWarnings — предупреждения с действием (v76)", () => {
  it("заканчивающийся срок службы — с действием", () => {
    const plan = {
      ...base,
      warnings: [{ code: "СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ", objects: ["11-066"], value: 3 }],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("запланируйте осмотр и продление срока");
  });

  it("неизвестный код — с действием (передать разработчикам)", () => {
    const plan = {
      ...base,
      warnings: [{ code: "UNKNOWN_CODE", objects: ["X"], value: 1 }],
    } as unknown as Plan;
    const html = renderToStaticMarkup(<PlanWarnings plan={plan} />);
    expect(html).toContain("передайте код разработчикам");
  });
});
