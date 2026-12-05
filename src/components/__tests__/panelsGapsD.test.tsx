// SequenceTable, FasteningPanel, NormsPanel, Plan2D: ветви, не закрытые базовыми наборами.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { SequenceTable } from "../SequenceTable";
import { FasteningPanel } from "../FasteningPanel";
import { NormsPanel } from "../NormsPanel";
import { Plan2D } from "../Plan2D";
import type { Plan, WagonInfo } from "../../api/types";

const WAGON: WagonInfo = {
  wagon_id:
"11-217", type:
"covered",
  inner:
{ length:
13844, width:
2764, height:
2737 },
  door:
{ width:
3794, height:
2343, position:
"center_side" },
  payload_t:
68,
};

function plan(over: Partial<Plan> = {}, placed?: Plan["placed"]): Plan {
  return {
    plan_id:
"p1", wagon_id:
"11-217",
    placed: placed ?? [
      { type_id:
"box-a", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800, height:
600, mass:
100 },
      { type_id:
"box-b", index:
2, x:
2000, y:
0, z:
600, orientation:
"yxz", length:
900, width:
700, height:
500 },
    ],
    unplaced: [],
    fastening: { means: [], sequence_ok: true,
tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status:"NON_TYPICAL", checks: [] },
    result_status:"SUCCESS", solver_status:"OPTIMAL", plan_source:"L1",
    gate1_status:"PASSED", gate2_status:"PASSED",
    failure_reason:[], versions:{},
    ...over,
  };
}

describe("SequenceTable — статуты и неразмещённые места", () => {
  it.each([
    ["PARTIALLY_PLACED",
"Размещена часть груза — остальное не поместилось (причины — в списке «Не вошло»)"],
    ["FAILED",
"Расчёт не удался — причины отказа в строке статуса ниже"],
    ["NEEDS_DATA",
"Требуются дополнительные данные для расчёта — дополните заявку"],
    ["NO_PLAN",
"План не построен"],
  ] as const)("статус %s показывается подписью в шапке", (status, text) => {
    render(<SequenceTable plan={plan({ result_status:
status })} highlight={null} onHover={() => {}} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("неразмещённое место выводится человекочитаемой причиной", () => {
    const p = plan({
      unplaced:
[{ type_id:
"box-c", quantity:
3, reason:
"does_not_fit" }],
    });
    render(<SequenceTable plan={p} highlight={null} onHover={() => {}} />);
    const list = document.querySelector(".unplaced-section");
    expect(list?.textContent).toContain("box-c");
    expect(list?.textContent).toContain("не влезает по габаритам");
  });

  it("пустой план с неуспехом — понятная причина", () => {
    render(<SequenceTable plan={plan({ result_status:
"FAILED" }, [])} highlight={null} onHover={() => {}} />);
    expect(screen.getByText(/Груз не размещён/)).toBeInTheDocument();
  });

  it("пустой план с unplaced называет причину сервера, а не общий совет (v107)", () => {
    // у хоппера без размеченной геометрии весь груз уходит в unplaced, строк
    // таблицы нет — и раньше раздел «Не вошло» не рисовался вовсе: экран говорил
    // только «проверьте параметры», хотя причина в устройстве вагона
    const p = plan({ result_status: "PARTIALLY_PLACED" }, []);
    p.unplaced = [{ type_id: "зерно", quantity: 5, reason: "геометрия кузова не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА): размещение отдельных мест в хоппере неприменимо" }];
    render(<SequenceTable plan={p} highlight={null} onHover={() => {}} />);
    expect(screen.getByText(/Груз не размещён/)).toBeInTheDocument();
    expect(screen.getByText(/геометрия кузова не размечена/)).toBeInTheDocument();
    expect(screen.getByText(/зерно/)).toBeInTheDocument();
    expect(screen.getByText(/5 шт/)).toBeInTheDocument();
  });

  it("hover/focus/клавиатура синхронизируют подсветку", async () => {
    const seen: (number | null)[] = [];
    render(<SequenceTable plan={plan()} highlight={null} onHover={(i) => seen.push(i)} />);
    const row = screen.getAllByRole("row")[1];
    await userEvent.hover(row);
    await userEvent.unhover(row);
    fireEvent.focus(row);
    fireEvent.blur(row);
    fireEvent.keyDown(row, { key:
"Enter" });
    fireEvent.keyDown(row, { key:
" " });
    expect(seen).toContain(1);
  });

  it("успешный план показывает статус в шапке последовательности", () => {
    render(<SequenceTable plan={plan()} highlight={null} onHover={() => {}} />);
    expect(screen.getByText("План полностью размещён — весь груз вошёл")).toBeInTheDocument();
  });
});

describe("FasteningPanel — fallback и предупреждения", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("план с means, но пустая ведомость → предупреждение и fallback-список", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      plan_id:
"p1", wagon_id:
"11-217", result_status:
"SUCCESS",
      gate1:
"PASSED", gate2:
"PASSED", norms:
"PASSED",
      hardware_mass_kg:
0, means:
[], sequence:
[1,
2],
    }), { status:
200 })));
    const p = plan({
      fastening:
{ means:
[{ type:
"распорная рама", gap_mm:
250, required_force_t:
12, section_mm:
[100,
75] }], sequence_ok:
true, tie_points_ok:
true },
    });
    render(<FasteningPanel plan={p} />);
    await waitFor(() => expect(screen.getByText(/В плане есть средства/)).toBeInTheDocument());
    expect(screen.getByText(/зазор 250 мм/)).toBeInTheDocument();
    expect(screen.getByText(/усилие 12 тс/)).toBeInTheDocument();
    expect(screen.getByText(/сечение 100×75 мм/)).toBeInTheDocument();
  });

  it("нет точек привязки → предупреждение СМГС", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      plan_id:"p1", means:[], hardware_mass_kg:0,
}), { status:200 })));
render(<FasteningPanel plan={plan({ fastening:{ means:[], sequence_ok:false, tie_points_ok:false } })} />);
await waitFor(() => expect(screen.getByText(/нет точек привязки/)).toBeInTheDocument());
});

