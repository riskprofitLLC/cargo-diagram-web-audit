// WagonScene: тесты логики сцены с заглушённым сторонним рендерером.
// WebGL в jsdom недоступен, поэтому @react-three/fiber и @react-three/drei заменены
// простыми проходными компонентами: проверяем НАШУ логику (геометрию кузова, ветки
// открытый/крытый ПС, сцеп, сортировку мест, подсветку, цвета контейнеров),
// а не работу Three.js на GPU.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// настоящий Canvas пробрасывает на контейнер только DOM-атрибуты (role,
// aria-label); three-пропсы (camera/dpr/frameloop) до DOM не доходят
type CanvasMockProps = {
  children?: React.ReactNode;
  role?: React.HTMLAttributes<HTMLDivElement>["role"];
  "aria-label"?: string;
  "aria-describedby"?: string;
};
vi.mock("@react-three/fiber", () => ({
  Canvas: ({ children, role, "aria-label": ariaLabel, "aria-describedby": describedBy }: CanvasMockProps) => (
    <div data-testid="canvas" role={role} aria-label={ariaLabel} aria-describedby={describedBy}>{children}</div>
  ),
}));
vi.mock("@react-three/drei", () => ({
  OrbitControls: () => <div data-testid="orbit" />,
  Edges: () => <div data-testid="edges" />,
  // управляемый сбой рендерера — для проверки SceneErrorBoundary
  Grid: () => {
    if ((globalThis as { __SCENE_THROW__?: boolean }).__SCENE_THROW__) {
      throw new Error("WebGL умер");
    }
    return <div data-testid="grid" />;
  },
}));

import { WagonScene } from "../WagonScene";
import type { Plan, WagonInfo } from "../../api/types";

const COVERED: WagonInfo = {
  wagon_id: "11-217", name: "Крытый вагон модели 11-217", type: "covered",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68,
};

const PLATFORM: WagonInfo = {
  wagon_id: "13-401", name: "Платформа модели 13-401", type: "open",
  inner: { length: 13300, width: 2770 },
  payload_t: 70, board_height_mm: 500,
};

const GONDOLA: WagonInfo = {
  wagon_id: "12-132", name: "Полувагон модели 12-132", type: "open", open_kind: "gondola",
  inner: { length: 12750, width: 2911, height: 2365 },
  wall_height_mm: 2365, payload_t: 69,
};

function mkPlan(placed: Plan["placed"], extra: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p1", wagon_id: COVERED.wagon_id,
    placed, unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "TYPICAL_SCHEME", checks: [] },
    result_status: "SUCCESS", solver_status: "OPTIMAL", plan_source: "L1",
    gate1_status: "PASSED", gate2_status: "PASSED",
    failure_reason: [], versions: {},
    ...extra,
  };
}

const CONTAINER = {
  type_id: "cont-1", index: 1, x: 1000, y: 200, z: 0,
  orientation: "xyz", kind: "container",
  length: 6058, width: 2438, height: 2591,
};
const BOX = {
  type_id: "box-600x400x400", kind: "box", index: 2, x: 300, y: 300, z: 400,
  orientation: "yxz", length: 600, width: 400, height: 400,
};
const TWO = [CONTAINER, BOX];

