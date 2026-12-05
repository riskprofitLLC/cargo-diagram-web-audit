// Запас рамки чертежа плана — инвариант против повторной обрезки подписей.
// Подписи плана стоят ВНЕ кузова: габариты над ним, дверь под бортом, тележки —
// над тележками у самых торцов. Раньше запас был лишь 40–60 единиц, и рамка
// срезала подписи: буквы пропадали, подпись переставала читаться. Здесь запас
// сверен с кеглем самих подписей — если кто-то уменьшит рамку, тест упадёт.
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Plan2D } from "../Plan2D";
import type { Plan } from "../../api/types";
import { WAGONS } from "../../api/client";

beforeAll(() => {
	// useThemeColors читает CSS-токены через getComputedStyle — в node-окружении его нет
	vi.stubGlobal("document", { documentElement: {} });
	vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
});
afterAll(() => { vi.unstubAllGlobals(); });

const PLAN: Plan = {
	plan_id: "p1",
	wagon_id: "11-217",
	placed: [
		{ type_id: "box", index:  1, x:  1000, y:  500, z:  0, orientation:"xyz", length :1200 , width :800 , height :600 , mass :350 },
		{ type_id:"box2", index :2 , x :3000 , y :1000 , z :0 , orientation:"xyz", length :1000 , width :600 , height :500 , mass :200 },
	],
	unplaced:[ ] ,
	fastening:{ means:[ ] , sequence_ok :true , tie_points_ok :true },
	norms:{ norms_status:"PASSED", compliance_status:"NON_TYPICAL", checks:[ ]},
	result_status:"SUCCESS",
	solver_status:"OPTIMAL",
	plan_source:"L1",
	gate1_status:"PASSED",
	gate2_status:"PASSED",
	failure_reason:[ ] ,
	warnings:[ ] ,
	versions:{},
};

/** Габариты кузова, viewBox и кегли подписей из разметки плана. */
function geometry(html:string){
	const floor=/<rect x="0" y="0" width="([\d.]+)" height="([\d.]+)"/ .exec(html);
	expect(floor,"у плана должна быть габаритная рамка кузова").not.toBeNull();
	const vb=/viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/ .exec(html);
	expect(vb,"у плана должен быть viewBox").not.toBeNull();
	const labels=[...html .matchAll(/font-size="([\d.]+)"[^>]*>([^<]*)</g )]
.map((m)=>({font :parseFloat(m[1]), text:(m[2] ?? "" ).trim()}));
const byText=(re :RegExp )=>labels .find((l)=>re .test(l .text ))?.font ??  0 ;
return {
L :parseFloat(floor![1]), W :parseFloat(floor![2]),
x :parseFloat(vb![1]), y :parseFloat(vb![2]), w :parseFloat(vb![3]), h :parseFloat(vb![4]),
captionFont :byText(/грузоподъёмность/),
doorFont :byText(/^дверь/),
bogieFont :byText(/^тележка/),
};
}

describe("Plan2D — запас рамки чертежа вмещает подписи", () => {
it ("подпись габаритов над кузовом не срезана сверху", () => {
const g=geometry(renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={PLAN} />));
// подпись стоит базовой линией на ~30 единицах выше кузова и поднимается ещё на
// кегль с четвертью — запас обязан быть больше этого
expect(-g.y , `запас сверху ${Math.round(-g.y)} при кегле ${g.captionFont}`).toBeGreaterThanOrEqual(g.captionFont*  1.15);
});

it ("подпись двери под бортом не срезана снизу", () => {
const g=geometry(renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={PLAN} />));
expect(g.y+g.h-g.W , `запас снизу ${Math.round(g.y+g.h-g.W)} при кегле ${g.doorFont}`).toBeGreaterThanOrEqual(g.doorFont*  0.7);
});

it ("подписи тележек у торцов не срезаны по бокам", () => {
const g=geometry(renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={PLAN} />));
// «тележка» шириной около четырёх кеглей: половина подписи — два кегля в сторону
expect(-g.x , `запас слева ${Math.round(-g.x)} при кегле ${g.bogieFont}`).toBeGreaterThanOrEqual(g.bogieFont*  2);
expect(g.x+g.w-g.L , `запас справа ${Math.round(g.x+g.w-g.L)} при кегле ${g.bogieFont}`).toBeGreaterThanOrEqual(g.bogieFont*  2);
});

it ("хоппер : тележки стоят у самых торцов — запаса с боков хватает и ему", () => {
const hopper={
wagon_id:"19-752",
name:"Хоппер модели  19-752",
type:"hopper",
open_kind:"hopper",
inner:{length :10700 , width :3240 , height :4565},
payload_t :66 ,
tare_t :28 ,
} as unknown as Parameters<typeof Plan2D>[0]["wagon"];
const g=geometry(renderToStaticMarkup(<Plan2D wagon={hopper} plan={PLAN} />));
expect(-g.x ).toBeGreaterThanOrEqual(g.bogieFont*  2);
expect(g.x+g.w-g.L ).toBeGreaterThanOrEqual(g.bogieFont*  2);
});
});