// App: ветви, не закрытые базовым набором (место без height, wagons без данных,
// мульти «частично» с неразмещённым грузом, NEEDS_DATA без compliance_status).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { CalcRequest, MultiWagonResult, Plan, WagonInfo } from "../../api/types";
import App from "../App";
import { MULTI_MODE_NOTE } from "../../components/labels";

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217", name: "Крытый вагон 11-217", type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
  };
  const plan: Plan = {
    plan_id: "p1", wagon_id: "11-217",
    placed: [{ type_id:
"box", index:
1, x:
0, y:
0, z:
0, orientation:
"xyz" }],
    unplaced:
[],
    fastening:
{ means:
[], sequence_ok:
true, tie_points_ok:
true },
    norms:
{ norms_status:
"PASSED", compliance_status:
"NON_TYPICAL", checks:
[] },
    result_status:
"SUCCESS", solver_status:
"OPTIMAL", plan_source:
"L1",
    gate1_status:
"PASSED", gate2_status:
"PASSED", failure_reason:
[], versions:
{},
  };
  const platform: WagonInfo = {
    wagon_id: "13-401", name: "Платформа модели 13-401", type: "open",
    open_kind: "platform",
    inner: { length: 13300, width: 2770 },
    payload_t: 70,
  };
  return {
    covered,
    platform,
    plan,
    calcState: "done" as string,
    calcError: null as string | null,
    multiState: "idle" as string,
    multiResult: null as MultiWagonResult | null,
    multiError: null as string | null,
    calcRun: vi.fn(),
    calcCancel: vi.fn(),
    calcOnDone: null as ((p:
Plan) =>
void) | null,
    multiRun: vi.fn(),
    multiCancel: vi.fn(),
    multiOnDone: null as ((r:
MultiWagonResult) =>
void) | null,
    savePlanOffline: vi.fn(),
  };
});

vi.mock("../../hooks/useTheme", () => ({ useTheme: () => ["system",
"light", vi.fn()] }));
vi.mock("../../hooks/useApiHealth", () => ({ useApiHealth: () =>
"online" }));
vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone: (p:
Plan) =>
void) => {
    mocks.calcOnDone = onDone;
    return {
      state: mocks.calcState, plan:
null, error: mocks.calcError,
      elapsedS:
0, progress:
null,
      run: mocks.calcRun, cancel: mocks.calcCancel, clear: vi.fn(), clearError: vi.fn(),
    };
  },
}));
vi.mock("../../hooks/useCalcMulti", () => ({
  useCalcMulti: (onDone: (r:
MultiWagonResult) =>
void) => {
    mocks.multiOnDone = onDone;
    return {
      state: mocks.multiState, result: mocks.multiResult,
      error:
mocks.multiError, elapsedS:
0,
      run: mocks.multiRun, cancel: mocks.multiCancel, clear: vi.fn(), clearError: vi.fn(),
    };
  },
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey:
unknown[] }) => {
    if (queryKey[0] === "wagons") return { data:
undefined };
    // модель по ключу запроса: панель обязана уметь показать и вагон плана,
    // и выбранный в форме — иначе тест не отличит один от другого
    if (queryKey[0] === "wagon") {
      // модель вне справочника и не пришла с сервера — панель обязана это
      // пережить (фолбэк на модель формы), поэтому такой ключ отдаём null
      if (queryKey[1] === "unknown-model") return { data:
null };
      return { data:
queryKey[1] === mocks.platform.wagon_id ? mocks.platform : mocks.covered };
    }
    return { data:
undefined };
  },
}));
vi.mock("../../api/client", () => ({
  api:
{ wagons:
vi.fn(), wagon:
vi.fn() },
  WAGON_LIST:
[mocks.covered],
}));
vi.mock("../../api/offline", () => ({
  savePlanOffline:
mocks.savePlanOffline,
  loadOfflinePlans: () => [],
}));
vi.mock("../../components/RequestForm", () => ({
  RequestForm: (props: {
    req:
CalcRequest;
    onChange:



(next:
CalcRequest) => void;
    onSubmit:



() => void;
    onSubmitMulti:



() => void;
    serverWagons: string[] | null;
  }) => (
<div>
<button type="button" onClick={props.onSubmit}>Рассчитать</button>
<button type="button" onClick={props.onSubmitMulti}>Мульти</button>
<span data-testid="server-list">{String(props.serverWagons)}</span>
<span data-testid="wagon">{props.req.wagon_id}</span>
{/* смена модели без пересчёта: на экране остаётся прошлый план */}
<button type="button" onClick={() =>
props.onChange({ ...props.req, wagon_id:
"13-401" })}>сменить модель</button>
{/* сцеп из двух вагонов с зазором  600 мм — как его задаёт блок «Сцеп» */}
<button type="button" onClick={() =>
props.onChange({ ...props.req,
          coupling:
{ wagons:
2, support:
"two", cover_platforms:
2, inter_wagon_gap_mm:
600 } })}>задать сцеп</button>
      {/* сцеп без названного зазора: чертёж считает стык в стык, а не выдумывает */}
      <button type="button" onClick={() =>
props.onChange({ ...props.req,
          coupling:
{ wagons:
2, support:
"two", cover_platforms:
2 } })}>задать сцеп без зазора</button>
</div>
),
}));
vi.mock("../../components/StatusBar", () => ({
  StatusBar: ({ plan }: { plan:
Plan }) => (
<div data-testid="status-bar">{plan.result_status}:{plan.norms.compliance_status}</div>),
}));
vi.mock("../../components/Plan2D", () => ({ Plan2D:



(props: { wagon:
WagonInfo }) => <div data-testid="plan2d-wagon">{props.wagon.wagon_id}</div> }));
vi.mock("../../components/SequenceTable", () => ({ SequenceTable:



() => <div /> }));
vi.mock("../../components/FasteningPanel", () => ({ FasteningPanel:



() => <div /> }));
vi.mock("../../components/ComparePanel", () => ({ ComparePanel:



() => <div /> }));
vi.mock("../../components/SchemeHint", () => ({ SchemeHint:



() => <div /> }));
vi.mock("../../components/PlanWarnings", () => ({ PlanWarnings:



() => <div /> }));
vi.mock("../../scene/WagonScene", () => ({ WagonScene:



(props: { wagon:
WagonInfo }) => <div data-testid="scene-wagon">{props.wagon.wagon_id}</div> }));
vi.mock("../History", () => ({ History: () => <div /> }));
vi.mock("../Catalog",



() => ({ Catalog:



() => <div /> }));