it(
"проверка крепления не пройдена → предупреждение о креплении",
async () => {
vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
plan_id:"p1", means:[], hardware_mass_kg:0,
}), { status:200 })));
render(<FasteningPanel plan={plan({ gate2_status:"FAILED" })} />);
await waitFor(() => expect(screen.getByText(/проверка крепления по правилам перевозки не пройдена/)).toBeInTheDocument());
});

it(
"строка ведомости с пустыми полями → прочерки",
async () => {
vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
plan_id:"p1", hardware_mass_kg:120,
means:[{ "средство":"доска","сечение_мм":"","длина_мм":null,"количество":null,"усилие_тс":null,"гвозди":"","проволока_мм":null,"места":"1","нормпункт":"" }],
}), { status:200 })));
render(<FasteningPanel plan={plan()} />);
await waitFor(() => expect(screen.getByText("доска")).toBeInTheDocument());
const cells = screen.getAllByText("—");
expect(cells.length).toBeGreaterThan(4);
});
});

describe("NormsPanel — данные из плана", () => {
  it("главы берутся из checks плана (name/chapter/id)", () => {
    const p = plan({
      norms:
{ norms_status:
"VIOLATION", compliance_status:
"NON_TYPICAL",
        checks:
[{ name:
"гл. 11" }, { chapter:
"гл. 2" }, { id:
"гл. 9" }, { foo:
"нет имени" }] },
    });
    render(<NormsPanel plan={p} wagonId="11-217" kind="covered" />);
    expect(screen.getByText("гл. 11")).toBeInTheDocument();
    expect(screen.getByText("гл. 2")).toBeInTheDocument();
    expect(screen.getByText("гл. 9")).toBeInTheDocument();
    // запись без имени/главы/id отфильтровывается
    expect(screen.queryByText("нет имени")).not.toBeInTheDocument();
  });

  it("checks отсутствует → «Главы не определены»", () => {
    const p = plan();
    (p.norms as unknown as Record<string, unknown>).checks = undefined;
    render(<NormsPanel plan={p} wagonId="11-217" kind="covered" />);
    expect(screen.getByText(/главы не определены/)).toBeInTheDocument();
  });

  it("checks=[] → «Главы не определены»", () => {
    render(<NormsPanel plan={plan()} wagonId="11-217" kind="covered" />);
    expect(screen.getByText(/главы не определены/)).toBeInTheDocument();
  });
});