describe("WagonScene: кузов крытого вагона", () => {
  it("пол, сетка, 4 стенки, крыша, контур и дверной проём на стороне двери", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    const html = container.innerHTML;
    expect(container.querySelector("[data-testid=canvas]")).toBeTruthy();
    // пол: L=13.844 м, W=2.764 м
    expect(html).toContain('position="0,-0.03,0"');
    expect(html).toContain('args="13.844,0.06,2.764"');
    // сетка шагом 1 м
    expect(container.querySelector("[data-testid=grid]")).toBeTruthy();
    // четыре стенки по габаритам кузова
    expect(html).toContain('args="0.06,2.737,2.764"');
    expect(html).toContain('args="13.844,2.737,0.06"');
    // крыша — дуговая (полуцилиндр) на уровне верха стен
    expect(html).toContain('args="1.382,1.382,13.844,24,1,true,0,3.141592653589793"');
    expect(html).toContain('position="0,2.737,0"');
    // контур кузова (невидимый меш с Edges)
    expect(html).toContain('position="0,1.3685,0"');
    // дверной проём: ширина 3.794 × высота 2.343 на борту z=+W/2 (+0.04)
    expect(html).toContain('args="3.794,2.343"');
    expect(html).toContain('position="0,1.1715,1.422"');
  });

  it("тележки симметричны относительно середины вагона (база 10 м)", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain('position="-5,0,0"');
    expect(html).toContain('position="5,0,0"');
    // колёсные пары: по 2 оси на тележку, по 2 колеса на ось
    expect((html.match(/cylindergeometry/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });

  it("камера и OrbitControls настроены на модель", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={null} />);
    expect(container.querySelector("[data-testid=orbit]")).toBeTruthy();
  });
});

describe("WagonScene: открытый ПС", () => {
  it("платформа: борта вместо стенок, без крыши и без двери", () => {
    const { container } = render(<WagonScene wagon={PLATFORM} plan={mkPlan(TWO)} />);
    const html = container.innerHTML;
    // высота кузова = борт 500 мм → 0.5 м
    expect(html).toContain('args="0.06,0.5,2.77"');
    // стенки полупрозрачные (opacity 0.55 у открытого ПС)
    expect(html).toContain('opacity="0.55"');
    // крыши и двери нет
    expect(html).not.toContain('args="3.794,2.343"');
    expect(html).not.toContain('position="0,0.53,0"');
  });

  it("полувагон: предел высоты — стенки (inner.height)", () => {
    const { container } = render(<WagonScene wagon={GONDOLA} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain('args="0.06,2.365,2.911"');
  });

  it("платформа без груза: высота = борт (fallback по верху груза не нужен)", () => {
    const { container } = render(<WagonScene wagon={PLATFORM} plan={null} />);
    expect(container.innerHTML).toContain('args="0.06,0.5,2.77"');
  });
});

describe("WagonScene: груз", () => {
  it("места сортируются по порядку погрузки (index), размеры [l,h,w] в метрах", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    const html = container.innerHTML;
    // контейнер 6058×2438×2591 в точке (1000,200,0): центр сцены (-2.893, 1.2955, 0.037)
    expect(html).toContain('args="6.058,2.591,2.438"');
    expect(html).toContain('position="-2.893,1.2955,0.037"');
    // ящик 600×400×400 в (300,300,400): центр (-6.322, 0.6, -0.882)
    expect(html).toContain('args="0.6,0.4,0.4"');
    expect(html).toContain('position="-6.322,0.6,-0.882"');
  });

  it("контейнер окрашен свой цветом и матовым материалом", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    const html = container.innerHTML;
    expect(html).toContain('color="#b0762a"');
    expect(html).toContain('roughness="0.55"');
  });

  it("подсветка места: scale 1.03, emissive белый, непрозрачный", () => {
    const { container } = render(
      <WagonScene wagon={COVERED} plan={mkPlan(TWO)} highlightIndex={1} />);
    const html = container.innerHTML;
    expect(html).toContain('scale="1.03"');
    expect(html).toContain('emissive="#ffffff"');
    expect(html).toContain('emissiveintensity="0.3"');
    // неподсвеченное место — обычный масштаб и чёрный emissive
    expect(html).toContain('scale="1"');
    expect(html).toContain('emissive="#000000"');
  });

  it("план без мест — группы груза нет", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan([])} />);
    const html = container.innerHTML;
    expect(html).not.toContain('color="#b0762a"');
    // кузов по-прежнему отрисован
    expect(html).toContain('args="13.844,0.06,2.764"');
  });

  it("план=null — только кузов (CargoItems не рендерится)", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={null} />);
    expect(container.querySelector("[data-testid=canvas]")).toBeTruthy();
    expect(container.innerHTML).not.toContain('color="#8064a2"');
  });
});