beforeEach(() => {
  mocks.calcState = "done";
  mocks.calcError = null;
  mocks.multiState = "idle";
  mocks.multiResult = null;
  mocks.multiError = null;
  mocks.calcRun.mockReset();
  mocks.calcRun.mockImplementation(() => mocks.calcOnDone?.(mocks.plan));
});

describe("App — дополнительные ветви результата", () => {
  it("место без height не ломает расчёт верха груза (cargoTop)", () => {
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByTestId("status-bar").textContent).toContain("SUCCESS");
    expect(screen.getByTestId("wagon").textContent).toBe("11-217");
  });

  it("сцеп: подписи кузова называют длину сцепа, а не одного вагона", () => {
    // план длинномера приходит с coupling_wagons=2: Plan2D и 3D рисуют весь
    // сцеп (длина = n × кузов), а подпись в шапке считала геометрию без числа
    // вагонов сцепа и называла длину ОДНОГО вагона — подпись расходилась с чертежем
    mocks.plan.coupling_wagons = 2;
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    const coupled = mocks.covered.inner.length * 2;
    // подпись есть и у 3D-вида, и у плана сверху — обе называют длину сцепа
    expect(screen.getAllByText(new RegExp(`пол ${coupled}×`)).length).toBeGreaterThan(0);
    // длина одного вагона в подписях пола не остаётся
    expect(screen.queryAllByText(new RegExp(`пол ${mocks.covered.inner.length}×`))).toEqual([]);
    // длина одного вагона в подписи пола остаётся только у одиночного плана
    mocks.plan.coupling_wagons = undefined;
  });

  it("план рисуется на вагоне плана, а не на выбранном в форме", async () => {
    // после смены модели без пересчёта на экране остаётся прошлый план: панель
    // отдавала Plan2D и 3D-сцену вагон ВЫБРАННЫЙ в форме, поэтому план 11-217
    // рисовался на полу и с проёмом платформы 13-401 — геометрия чужая
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    // сцена грузится лениво — ждём её появления
    await screen.findByTestId("scene-wagon");
    expect(screen.getByTestId("plan2d-wagon").textContent).toBe("11-217");
    expect(screen.getByTestId("scene-wagon").textContent).toBe("11-217");
    fireEvent.click(screen.getByText("сменить модель"));
    // план прежний — и геометрия у него прежняя, от модели плана
    expect(screen.getByTestId("plan2d-wagon").textContent).toBe("11-217");
    expect(screen.getByTestId("scene-wagon").textContent).toBe("11-217");
  });

  it("мультивагон с моделью плана вне справочника — сводка считает проём по модели формы", () => {
    // plans[0] мультирасчёта для модели, которой нет ни на сервере, ни в сиде:
    // признак проёма берём у выбранной в форме модели, а не молчим
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id: "unknown-model",
      total_wagons: 1,
      estimated_min: 1,
      plans: [{ ...mocks.plan, wagon_id: "unknown-model" }],
      unplaced: [],
      all_placed: true,
    };
    // показанный план тоже для модели вне справочника — признак проёма берём у
    // модели формы, а не молчим
    mocks.plan.wagon_id = "unknown-model";
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByLabelText("Сводка по вагонам комплекта")).toBeInTheDocument();
    mocks.multiState = "idle";
    mocks.multiResult = null;
    mocks.plan.wagon_id = "11-217";
  });

  it("сцеп с зазором: подписи и чертёж считают длину связки с зазорами", () => {
    // панель отправляет inter_wagon_gap_mm (web(v144)), и сервер кладёт места по
    // всей связке вместе с зазорами; геометрия считала длину как n × кузов — пол
    // выходил короче реального, места и тележки съезжали относительно вагонов
    render(<App />);
    fireEvent.click(screen.getByText("задать сцеп"));
    mocks.plan.coupling_wagons = 2;
    fireEvent.click(screen.getByText("Рассчитать"));
    // запрошенный сцеп из двух вагонов с зазором  600 мм: длина =  2 × кузов +  600
    const coupled = mocks.covered.inner.length * 2 + 600;
    expect(screen.getAllByText(new RegExp(`пол ${coupled}×`)).length).toBeGreaterThan(0);
    mocks.plan.coupling_wagons = undefined;
  });

  it("сцеп без названного зазора — чертёж стык в стык, значение не выдумывается", () => {
    render(<App />);
    fireEvent.click(screen.getByText("задать сцеп без зазора"));
    mocks.plan.coupling_wagons = 2;
    fireEvent.click(screen.getByText("Рассчитать"));
    const gapless = mocks.covered.inner.length * 2;
    expect(screen.getAllByText(new RegExp(`пол ${gapless}×`)).length).toBeGreaterThan(0);
    mocks.plan.coupling_wagons = undefined;
  });

  it("сцеп в запросе не совпал с планом — рисуем стык в стык, а не чужой зазор", () => {
    // зазор знаем только из запроса этой сессии и только при совпадении числа
    // вагонов: план от другого запроса иначе уходил бы по чужому зазору
    render(<App />);
    fireEvent.click(screen.getByText("задать сцеп"));
    mocks.plan.coupling_wagons = 3; // план под три вагона, запрос — под два
    fireEvent.click(screen.getByText("Рассчитать"));
    const gapless = mocks.covered.inner.length * 3;
    expect(screen.getAllByText(new RegExp(`пол ${gapless}×`)).length).toBeGreaterThan(0);
    mocks.plan.coupling_wagons = undefined;
  });

  it("вагон плана неизвестен — чертёж берёт модель формы, а не падает", () => {
    // план для модели вне справочника и без ответа сервера: геометрия чертежа
    // берётся у выбранной в форме модели, вместо пустого вагона или падения
    mocks.plan.wagon_id = "unknown-model";
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByTestId("plan2d-wagon").textContent).toBe("11-217");
    expect(screen.getByTestId("scene-wagon")).toBeInTheDocument();
    mocks.plan.wagon_id = "11-217";
  });

  it("/v1/wagons без данных → форме уходит serverWagons=null", () => {
    render(<App />);
    expect(screen.getByTestId("server-list").textContent).toBe("null");
  });
});