describe("Plan2D — ярусы, ЦТ, сцеп, открытый ПС", () => {
  it("выбор яруса фильтрует места, «все ярусы» возвращает их", async () => {
    const seen: (number | null)[] = [];
    render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={null} onHover={(i) => seen.push(i)} />);
    // два яруса: z=0 и z=600
    await userEvent.click(screen.getByRole("button", { name:
/ярус 1/ }));
    expect(screen.getByRole("button", { name:
/ярус 1/ })).toHaveClass("active");
    await userEvent.click(screen.getByRole("button", { name:
/все ярусы/ }));
    expect(screen.getByRole("button", { name:
/все ярусы/ })).toHaveClass("active");
  });

  it("подпись плана считает места показанного яруса, а не весь план (v102)", async () => {
    // при выборе одного яруса на плане остаётся часть мест, а подпись называла
    // общее число плана — счёт не сходился с нарисованным
    render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={null} onHover={() => {}} />);
    // вид «все яруса»: оба места в подписи
    expect(screen.getByText(/мест: 2/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name:
/ярус 1/ }));
    // ярус 1 — одно место (z=600), и подпись называет его
    expect(screen.getByText(/мест: 1/)).toBeInTheDocument();
    expect(screen.queryByText(/мест: 2/)).not.toBeInTheDocument();
  });

  it("центр тяжести считается по массам мест и подписывается словами", () => {
    render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={null} onHover={() => {}} />);
    expect(screen.getByText(/центр тяжести груза: 0.1 т/)).toBeInTheDocument();
  });

  it("без масс мест ЦТ не рисуется", () => {
    const bare = [
      { type_id:
"a", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800 },
      { type_id:
"b", index:
2, x:
100, y:
0, z:
0, orientation:
"xyz" },
    ];
    render(<Plan2D wagon={WAGON} plan={plan({}, bare as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    expect(screen.queryByText(/центр тяжести груза/)).not.toBeInTheDocument();
  });

  it("дверной проём и подпись двери у крытого вагона", () => {
    render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={null} onHover={() => {}} />);
    expect(screen.getByText(/дверь 3794×2343/)).toBeInTheDocument();
  });

  it("открытый ПС: двери нет, подпись пола и борта", () => {
    const platform: WagonInfo = {
      wagon_id:"13-401", type:"open",
inner:{ length:13300, width:2770 },
payload_t:70,
board_height_mm:500 };
render(<Plan2D wagon={platform} plan={plan()} highlightIndex={null} onHover={() => {}} />);
expect(screen.queryByText(/дверь/)).not.toBeInTheDocument();
expect(screen.getByText(/\(пол\) · борт 500 мм/)).toBeInTheDocument();
});

it(
"полувагон: подпись стенок",
() => {
const gondola: WagonInfo = {
wagon_id:"12-132", type:"open",
open_kind:"gondola",
inner:{ length:12750, width:2911, height:2365 },
wall_height_mm:2365,
payload_t:69 };
render(<Plan2D wagon={gondola} plan={plan()} highlightIndex={null} onHover={() => {}} />);
expect(screen.getByText(/полувагон, стенки/)).toBeInTheDocument();
});

it(
"сцеп из двух вагонов: граница и подпись сцепа",
() => {
const p = plan({ coupling_wagons:2 });
render(<Plan2D wagon={WAGON} plan={p} highlightIndex={null} onHover={() => {}} />);
expect(screen.getByText(/2 вагона сцепом/)).toBeInTheDocument();
});

it(
"hover по месту отдаёт индекс наружу",
async () => {
const seen: (number | null)[] = [];
render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={null} onHover={(i) => seen.push(i)} />);
const groups = Array.from(document.querySelectorAll("svg > g"));
for (const gEl of groups) {
  fireEvent.mouseEnter(gEl);
  fireEvent.mouseLeave(gEl);
}
// оба места плана отдали свой индекс
expect(seen).toContain(1);
expect(seen).toContain(2);
});
});

