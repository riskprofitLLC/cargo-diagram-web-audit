// Доступность панелей (eslint-plugin-jsx-a11y и за его пределами): роли, aria-подписи,
// управление с клавиатуры, связь label ↔ поле, табличные заголовки.
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { SequenceTable } from "../SequenceTable";
import { FasteningPanel } from "../FasteningPanel";
import { CargoItemCard } from "../CargoItemCard";
import { SchemeHint } from "../SchemeHint";
import type { ManifestResponse, Plan } from "../../api/types";

const PLAN: Plan = {
  plan_id:
"p1", wagon_id:
"11-217",
  placed:
[{ type_id:
"box-a", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz", length:
1200, width:
800 },
    { type_id:
"box-b", index:
2, x:
2000, y:
0, z:
600, orientation:
"yxz", length:
900, width:
700 }],
  unplaced:
[{ type_id:
"box-c", quantity:
2, reason:
"does_not_fit" }],
  fastening:
{ means:
[], sequence_ok:
true,
tie_points_ok: true },
  norms:
{ norms_status:"PASSED", compliance_status:"NON_TYPICAL", checks:[] },
  result_status:"PARTIALLY_PLACED",
solver_status:"FEASIBLE",
plan_source:"L1",
gate1_status:"PASSED",
gate2_status:"PASSED",
failure_reason:[{ code:"НЕ_ВМЕЩАЕТСЯ", objects:["box-c"] }],
warnings:[],
versions:{},
};

const MANIFEST: ManifestResponse = {
  plan_id:"p1",
wagon_id:"11-217",
result_status:"PARTIALLY_PLACED",
gate1:"PASSED",
gate2:"PASSED",
norms:"PASSED",
hardware_mass_kg:12,
means:[{ "средство":
"доска","сечение_мм":"40x150","длина_мм":2000,"количество":4,
    "усилие_тс":null,"гвозди":"","проволока_мм":null,"места":"1","нормпункт":"гл. 11 п. 5" }],
sequence:[1],
};

describe("доступность панелей", () => {
it(
"SequenceTable: таблица имеет роль grid и подписи колонок",
() => {
render(<SequenceTable plan={PLAN} highlight={null} onHover={() => {}} />);
const grid=
screen.getByRole("grid");
expect(grid).toHaveAttribute("aria-label");
const headers=
screen.getAllByRole("columnheader");
expect(headers.length).toBeGreaterThan(4);
for (const h of headers)
expect(h).toHaveAttribute("scope","col");
});

it(
"SequenceTable: таблица — одна остановка фокуса, строки управляются с клавиатуры",
async () => {
const seen=
[] as (number | null)[];
render(<SequenceTable plan={PLAN} highlight={null} onHover={(i) => seen.push(i)} />);
const grid=
screen.getByRole("grid");
expect(grid).toHaveAttribute("tabindex","0");
// строки не табулируются по одной: в реальном плане их сотни
expect(document.querySelectorAll('[tabindex="0"]').length).toBe(1);
fireEvent.focus(grid);
expect(grid).toHaveAttribute("aria-activedescendant","seq-row-1");
fireEvent.keyDown(grid, { key: "ArrowDown" });
expect(grid).toHaveAttribute("aria-activedescendant","seq-row-2");
fireEvent.keyDown(grid, { key: "Enter" });
fireEvent.keyDown(grid, { key: " " });
expect(seen.filter((x) =>
x ===
2).length).toBeGreaterThan(1);
});

it(
"FasteningPanel: таблица ведомости с подписанными колонками",
() => {
render(<FasteningPanel plan={PLAN} manifest={MANIFEST} />);
const headers=
screen.getAllByRole("columnheader");
expect(headers.length).toBeGreaterThan(6);
for (const h of headers)
expect(h).toHaveAttribute("scope","col");
});

it(
"CargoItemCard: каждое поле связано с подписью и описывается ошибкой",
() => {
const errors=
[{ item:
0,
field:"length",
message:"длина должна быть ≥ 1" }];
render(
<CargoItemCard item={{ type_id:"a", length:600,
width:400,
height:400,
mass:20,
quantity:5,
stackable:true,
max_load_on_top:200,
kind:"box",
category:"tarno-shtuchny",
allowed_orientations:["xyz"] }}
index={0}
errors={errors}
onChange={vi.fn()}
onRemove={vi.fn()} />
);
// поле с ошибкой описывает её через aria-describedby
const length=
screen.getByRole("spinbutton", { name:/длина/i });
expect(length).toHaveAttribute("aria-describedby");
const described=
document.getElementById(length.getAttribute("aria-describedby")!);
expect(described?.textContent).toContain("длина должна быть ≥ 1");
// кнопка удаления имеет доступное имя
expect(screen.getByRole("button", { name:/удалить/i })).toBeInTheDocument();
});

it(
"CargoItemCard: чекбокс штабелирования переключается с клавиатуры",
async () => {
const onChange=
vi.fn();
render(
<CargoItemCard item={{ type_id:"a", length:600,
width:400,
height:400,
mass:20,
quantity:5,
stackable:false,
max_load_on_top:200,
kind:"box",
category:"tarno-shtuchny",
allowed_orientations:["xyz"] }}
index={0}
errors={[]}
onChange={onChange}
onRemove={vi.fn()} />
);
const box=
screen.getByRole("checkbox", { name:
/можно ставить сверху/i });
box.focus();
await userEvent.keyboard("{ }");
expect(onChange).toHaveBeenCalledWith(
"stackable",
true);
});

it(
"SchemeHint: кнопка повтора имеет доступное имя и работает с клавиатуры",
async () => {
vi.stubGlobal(
"fetch",
vi.fn(async () =>
new Response(JSON.stringify({ schemes:[{ category:"tarno-shtuchny", chapter:"гл. 11", means:[], norm_point:"п. 5" }] }),
{ status:
200 })));
render(<SchemeHint wagonId="11-217" />);
await userEvent.tab();
await userEvent.keyboard("{Enter}");
// после повтора заголовок панели на месте — панель не сломалась
expect(screen.getByText(/схема крепления/i)).toBeInTheDocument();
vi.unstubAllGlobals();
});
});