describe("WagonScene: место без габаритов в плане", () => {
  it("нет length/width/height — размер не нулевой (ниже 10 мм не опускаемся)", () => {
    const bare = { type_id: "bare", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" };
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan([bare])} />);
    expect(container.innerHTML).toContain('args="0.01,0.01,0.01"');
    // центр считается от угла без дробей на половины
    expect(container.innerHTML).toContain('position="-6.922,0,-1.382"');
  });
});

describe("WagonScene: сцеп (длинномер)", () => {
  it("coupling_wagons=2 — длина сцепа и граница между вагонами", () => {
    const p = mkPlan(TWO, { coupling_wagons: 2 });
    const { container } = render(<WagonScene wagon={COVERED} plan={p} />);
    const html = container.innerHTML;
    // длина сцепа = 2 × 13.844 м
    expect(html).toContain('args="27.688,0.06,2.764"');
    // граница между вагонами — тонкий меш по середине
    expect(html).toContain('position="0,1.3685,0"');
    expect(html).toContain('args="0.02,2.737,2.764"');
  });

  it("одиночный вагон — границ сцепа нет", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    expect(container.innerHTML).not.toContain('args="0.02,2.737,2.764"');
  });
});

describe("WagonScene: рёбра мест (производительность)", () => {
  it("рёбра плана — один LineSegments, а не по ребру на каждое место", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      type_id: "box", index: i + 1, x: i * 600, y: 0, z: 0,
      orientation: "xyz", length: 600, width: 400, height: 400,
    }));
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(many)} />);
    // мест 40, а объектов рёбер груза — один
    expect(container.querySelectorAll("mesh").length).toBeGreaterThanOrEqual(40);
    expect(container.querySelectorAll("linesegments").length).toBe(1);
    // все вершины в одном буфере: 40 мест × 72 числа = 2880 вершин-чисел,
    // последний аргумент — число вершин (2880 / 3)
    const args = container.querySelector("bufferattribute")?.getAttribute("args") ?? "";
    expect(args).toMatch(/,960$/);
    expect(args.split(",").length).toBeGreaterThan(2880);
  });

  it("подсветка места добавляет свой жёлтый контур и только его", () => {
    const { container } = render(
      <WagonScene wagon={COVERED} plan={mkPlan(TWO)} highlightIndex={2} />);
    // контур плана + контур подсвеченного места
    expect(container.querySelectorAll("linesegments").length).toBe(2);
    const colors = [...container.querySelectorAll("linebasicmaterial")].map((m) => m.getAttribute("color"));
    expect(colors).toContain("#ffd34d");
  });

  it("подсветка номера, которого нет в плане, не добавляет контур", () => {
    const { container } = render(
      <WagonScene wagon={COVERED} plan={mkPlan(TWO)} highlightIndex={999} />);
    // контур плана остаётся, жёлтого контура нет — панель не падает на чужих номерах
    expect(container.querySelectorAll("linesegments").length).toBe(1);
    const colors = [...container.querySelectorAll("linebasicmaterial")].map((m) => m.getAttribute("color"));
    expect(colors).not.toContain("#ffd34d");
  });

  it("без подсветки жёлтого контура нет", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    const colors = [...container.querySelectorAll("linebasicmaterial")].map((m) => m.getAttribute("color"));
    expect(colors).not.toContain("#ffd34d");
  });
});

describe("WagonScene: сбой рендерера", () => {
  it("ошибка внутри Canvas → fallback «WebGL недоступен»", () => {
    (globalThis as { __SCENE_THROW__?: boolean }).__SCENE_THROW__ = true;
    try {
      const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
      expect(container.textContent).toContain("Не удалось показать объёмную сцену");
      expect(container.querySelector("[data-testid=canvas]")).toBeNull();
    } finally {
      (globalThis as { __SCENE_THROW__?: boolean }).__SCENE_THROW__ = false;
    }
  });
});