describe("FasteningPanel — дополнительные ветви", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("средство без типа в плане → «средство»", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      plan_id:
"p1", means:
[], hardware_mass_kg:
0,
    }), { status:
200 })));
    const p = plan({ fastening:
{ means:
[{ gap_mm:
100 }], sequence_ok:
true, tie_points_ok:
true } });
    render(<FasteningPanel plan={p} />);
    await waitFor(() => expect(screen.getByText("средство крепления")).toBeInTheDocument());
  });

  it("ведомость с проволокой и непустым нормпунктом + предупреждение", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      plan_id:
"p1", hardware_mass_kg:
80,
      means:
[{
        "средство":
"проволока", "сечение_мм":
"6x6", "длина_мм":
1200,
        "количество":
4, "усилие_тс":
3, "гвозди":
"2x2",
        "проволока_мм":
6, "места":
"1,2", "нормпункт":
"гл. 11 п. 5",
      }],
    }), { status:
200 })));
    const p = plan({ fastening:
{ means:
[], sequence_ok:
false, tie_points_ok:
false } });
    render(<FasteningPanel plan={p} />);
    await waitFor(() => expect(screen.getByText("проволока")).toBeInTheDocument());
    expect(screen.getByText("глава 11 пункт 5")).toBeInTheDocument();
    expect(screen.getByText(/нет точек привязки/)).toBeInTheDocument();
    // группировка по местам
    expect(screen.getByText(/^Места 1, 2 — всего 2$/)).toBeInTheDocument();
  });
});

