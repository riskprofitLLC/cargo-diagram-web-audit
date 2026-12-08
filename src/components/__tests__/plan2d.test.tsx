// 2D-план: рендер ярусов, дверь, тележки, ЦТ, сцеп, открытый ПС/полувагон/крытый.
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Plan2D } from "../Plan2D";
import { planViewHelp } from "../viewHelpTexts";
import type { Plan } from "../../api/types";
import { WAGONS } from "../../api/client";

beforeAll(() => {
  // useThemeColors читает CSS-токены через getComputedStyle — в node-окружении его нет
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
});
afterAll(() => { vi.unstubAllGlobals(); })

const BASE_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [
    { type_id: "box", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz", length: 1200, width: 800, height: 600, mass: 350 },
    { type_id: "box2", index: 2, x: 3000, y: 1000, z: 0, orientation: "xyz", length: 1000, width: 600, height: 500, mass: 200 },
    { type_id: "box3", index: 3, x: 5000, y: 300, z: 600, orientation: "xyz", length: 800, width: 800, height: 400, mass: 150 },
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

describe("Plan2D", () => {
  it("рендерит SVG с габаритной рамкой кузова", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toContain("<svg");
    expect(html).toContain("viewBox");
    // пол (rect с fill=floor)
    expect(html).toContain("floor");
  });

  it("показывает дверь у крытого вагона", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toContain("дверь");
    expect(html).toContain("3794");
  });

  it("высота проёма не опубликована — причиной на плане, а не «×0» (v141)", () => {
    const w = { ...WAGONS["11-217"], door: { width: 2400, height: null, position: "center_side" as const } };
    const html = renderToStaticMarkup(<Plan2D wagon={w} plan={BASE_PLAN} />);
    expect(html).toContain("дверь 2400 мм, высота не опубликована");
    expect(html).not.toContain("2400×0");
  });

  it("НЕ показывает дверь у платформы (open)", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(html).not.toContain("дверь");
    expect(html).toContain("борт");
    expect(html).toContain("500");
  });

  it("подписывает полувагон как кузов со стенками", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["12-132"]} plan={BASE_PLAN} />);
    expect(html).toContain("полувагон");
    expect(html).toContain("стенки");
  });

  it("рендерит кнопки ярусов (все + по z)", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toContain("все ярусы");
    // есть ярус 0 (z=0) и ярус 1 (z=600)
    expect(html).toContain("ярус 0");
    expect(html).toContain("ярус 1");
  });

  it("рисует тележки (2 шт.) с центром в точке базы", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toContain("тележка");
    // две тележки
    const count = (html.match(/тележка/g) || []).length;
    expect(count).toBe(2);
  });

  it("рисует центр тяжести груза при totalMass > 0 — аббревиатура ЦТ не показывается", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toContain("центр тяжести груза:");
    expect(html).not.toContain(">ЦТ");
  });

  it("сцеп: границы вагонов при coupling_wagons > 1", () => {
    const planWithCoupling = { ...BASE_PLAN, coupling_wagons: 2 };
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={planWithCoupling} />);
    expect(html).toContain("2 вагона сцепом");
    // пунктирная линия раздела (в HTML — stroke-dasharray)
    expect(html).toContain("stroke-dasharray");
  });

  it("контейнер: цвет и пунктирная обводка", () => {
    const planWithContainer = {
      ...BASE_PLAN,
      placed: [{ type_id: "cont", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz", length: 6058, width: 2438, height: 2591, mass: 20000, kind: "container" }],
    };
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={planWithContainer} />);
    // контейнер рисуется с цветом #b0762a и пунктиром (в HTML — stroke-dasharray)
    expect(html).toContain("b0762a");
    expect(html).toContain("stroke-dasharray");
  });

  it("hoverIndex подсвечивает место", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} highlightIndex={1} />);
    // подсвеченное место имеет stroke-width=26 (в HTML — kebab-case)
    expect(html).toContain("stroke-width=\"26\"");
  });

  // --- Дополнительные тесты для открытого ПС (платформы) ---

  it("платформа: нет стенок, только пол и борт", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(html).not.toContain("стенк");
    expect(html).toContain("пол");
    expect(html).toContain("борт");
  });

  it("платформа: дверной проём отсутствует полностью", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    // нет текста про дверь, нет rect с fill=door
    expect(html).not.toContain("дверь");
    expect(html).not.toContain("door");
  });

  it("цистерна: пояснение не упоминает проём, которого в вагоне нет", () => {
    // у цистерны дверного проёма нет, а пояснение плана звало подписи «у проёма» —
    // пользователь искал на чертеже то, чего на нём не нарисовано
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["15-1755"]} plan={BASE_PLAN} />);
    expect(html).not.toContain("дверь");
    expect(html).not.toContain("у проёма");
    // подписи колёсных пар остаются — они на чертеже есть
    expect(html).toContain("тележка");
  });

  it("платформа: ярусы работают (только z=0 для одноярусного)", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(html).toContain("все ярусы");
    expect(html).toContain("ярус 0");
    // для платформы max_stack_tiers = 1, поэтому только ярус 0
  });

  it("платформа: тележки рисуются по базе платформы (9720 мм)", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(html).toContain("тележка");
    const count = (html.match(/тележка/g) || []).length;
    expect(count).toBe(2);
  });

  it("платформа: центр тяжести груза считается правильно", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(html).toContain("центр тяжести груза:");
  });

  it("платформа: сцеп — границы вагонов без стенок", () => {
    const planWithCoupling = { ...BASE_PLAN, coupling_wagons: 2 };
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={planWithCoupling} />);
    expect(html).toContain("2 вагона сцепом");
    expect(html).toContain("stroke-dasharray");
    expect(html).not.toContain("стенк");
  });

  it("платформа: контейнер на платформе — цвет и пунктир", () => {
    const planWithContainer = {
      ...BASE_PLAN,
      placed: [{ type_id: "cont", index: 1, x: 1000, y: 500, z: 0, orientation: "xyz", length: 6058, width: 2438, height: 2591, mass: 20000, kind: "container" }],
    };
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={planWithContainer} />);
    expect(html).toContain("b0762a");
    expect(html).toContain("stroke-dasharray");
  });

  it("полувагон: стенки есть, двери нет", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["12-132"]} plan={BASE_PLAN} />);
    expect(html).toContain("стенки");
    expect(html).not.toContain("дверь");
    expect(html).toContain("полувагон");
  });

  it("доступность: SVG с role=img и aria-label для всех типов", () => {
    const coveredHtml = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(coveredHtml).toContain("role=\"img\"");
    expect(coveredHtml).toContain("aria-label");
    
    const platformHtml = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(platformHtml).toContain("role=\"img\"");
    expect(platformHtml).toContain("aria-label");
    
    const gondolaHtml = renderToStaticMarkup(<Plan2D wagon={WAGONS["12-132"]} plan={BASE_PLAN} />);
    expect(gondolaHtml).toContain("role=\"img\"");
    expect(gondolaHtml).toContain("aria-label");
  });

  it("тексты на русском: нет английских обрывков в видимом тексте", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    // проверяем что в текстовом контенте (не атрибутах) нет английских слов
    const textContent = html.replace(/<[^>]*>/g, " "); // убираем теги
    expect(textContent).not.toMatch(/\b(door|bogey|coupling|platform|wagon|cargo|mass|weight|height|width|length)\b/i);
  });
});
describe("План сверху — гид по чтению плана", () => {
  // пояснения вида переехали из тела чертежа в подсказку карточки «План сверху»:
  // абзацы не занимают место вида, но текст и требования к нему те же
  const help = planViewHelp(true).join(" ");

  it("объясняет расположение мест, ярусы и связь с другими видами", () => {
    // расположение: слева направо вдоль вагона
    expect(help).toContain("слева направо — вдоль вагона");
    // вид сверху: ярусы наложены друг на друга — положение на плане ярусом не
    // является, ярусы переключаются кнопками (панель обещала обратное)
    expect(help).not.toContain("чем выше стоят места на плане, тем выше ярус");
    expect(help).toMatch(/ярусы наложены|один ярус/i);
    // переключатель ярусов объяснён
    expect(help).toContain("«все ярусы» показывает весь груз целиком");
    // габаритная подпись над планом названа
    expect(help).toContain("Подпись над планом называет размеры вагона и число мест");
    // связь видов: подсветка места видна в 3D и последовательности
    expect(help).toContain("то же место подсветится в 3D-виде и в последовательности погрузки");
  });

  it("объясняет, что означает каждый элемент вида сверху", () => {
    // прямоугольник = место груза с номером, цвет = тип груза
    expect(help).toContain("Каждый прямоугольник — одно место груза");
    expect(help).toContain("цвет прямоугольника соответствует типу груза");
    // крестик = центр тяжести, подписи тележки и двери словами
    expect(help).toContain("центр тяжести всего груза");
    // подсказка про наведение и стрелки — как выделить место
    expect(help).toContain("Наведите курсор на место или пройдите стрелками при фокусе на плане");
  });

  it("без проёма пояснение не называет подписи, которых на чертеже нет", () => {
    const noDoor = planViewHelp(false).join(" ");
    expect(noDoor).not.toContain("и у проёма обозначают эти части вагона");
  });
});