describe("WagonScene — сцеп на открытом ПС", () => {
  it("платформа с coupling_wagons=2: граница по высоте борта", () => {
    const p = mkPlan(TWO, { coupling_wagons:
2 });
    const { container } = render(<WagonScene wagon={PLATFORM} plan={p} />);
    const html = container.innerHTML;
    // длина сцепа = 2 × 13.3 м
    expect(html).toContain('args="26.6,0.06,2.77"');
    // граница: высота борта 0.5 м
    expect(html).toContain('args="0.02,0.5,2.77"');
  });

  it("полувагон с coupling_wagons=3: две границы по высоте стенок", () => {
    const p = mkPlan(TWO, { coupling_wagons:
3 });
    const { container } = render(<WagonScene wagon={GONDOLA} plan={p} />);
    const html = container.innerHTML;
    expect(html).toContain('args="38.25,0.06,2.911"');
    expect(html).toContain('args="0.02,2.365,2.911"');
  });
});

describe("WagonScene — доступность сцены", () => {
  it("канвас имеет роль img и подпись с моделью, габаритами и числом мест", () => {
    const plan = mkPlan([
      { type_id: "box-a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", length: 1200, width: 800 },
    ]);
    render(<WagonScene wagon={COVERED} plan={plan} />);
    const canvas = screen.getByRole("img");
    expect(canvas.getAttribute("aria-label")).toBe(
      "Объёмная схема: 11-217 (ящики, мешки, паллеты). " +
      "Пол вагона: длина 13844 мм, ширина 2764 мм. " +
      "Дверь посередине длинного борта. Размещено мест: 1.");
  });

  it("без названия модели в подписи остаётся её идентификатор", () => {
    const noName = { ...COVERED, name: undefined };
    render(<WagonScene wagon={noName} plan={null} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/^Объёмная схема: 11-217 \(ящики, мешки, паллеты\)\. /);
  });

  it("без плана подпись говорит о нуле размещённых мест", () => {
    render(<WagonScene wagon={COVERED} plan={null} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/Размещено мест: 0\./);
  });

  it("канвас ссылается на блок с подсказкой по управлению (aria-describedby)", () => {
    render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    const canvas = screen.getByRole("img");
    expect(canvas.getAttribute("aria-describedby")).toBe("wagon-scene-help");
    const help = document.getElementById("wagon-scene-help");
    expect(help).not.toBeNull();
    // поворот, приближение, выбор места, ярусы и цвета — объяснены словами
    expect(help!.textContent).toContain("поворот");
    expect(help!.textContent).toContain("колесо мыши");
    expect(help!.textContent).toContain("жёлтой рамкой");
    expect(help!.textContent).toContain("ярус");
    expect(help!.textContent).toContain("Один тип груза — один цвет");
  });

  it("выбранное место озвучивается через aria-live: номер и название груза", () => {
    const { container } = render(
      <WagonScene wagon={COVERED} plan={mkPlan(TWO)} highlightIndex={2} />);
    const live = container.querySelector('[role="status"]');
    expect(live).not.toBeNull();
    expect(live!.getAttribute("aria-live")).toBe("polite");
    expect(live!.textContent).toBe("Выбрано место 2 из 2: ящик, 600×400×400 мм");
  });

  it("без выбора aria-live молчит", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={mkPlan(TWO)} />);
    expect(container.querySelector('[role="status"]')!.textContent).toBe("");
  });

  it("чужой номер подсветки — aria-live молчит, панель не падает", () => {
    const { container } = render(
      <WagonScene wagon={COVERED} plan={mkPlan(TWO)} highlightIndex={999} />);
    expect(container.querySelector('[role="status"]')!.textContent).toBe("");
  });
});