describe("Plan2D — подписи мест и ЦТ со смешанными массами", () => {
  it("место без длины/ширины — подписи номера нет", () => {
    const mixed = [
      { type_id:
"big", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800, mass:
100 },
      { type_id:"small", index:2, x:2000, y:0, z:0,
orientation:"xyz" },
];
render(<Plan2D wagon={WAGON} plan={plan({}, mixed as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
// номер есть у крупного места
expect(screen.getByText("1")).toBeInTheDocument();
// центр тяжести считается по единственной массе
expect(screen.getByText(/центр тяжести груза: 0.1 т/)).toBeInTheDocument();
});

it(
"подсветка места меняет обводку и подпись",
() => {
render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={1} onHover={() => {}} />);
const rects = Array.from(document.querySelectorAll("svg rect"));
expect(rects.some((r) => r.getAttribute("stroke-width") ===
"26")).toBe(true);
});
});

describe("Plan2D — подписи номеров мест", () => {
  it("маленькое место (600×400) без номерной подписи, крупное — с подписью", () => {
    const items = [
      { type_id:
"big", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800 },
      { type_id:
"small", index:
2, x:
2000, y:
0, z:
0, orientation:
"xyz", length:
600, width:
400 },
    ];
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    const texts = Array.from(document.querySelectorAll("svg text")).map((t) => t.textContent);
    expect(texts).toContain("1");
    expect(texts).not.toContain("2");
  });
});

describe("Plan2D — место без ширины и подсветка крупного места", () => {
  it("length задан, width отсутствует → подпись не рисуется, ЦТ считается", () => {
    const items = [
      { type_id:
"no-width", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200 },
    ];
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    const texts = Array.from(document.querySelectorAll("svg text")).map((t) => t.textContent);
    expect(texts).not.toContain("1");
    // тележки и кузов подписаны
    expect(texts.some((t) => t?.includes("тележка"))).toBe(true);
  });

  it("подсветка номера, которого нет в плане, контура не даёт", () => {
    render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={999} onHover={() => {}} />);
    const contour = Array.from(document.querySelectorAll("svg rect"))
      .find((r) => r.getAttribute("stroke-width") === "26");
    expect(contour).toBeUndefined();
  });

  it("подсветка места без габаритов рисует контур нулевой ширины, а не падает", () => {
    const bare = [{ type_id: "bare", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }];
    render(<Plan2D wagon={WAGON} plan={plan({}, bare as Plan["placed"])} highlightIndex={1} onHover={() => {}} />);
    const contour = Array.from(document.querySelectorAll("svg rect"))
      .find((r) => r.getAttribute("stroke-width") === "26");
    expect(contour?.getAttribute("width")).toBe("0");
    expect(contour?.getAttribute("height")).toBe("0");
  });

  it("подсветка места — контур поверх плана, номер места не дублируется", () => {
    render(<Plan2D wagon={WAGON} plan={plan()} highlightIndex={1} onHover={() => {}} />);
    // номер места рисуется один раз: подсветка — только контур
    const nums = Array.from(document.querySelectorAll("svg text"))
      .filter((t) => t.textContent === "1");
    expect(nums.length).toBe(1);
    // контур подсветки: толстая обводка цветом ЦТ и не перехватывает мышь
    const contour = Array.from(document.querySelectorAll("svg rect"))
      .find((r) => r.getAttribute("stroke-width") === "26");
    expect(contour).toBeTruthy();
    expect(contour?.getAttribute("fill")).toBe("none");
    expect(contour?.getAttribute("pointer-events")).toBe("none");
  });
});

describe("Plan2D — подпись номера у места с шириной", () => {
  it("место 1200×800 без массы и с подсветкой — номер цветом ЦТ", () => {
    const items = [
      { type_id:
"big", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800 },
    ];
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={1} onHover={() => {}} />);
    const num = Array.from(document.querySelectorAll("svg text")).find((t) => t.textContent === "1");
    expect(num).toBeTruthy();
    // у подсвеченного места обводка толще (26), у обычного тоньше
    const rects = Array.from(document.querySelectorAll("svg rect"));
    expect(rects.some((r) => r.getAttribute("stroke-width") ===
"26")).toBe(true);
  });

  it("место без ширины не получает номерную подпись", () => {
    const items = [
      { type_id:
"no-w", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200 },
    ];
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    const texts = Array.from(document.querySelectorAll("svg text")).map((t) => t.textContent);
    expect(texts).not.toContain("1");
  });
});