describe("App — мультивагонный итог и NEEDS_DATA", () => {
  beforeEach(() => {
    mocks.calcState = "done";
    mocks.calcRun.mockReset();
    mocks.calcRun.mockImplementation(() => mocks.calcOnDone?.(mocks.plan));
  });

  it("мульти «частично» с неразмещённым грузом", () => {
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id:
"11-217",
      total_wagons:
2,
      estimated_min:
5,
      plans:
[mocks.plan],
      unplaced:
[{ type_id:
"box-1200x800x600", quantity:
3, reason:
"does_not_fit" }],
      all_placed:
false,
    };
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    // подпись режима общая для строки статуса и сводки — одна формулировка
    expect(screen.getAllByText(MULTI_MODE_NOTE).length).toBeGreaterThan(0);
    const chips = screen.getAllByText(/груз размещён/);
    expect(chips.some((c) => c.textContent?.includes("частично"))).toBe(true);
    expect(screen.getByText(/не поместилось:/).textContent)
      .toContain("Ящик 1200×800×600×3");
  });

  it("сводка комплекта показывает план любого вагона, а не только первого (v124)", () => {
    // мультирасчёт отдаёт план каждого вагона, но на экран уходил только plans[0]:
    // места, последовательность и ведомость остальных вагонов были недоступны
    const second: Plan = { ...mocks.plan, plan_id: "p2", wagon_id: "13-401" };
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id: "11-217",
      total_wagons: 2,
      estimated_min: 2,
      plans: [mocks.plan, second],
      unplaced: [],
      all_placed: true,
    };
    render(<App />);
    // план на экран ставит обычный расчёт, сводка комплекта уже в состоянии
    fireEvent.click(screen.getByText("Рассчитать"));
    // показан план первого вагона
    expect(screen.getByTestId("plan2d-wagon").textContent).toBe("11-217");
    // переключаемся на второй вагон комплекта — экран показывает его план
    fireEvent.click(screen.getByRole("button", { name: "Показать план вагона 2 комплекта" }));
    expect(screen.getByTestId("plan2d-wagon").textContent).toBe("13-401");
    // и он уходит в офлайн-кэш: у вагонов комплекта свои plan_id (сервер выдал
    // каждому свой), поэтому запись не затирает план первого вагона — без этого
    // после переключения в кэше оставался только первый вагон
    expect(mocks.savePlanOffline).toHaveBeenCalledWith(second);
    // кнопка показанного вагона помечена — видно, какой план на экране
    expect(screen.getByRole("button", { name: "Показать план вагона 2 комплекта" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("отказ мультивагонного расчёта показывается, а не молчит", () => {
    mocks.multiState = "error";
    mocks.multiError = "Слишком много запросов. Подождите немного и попробуйте снова.";
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Слишком много запросов");
  });

  it("в сводке есть оценка минимума вагонов с сервера", () => {
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id:
"11-217",
      total_wagons:
2,
      estimated_min:
5,
      plans:
[mocks.plan],
      unplaced:
[],
      all_placed:
true,
    };
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByText(/минимум возможный: 5/)).toBeInTheDocument();
  });

  it("NEEDS_DATA с неизвестным кодом вида схемы — код выводится как есть", () => {
    const needsData: Plan = {
      ...mocks.plan,
      result_status:
"NEEDS_DATA",
      norms:
{ ...mocks.plan.norms, compliance_status:
"WEIRD_COMPLIANCE" as Plan["norms"]["compliance_status"] },
    };
    mocks.plan = needsData;
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByText(/Нужны дополнительные данные:/).textContent)
      .toContain("неизвестный вид схемы");
  });

  it("NEEDS_DATA без compliance_status — понятная причина", () => {
    const needsData: Plan = {
      ...mocks.plan,
      result_status:
"NEEDS_DATA",
      norms:
{ ...mocks.plan.norms, compliance_status:
"NOT_CHECKED" },
    };
    // сервер может не отдать compliance_status — проверяем фолбэк подписи
    delete (needsData.norms as { compliance_status?:
unknown }).compliance_status;
    mocks.plan = needsData;
    render(<App />);
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(screen.getByText(/Нужны дополнительные данные:/).textContent)
      .toContain("серверу не хватает информации");
  });
});

describe("App — мультивагонный итог «всё размещено»", () => {
  beforeEach(() => {
    mocks.calcState = "done";
    mocks.calcRun.mockReset();
    mocks.calcRun.mockImplementation(() => mocks.calcOnDone?.(mocks.plan));
  });

  it("all_placed=true → «размещено: всё»", () => {
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id:"11-217",
total_wagons:1,
estimated_min:3,
plans:[mocks.plan],
unplaced:[],
all_placed:true,
};
render(<App />);
fireEvent.click(screen.getByText("Рассчитать"));
const chips = screen.getAllByText(/груз размещён/);
expect(chips.some((c) => c.textContent?.includes("полностью"))).toBe(true);
});
});