describe("WagonScene: модели по типам вагона", () => {
  const TANK: WagonInfo = {
    wagon_id: "15-1755", name: "Цистерна модели 15-1755", type: "tank", tank: true,
    inner: { length: 12020, width: 3000, height: 3000 },
    payload_t: 60, height_roof_mm: 4650,
  };
  const HOPPER: WagonInfo = {
    wagon_id: "19-752", name: "Хоппер модели 19-752", type: "hopper", hopper: true,
    inner: { length: 10620, width: 2900, height: 2400 },
    payload_t: 60,
  };
  const REEFER: WagonInfo = {
    wagon_id: "11-1807-30", name: "Изотермический вагон-термос", type: "covered", insulated: true,
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 60,
  };
  const FITTING: WagonInfo = {
    wagon_id: "13-9009", name: "Платформа фитинговая", type: "open", open_kind: "platform",
    inner: { length: 13300, width: 2770 },
    payload_t: 70, board_height_mm: 0,
  };
  const DOUBLE_DECK: WagonInfo = {
    wagon_id: "13-479", name: "Платформа двухъярусная", type: "open", open_kind: "platform",
    inner: { length: 16000, width: 2770 },
    payload_t: 40,
  };
  const DUMPER: WagonInfo = {
    wagon_id: "31-638", name: "Думпкар", type: "open", open_kind: "dumpcar",
    inner: { length: 12000, width: 3000, height: 1500 },
    wall_height_mm: 1500, payload_t: 60,
  };

  it("цистерна: котёл (цилиндр), без стен и двери, колпаки сверху", () => {
    const { container } = render(<WagonScene wagon={TANK} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain("cylindergeometry");
    expect(html).not.toContain('args="0.06,3,3"'); // стенок нет
    expect(html).not.toContain("planegeometry");   // двери нет
  });

  it("хоппер: воронка (4-гранный конус) и разгрузочные люки", () => {
    const { container } = render(<WagonScene wagon={HOPPER} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain(',0.5,1.08,4,1,true'); // усечённая пирамида (воронка)
    expect(html).not.toContain("planegeometry");
  });

  it("хоппер-дозатор: дополнительно дозатор под кузовом", () => {
    const dispenser: WagonInfo = { ...HOPPER, name: "Хоппер-дозатор балласта 55-76", wagon_id: "55-76" };
    const { container } = render(<WagonScene wagon={dispenser} plan={null} />);
    // дозатор — длинный короб под кузовом (0.55 длины)
    expect(container.innerHTML).toContain('args="5.841,0.28,1.1"');
  });

  it("рефрижератор: как крытый + машинное отделение в торце", () => {
    const { container } = render(<WagonScene wagon={REEFER} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain('args="1.6,1.97064'); // машинное отделение
    expect(html).toContain("planegeometry");               // дверь на месте
  });

  it("фитинговая платформа: упоры, без бортов и стен", () => {
    const { container } = render(<WagonScene wagon={FITTING} plan={null} />);
    const html = container.innerHTML;
    expect(html).not.toContain('args="0.06,0,2.77"'); // бортов нет
    expect(html).toContain('args="0.14,0.22,0.14"');   // рога фитинговых упоров
  });

  it("двухъярусная платформа: два яруса балок и стойки", () => {
    const { container } = render(<WagonScene wagon={DOUBLE_DECK} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain('args="16,0.14,0.14"'); // продольные балки ярусов
    expect(html).toContain('args="0.14,2,0.14"');  // стойки
  });

  it("думпкар: стенки с наклоном (rotation) и верхний пояс", () => {
    const { container } = render(<WagonScene wagon={DUMPER} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain('rotation="0.14,0,0"');
    expect(html).toContain('args="12,0.12,0.1"'); // верхний пояс
  });

  it("автосцепка: хвостовик и голова на обоих торцах", () => {
    const { container } = render(<WagonScene wagon={COVERED} plan={null} />);
    const html = container.innerHTML;
    expect(html).toContain('args="0.7,0.16,0.16"');
    expect(html).toContain('args="0.32,0.3,0.26"');
  });
});