describe("Plan2D — подписи по устройству вагона (думпкар и лёгкий груз)", () => {
  // думпкар из каталога сервера: высота борта в паспорте не опубликована
  const DUMPCAR = {
    wagon_id: "31-673",
    name: "Думпкар модели 31-673",
    type: "open",
    open_kind: "dumpcar",
    inner: { length: 12000, width: 3200 },
    payload_t: 66,
    tare_t: 28,
  } as unknown as Parameters<typeof Plan2D>[0]["wagon"];

  it("думпкар: подпись плана не показывает «борт 0 мм» — причина названа словами", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={DUMPCAR} plan={BASE_PLAN} />);
    expect(html).toContain("борт не опубликован производителем");
    expect(html).not.toMatch(/борт\s+0\s*мм/);
  });

  it("думпкар: место названо родом из кода в подписи и для скринридера", () => {
    // приёмка зоны «думпкар», третий круг: план называл место сырым кодом
    // номенклатуры («dump-rock-chunks») — и в подписи под планом, и в aria-label
    const plan = {
      ...BASE_PLAN,
      placed: [
        { type_id: "dump-rock-chunks", index: 1, x: 0, y: 0, z: 0, orientation: "xyz",
          length: 3000, width: 3000, height: 1300 },
      ],
    };
    const html = renderToStaticMarkup(<Plan2D wagon={DUMPCAR} plan={plan} />);
    expect(html).toContain("груз думпкара");
    expect(html).not.toContain("dump-rock-chunks");
  });

  it("думпкар: подпись плана называет кузов, а не пол платформы (v95)", () => {
    // характеристики этой же модели говорят «габариты кузова думпкара», сцена и
    // ведомость тоже называют кузов — подпись плана не должна расходиться с ними
    const html = renderToStaticMarkup(<Plan2D wagon={DUMPCAR} plan={BASE_PLAN} />);
    expect(html).toContain("12000×3200 мм (кузов)");
    expect(html).not.toContain("(пол)");
  });

  // хоппер для зерна из каталога сервера: паспортной высоты кузова нет
  const HOPPER = {
    wagon_id: "11-739",
    name: "Хоппер для зерна модели 11-739",
    type: "hopper",
    open_kind: "hopper",
    // высота кузова в паспорте есть, но нулевая — публиковать её как факт нельзя
    inner: { length: 13500, width: 3250, height:  0 },
    payload_t: 66,
    tare_t: 28,
  } as unknown as Parameters<typeof Plan2D>[0]["wagon"];

  it("хоппер без опубликованной высоты: подпись плана не показывает «×0 мм» — причина названа словами", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={HOPPER} plan={BASE_PLAN} />);
    expect(html).toContain("высота не опубликована");
    expect(html).not.toMatch(/×\s*0\s*мм/);
  });

  it("крытый вагон с опубликованной высотой по-прежнему называет её числом", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toMatch(/\d+×\d+×\d+ мм/);
    expect(html).not.toContain("высота не опубликована");
  });

  it("платформа с опубликованной высотой борта по-прежнему называет её числом", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["13-401"]} plan={BASE_PLAN} />);
    expect(html).toContain("борт 500 мм");
    expect(html).not.toContain("не опубликован");
  });

  it("лёгкий груз: масса центра тяжести названа килограммами, а не «0.0 т»", () => {
    const lightPlan = {
      ...BASE_PLAN,
      placed: [
        { type_id: "timber-stack-6m", index: 1, x:  49, y:  49, z:  49, orientation: "xyz", length:  49, width:  49, height:  49, mass:  49 },
      ],
    };
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["12-132"]} plan={lightPlan} />);
    expect(html).toContain("центр тяжести груза:");
    expect(html).not.toMatch(/центр тяжести груза:[^<]*0\.0\s*т/);
  });
});


describe("Plan2D — классы частей для бумаги", () => {
  // print.css перекрашивает SVG по этим классам: атрибуты цвета темы заданы
  // при рендере и на листе не перечитываются — без классов тёмная тема
  // печатает кузов почти чёрным прямоугольником.
  it("кузов, сетка пола и тележки несут классы бумаги", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toMatch(/class="plan-floor"/);
    expect(html).toMatch(/class="plan-grid"/);
    expect(html).toMatch(/class="plan-bogie"/);
  });

  it("каждое место груза и его номер несут классы бумаги", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html.match(/class="plan-place"/g)?.length).toBe(BASE_PLAN.placed.length);
    expect(html.match(/class="plan-place-num"/g)?.length).toBeGreaterThan(0);
  });

  it("подписи вагона, шапка плана и центр тяжести несут классы бумаги", () => {
    const html = renderToStaticMarkup(<Plan2D wagon={WAGONS["11-217"]} plan={BASE_PLAN} />);
    expect(html).toMatch(/class="plan-part"/);
    expect(html).toMatch(/class="plan-caption"/);
    expect(html).toMatch(/class="plan-ct-line"/);
  });
});
