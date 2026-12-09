// Рендер открытого ПС (платформы) в 2D-плане и форме запроса: дверной проём не рисуется,
// характеристики вагона не ломаются без door/inner.height (v2). SSR-рендер — без новых зависимостей.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { Plan2D } from "../Plan2D";
import { RequestForm } from "../RequestForm";
import { WAGONS } from "../../api/client";
import { wagonGeom } from "../../scene/geometry";
import { CONTAINER_PRESETS, itemFromPreset } from "../../api/cargo";
import type { CalcRequest, Plan } from "../../api/types";

const OPEN = WAGONS["13-401"];
const COVERED = WAGONS["11-217"];

const PLAN: Plan = {
  plan_id: "p-open", wagon_id: "13-401",
  placed: [{ type_id: "box-1200", index: 1, x: 0, y: 0, z: 0, orientation: "lwh", length: 1200, width: 800, height: 600, mass: 100 }],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  result_status: "SUCCESS", solver_status: "OPTIMAL", plan_source: "L1",
  gate1_status: "PASSED", gate2_status: "PASSED", failure_reason: [], versions: {},
};

const REQ: CalcRequest = {
  wagon_id: "13-401", goal: "max_fit", time_limit_s: 5,
  items: [{ type_id: "box-600", length: 600, width: 400, height: 400, mass: 20, quantity: 10, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }],
};

function renderForm(wagonId: string) {
  return renderToStaticMarkup(
    <RequestForm req={{ ...REQ, wagon_id: wagonId }} wagon={WAGONS[wagonId]} serverWagons={null}
      running={false} elapsedS={0} onChange={() => {}} onSubmit={() => {}} onCancel={() => {}}
      multiMode={false} onMultiMode={() => {}} onSubmitMulti={() => {}} />,
  );
}

describe("2D-план платформы (type open)", () => {
  it("дверной проём не рисуется, вместо него — борт и габариты пола", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={OPEN} plan={PLAN} />);
    expect(html).not.toContain("дверь");
    expect(html).toContain("борт 500 мм");
    expect(html).toContain("13300×2770 мм (пол)");
  });

  it("у крытого вагона дверь по-прежнему рисуется", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={COVERED} plan={{ ...PLAN, wagon_id: "11-217" }} />);
    expect(html).toContain("дверь 3794×2343");
  });
});

describe("форма запроса: платформа выбирается и описывается без двери", () => {
  it("в select есть группа «Платформы (открытый ПС)» с обеими моделями", () => {
    const html = renderForm("13-401");
    expect(html).toContain("Открытый подвижной состав");
    expect(html).toContain('value="13-401"');
    expect(html).toContain('value="13-4085"');
  });

  it("характеристики платформы: пол и борт, без дверного проёма и высоты кузова", () => {
    const html = renderForm("13-401");
    expect(html).toContain("13300 × 2770 мм");
    expect(html).toContain("высота борта");
    expect(html).not.toContain("дверной проём");
  });

  it("у крытого вагона в форме остаётся дверной проём", () => {
    const html = renderForm("11-217");
    expect(html).toContain("дверной проём");
  });
});


describe("форма: пресеты контейнеров", () => {
  it("в справочнике есть контейнеры с типоразмерами ISO и РФ", async () => {
    // пресеты контейнеров живут в меню «+ Груз» → «Из справочника»
    const user = userEvent.setup();
    render(
      <RequestForm req={{ ...REQ, wagon_id: "13-401" }} wagon={OPEN} serverWagons={null}
        running={false} elapsedS={0} onChange={() => {}} onSubmit={() => {}} onCancel={() => {}}
        multiMode={false} onMultiMode={() => {}} onSubmitMulti={() => {}} />,
    );
    await user.click(screen.getByRole("button", { name: "Добавить груз" }));
    await user.click(screen.getByRole("menuitem", { name: /Из справочника/ }));
    // категория-чип «Контейнеры» и сами типоразмеры в списке
    expect(document.querySelector(".add-cargo-chips")?.textContent).toContain("Контейнеры");
    const list = document.querySelector(".add-cargo-list");
    for (const p of CONTAINER_PRESETS) {
      expect(list?.textContent).toContain(p.title);
    }
  });

  it("пресет контейнера несёт kind и category для контракта сервера", () => {
    const item = itemFromPreset(CONTAINER_PRESETS[0], 24000);
    expect(item.kind).toBe("container");
    expect(item.category).toBe("container");
    expect(item.length).toBe(6058);
  });
});


describe("полувагон (v3): характеристики и рендер", () => {
  it("в справочнике есть полувалон 12-132 типа open/open_kind gondola", () => {
    const g = WAGONS["12-132"];
    expect(g.type).toBe("open");
    expect(g.open_kind).toBe("gondola");
    expect(g.wall_height_mm).toBe(2365);
  });

  it("2D-план полувагона подписывается как кузов со стенками, без двери", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["12-132"]} plan={{ ...PLAN, wagon_id: "12-132" }} />);
    expect(html).not.toContain("дверь");
    expect(html).toContain("полувагон");
  });

  it("геометрия: у полувагона предел высоты — стенки, у платформы — борт", () => {
    const g = wagonGeom(WAGONS["12-132"]);
    expect(g.open).toBe(true);
    expect(g.wallH).toBe(2365);
    expect(g.boardH).toBe(0);
    const p = wagonGeom(WAGONS["13-401"]);
    expect(p.boardH).toBe(500);
    expect(p.wallH).toBe(0);
  });
});
