// Наведение на место — самое частое действие панели большого плана. Оно не должно
// перерисовывать форму запроса: коллбэки запуска расчёта в App зависели от
// объектов useCalc/useCalcMulti, а те возвращались новой ссылкой на каждый render —
// memo у формы не срабатывал и форма с каталогом вагонов и груза перерисовывалась
// на каждое наведение (замерено в живом браузере: 2 отрисовки формы на наведение).
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import type { Plan, WagonInfo } from "../../api/types";
import App from "../App";
import * as labels from "../../components/labels";

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217",
    name: "Крытый вагон 11-217",
    type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
  };
  // план из нескольких мест: нужны и строки последовательности, и места плана
  const plan = {
    plan_id: "p1",
    wagon_id: "11-217",
    placed: [
      { type_id: "box-a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", length: 1200, width: 800 },
      { type_id: "box-b", index: 2, x: 2000, y: 0, z: 600, orientation: "yxz", length: 900, width:  700 },
      { type_id:
"box-c",
index:
3,
x:
0,
y:
1000,
z:
0,
orientation:
"xyz",
length:
600,
width:
400 },
    ],
    unplaced:
[],
fastening:
{ means:
[],
sequence_ok:
true,
tie_points_ok:
true },
norms:
{ norms_status:
"PASSED",
compliance_status:
"NON_TYPICAL",
checks:
[] },
result_status:
"SUCCESS",
solver_status:
"OPTIMAL",
plan_source:
"L1",
gate1_status:
"PASSED",
gate2_status:
"PASSED",
failure_reason:
[],
warnings:
[],
versions:
{},
  } as unknown as Plan;
return { covered,
plan };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system", "light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () => "online" }));
// ответы useQuery — стабильные объекты, как у react-query: иначе подмена стала
// бы источником нестабильных свойств и тест проверял быMockMock, а не панель
const queries = vi.hoisted(() => ({
  wagons: { data:

["11-217"] },
  wagon:

{ data:

null as

WagonInfo |

null },
  none:

{ data:

undefined },
}));
queries.wagon.data =

mocks.covered;
vi.mock("@tanstack/react-query",

() =>
({
useQuery:
({ queryKey }:
{ queryKey:
unknown[] }) =>
{
if (queryKey[0] ===
"wagons") return queries.wagons;
if (queryKey[0] ===
"wagon") return queries.wagon;
return queries.none;
},
}));
vi.mock("../../api/client", () => ({
api:
{
wagons:
vi.fn(async () =>
["11-217"]),
wagon:
vi.fn(async () =>
mocks.covered),
// синхронный ответ планом — обсчитать без job/polling
calc:
vi.fn(async () =>
mocks.plan),
manifestUrl:
(id:
string) =>
`/v1/plans/${id}/manifest`,
manifest:
vi.fn(async () =>
({ plan_id:
"p1",
wagon_id:
"11-217",
means:
[],
hardware_mass_kg:
12 })),
compare:
vi.fn(async () =>
({ cargo_summary:
{ positions:
3,
total_mass_t:

0.1 }, rows:

[], best:

null })),
fasteningSchemes:

vi.fn(async () =>
({ schemes:

[] })),
},
WAGON_LIST:

[mocks.covered],
downloadFile:

vi.fn(),
}));
vi.mock("../../api/offline", () => ({ savePlanOffline:

vi.fn(), loadOfflinePlans:

() =>
[] }));
vi.mock("../../scene/WagonScene", () => ({ WagonScene:

() =>
<div data-testid="wagon-scene"

/> }));

describe("наведение на место большого плана", () => {
  it("не перерисовывает форму запроса", async () => {
    // маяк отрисовки формы: wagonTypeHint зовётся в теле RequestForm
    const hint = vi.spyOn(labels, "wagonTypeHint");
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Рассчитать" }));
    await waitFor(() => expect(screen.getByTestId("wagon-scene")).toBeInTheDocument());
    // форма отрисована примонтировавшись — дальше её отрисовок быть не должно
    const before = hint.mock.calls.length;
    expect(before).toBeGreaterThan(0);

    // наведение на строки последовательности и на место плана — самые частые действия
    const rows = screen.getAllByRole("row");
    fireEvent.mouseOver(rows[0]);
    fireEvent.mouseOver(rows[1]);
    fireEvent.mouseOver(rows[2]);
    fireEvent.mouseOver(document.querySelectorAll(".plan2d svg > g[role='img']")[0]);

    // форма запроса не перерисовалась ни разу: её свойства от подсветки не зависят
    expect(hint.mock.calls.length).toBe(before);
  });
});