describe("Plan2D — места доступны с клавиатуры", () => {
  const items = [
    { type_id: "box-a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", length: 1200, width: 800 },
    { type_id: "box-b", index: 2, x: 2000, y: 0, z: 600, orientation: "yxz", length: 900, width: 700 },
  ];

  it("план — одна остановка Tab, у каждого места есть доступное имя", () => {
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    expect(svg).toHaveAttribute("tabindex", "0");
    // остановка Tab ровно одна: места перебираются стрелками, их не табулируют
    expect(document.querySelectorAll('.plan2d [tabindex="0"]').length).toBe(1);
    expect(screen.getByLabelText("место 1: box-a, 1200×800 мм")).toBeInTheDocument();
    expect(screen.getByLabelText("место 2: box-b, 900×700 мм")).toBeInTheDocument();
  });

  it("стрелки перебирают места и подсвечивают их, Enter закрепляет выбор", () => {
    const onHover = vi.fn();
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={onHover} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    fireEvent.focus(svg);
    expect(onHover).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(onHover).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(svg, { key: "ArrowLeft" });
    expect(onHover).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(svg, { key: "Enter" });
    expect(onHover).toHaveBeenLastCalledWith(1);
    // экранный читатель зачитывает место под фокусом
    expect(document.querySelector(".plan2d .sr-only")?.textContent).toBe("место 1: box-a");
  });

  it("Home и End переводият на крайние места плана", () => {
    const onHover = vi.fn();
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={onHover} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    fireEvent.focus(svg);
    fireEvent.keyDown(svg, { key: "End" });
    expect(onHover).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(svg, { key: "Home" });
    expect(onHover).toHaveBeenLastCalledWith(1);
  });

  it("потеря фокуса плана снимает клавиатурное место", () => {
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    fireEvent.focus(svg);
    expect(document.querySelector(".plan2d .sr-only")?.textContent).toBe("место 1: box-a");
    fireEvent.blur(svg);
    expect(document.querySelector(".plan2d .sr-only")?.textContent).toBe("");
  });
  it("пустой план: фокус и Enter на плане не ломаются и не подсвечивают", () => {
    const onHover = vi.fn();
    render(<Plan2D wagon={WAGON} plan={plan({}, [])} highlightIndex={null} onHover={onHover} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    fireEvent.focus(svg);
    expect(onHover).not.toHaveBeenCalled();
    fireEvent.keyDown(svg, { key: "Enter" });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(onHover).not.toHaveBeenCalled();
    expect(document.querySelector(".plan2d .sr-only")?.textContent).toBe("");
  });

  it("план работает без обработчика наведения", () => {
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    expect(() => {
      fireEvent.focus(svg);
      fireEvent.keyDown(svg, { key: "ArrowRight" });
      fireEvent.keyDown(svg, { key: "Enter" });
      fireEvent.blur(svg);
    }).not.toThrow();
  });

describe("Plan2D — переключатель ярусов", () => {
  const items = [
    { type_id: "box-a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", length: 1200, width: 800 },
    { type_id: "box-b", index: 2, x: 2000, y: 0, z: 600, orientation: "yxz", length: 900, width: 700 },
  ];

  it("активный ярус помечен aria-pressed, а не только цветом", async () => {
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    const all = screen.getByRole("button", { name: "все ярусы" });
    expect(all).toHaveAttribute("aria-pressed", "true");
    const layerBtn = screen.getByRole("button", { name: /ярус 1/ });
    expect(layerBtn).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(layerBtn);
    expect(layerBtn).toHaveAttribute("aria-pressed", "true");
    expect(all).toHaveAttribute("aria-pressed", "false");
  });

  it("повторный фокус плана держит место", () => {
    const onHover = vi.fn();
    render(<Plan2D wagon={WAGON} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={onHover} />);
    const svg = screen.getByRole("img", { name: "План сверху" });
    fireEvent.focus(svg);
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(onHover).toHaveBeenLastCalledWith(2);
    // фокус ушёл и вернулся на план — место под фокусом сохраняется
    fireEvent.focus(svg);
    expect(onHover).toHaveBeenLastCalledWith(2);
  });
});

describe("Plan2D — вагон без дверного проёма", () => {
  const TANK: WagonInfo = {
    wagon_id: "15-1755", type: "tank", tank: true,
    inner: { length: 11200, width: 3200, height: 3200 }, payload_t: 68,
  };

  it("цистерна: подписи двери и её прямоугольника нет", () => {
    const items = [{ type_id:
"box", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800 }];
    render(<Plan2D wagon={TANK} plan={plan({}, items as Plan["placed"])} highlightIndex={null} onHover={() => {}} />);
    expect(screen.queryByText(/дверь/)).not.toBeInTheDocument();
    // прямоугольник кузова на месте
    expect(document.querySelectorAll("svg rect").length).toBeGreaterThan(3);
  });
});
});
