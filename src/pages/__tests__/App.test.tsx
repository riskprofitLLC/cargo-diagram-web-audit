// Главная страница: навигация, расчёты, история и состояния результата.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { CalcRequest, MultiWagonResult, Plan, WagonInfo } from "../../api/types";
import App from "../App";

interface MockRequestFormProps {
  req: CalcRequest;
  running: boolean;
  elapsedS: number;
  onChange: (req: CalcRequest) => void;
  onSubmit: () => void;
  onCancel: () => void;
  multiMode: boolean;
  onMultiMode: (enabled: boolean) => void;
  onSubmitMulti: () => void;
}

const mocks = vi.hoisted(() => {
  const covered: WagonInfo = {
    wagon_id: "11-217",
    name: "Крытый вагон 11-217",
    type: "covered",
    inner: { length: 13844, width: 2764, height: 2737 },
    door: { width: 3794, height: 2343, position: "center_side" },
    payload_t: 68,
    tare_t: 24,
    bogie_wheelbase_mm: 10000,
  };
  const platform: WagonInfo = {
    wagon_id: "13-401",
    name: "Платформа 13-401",
    type: "open",
    inner: { length: 13300, width: 2770 },
    floor_height_urg: 1310,
    payload_t: 70,
    tare_t: 21,
    bogie_wheelbase_mm: 9720,
    board_height_mm: 500,
    loading_gauge: "0-ВМ",
    max_stack_tiers: 1,
  };
  const plan: Plan = {
    plan_id: "p1",
    wagon_id: "11-217",
    placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", height: 400 }],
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
  return {
    covered,
    platform,
    plan,
    calcState: "idle" as "idle" | "running" | "done" | "error" | "cancelled",
    calcError: null as string | null,
    calcElapsedS: 0,
    calcRun: vi.fn(),
    calcCancel: vi.fn(),
    calcOnDone: null as ((plan: Plan) => void) | null,
    multiState: "idle" as "idle" | "running" | "done" | "error" | "cancelled",
    multiError: null as string | null,
    multiElapsedS: 0,
    multiResult: null as MultiWagonResult | null,
    multiRun: vi.fn(),
    multiCancel: vi.fn(),
    multiOnDone: null as ((result: MultiWagonResult) => void) | null,
    savePlanOffline: vi.fn(),
    // аргументы подсказки типовой схемы: пишем последний рендер, чтобы проверять,
    // чей вагон в ней назван — показанного плана или выбора формы
    schemeHintProps: null as { wagonId: string; wagonType?: string; openKind?: string } | null,
    wagonFor: (id: string): WagonInfo | null | undefined =>
      id === "13-401" ? undefined : id === "unknown-model" || id === "" ? null : covered,
  };
});

vi.mock("../../hooks/useTheme", () => ({
  useTheme: () => ["system", "light", vi.fn()],
}));

vi.mock("../../hooks/useApiHealth", () => ({
  useApiHealth: () => "online",
}));

vi.mock("../../hooks/useCalc", () => ({
  useCalc: (onDone: (plan: Plan) => void) => {
    mocks.calcOnDone = onDone;
    return {
      state: mocks.calcState,
      plan: null,
      error: mocks.calcError,
      elapsedS: mocks.calcElapsedS,
      progress: null,
      run: mocks.calcRun,
      cancel: mocks.calcCancel,
      clear: vi.fn(),
      // как настоящий хук: снятие причины отказа убирает и её, и состояние отказа
      clearError: () => { mocks.calcError = null; mocks.calcState = "idle"; },
    };
  },
}));

vi.mock("../../hooks/useCalcMulti", () => ({
  useCalcMulti: (onDone: (result: MultiWagonResult) => void) => {
    mocks.multiOnDone = onDone;
    return {
      state: mocks.multiState,
      result: mocks.multiResult,
      error: mocks.multiError,
      elapsedS: mocks.multiElapsedS,
      run: mocks.multiRun,
      cancel: mocks.multiCancel,
      clear: vi.fn(),
      clearError: () => { mocks.multiError = null; mocks.multiState = "idle"; },
    };
  },
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "wagons") return { data: ["11-217", "13-401"] };
    if (queryKey[0] === "wagon") return { data: mocks.wagonFor(String(queryKey[1])) };
    return { data: undefined };
  },
}));

vi.mock("../../api/client", () => ({
  api: {
    wagons: vi.fn(),
    wagon: vi.fn(),
  },
  WAGON_LIST: [mocks.covered, mocks.platform],
}));

vi.mock("../../api/offline", () => ({
  savePlanOffline: mocks.savePlanOffline,
  loadOfflinePlans: () => [],
}));

vi.mock("../../components/RequestForm", () => ({
  RequestForm: (props: MockRequestFormProps) => (
    <div data-testid="request-form">
      <span data-testid="running">{String(props.running)}</span>
      <span data-testid="elapsed">{props.elapsedS}</span>
      <span data-testid="multi-mode">{String(props.multiMode)}</span>
      <span data-testid="wagon-id">{props.req.wagon_id}</span>
      <button type="button" onClick={props.onSubmit}>Рассчитать</button>
      <button type="button" onClick={props.onSubmitMulti}>Рассчитать мульти</button>
      <button type="button" onClick={props.onCancel}>Отменить</button>
      <button type="button" onClick={() => props.onMultiMode(!props.multiMode)}>Мультирежим</button>
      <button type="button" onClick={() => props.onChange({ ...props.req, wagon_id: "13-401" })}>Выбрать платформу</button>
      <button type="button" onClick={() => props.onChange({ ...props.req, wagon_id: "unknown-model" })}>Выбрать неизвестную модель</button>
      <button type="button" onClick={() => props.onChange({ ...props.req, wagon_id: "" })}>Сбросить модель</button>
    </div>
  ),
}));

vi.mock("../../components/Plan2D", () => ({ Plan2D: () => <div data-testid="plan-2d" /> }));
vi.mock("../../components/SequenceTable", () => ({ SequenceTable: () => <div data-testid="sequence-table" /> }));
vi.mock("../../components/FasteningPanel", () => ({ FasteningPanel: () => <div data-testid="fastening-panel" /> }));
vi.mock("../../components/ComparePanel", () => ({ ComparePanel: () => <div data-testid="compare-panel" /> }));
vi.mock("../../components/SchemeHint", () => ({
  SchemeHint: (props: { wagonId: string; wagonType?: string; openKind?: string }) => {
    mocks.schemeHintProps = props;
    return <div data-testid="scheme-hint" />;
  },
}));
vi.mock("../../components/PlanWarnings", () => ({ PlanWarnings: () => <div data-testid="plan-warnings" /> }));

vi.mock("../../scene/WagonScene", () => ({
  WagonScene: () => <div data-testid="wagon-scene" />,
}));

vi.mock("../History", () => ({
  History: ({ onOpenPlan }: { onOpenPlan: (plan: Plan) => void }) => (
    <button type="button" onClick={() => onOpenPlan(mocks.plan)}>Открыть сохранённый план</button>
  ),
}));

vi.mock("../Catalog", () => ({
  Catalog: ({ onSelectWagon }: { onSelectWagon?: (id: string) => void }) => (
    <div data-testid="catalog-page">
      <button type="button" onClick={() => onSelectWagon?.("13-401")}>Взять модель из каталога</button>
    </div>
  ),
}));

beforeEach(() => {
  // раздел живёт в адресе: без сброса хеша предыдущий тест оставил бы панель
  // на своём разделе, и каждый следующий рендер начинался бы не с «Расчёта»
  window.location.hash = "";
  mocks.calcState = "idle";
  mocks.calcError = null;
  mocks.calcElapsedS = 0;
  mocks.calcRun.mockReset();
  // как настоящий сервер: план строится для запрошенной модели — иначе панель не
  // может отличить «план той модели, что в форме» от «план прошлой модели»
  mocks.calcRun.mockImplementation((body?: { wagon_id?: string }) =>
    mocks.calcOnDone?.({ ...mocks.plan, wagon_id: body?.wagon_id ?? mocks.plan.wagon_id }));
  mocks.calcCancel.mockClear();
  mocks.multiState = "idle";
  mocks.multiError = null;
  mocks.multiElapsedS = 0;
  mocks.multiResult = null;
  mocks.multiRun.mockReset();
  mocks.multiRun.mockImplementation(() => {
    if (mocks.multiResult) mocks.multiOnDone?.(mocks.multiResult);
  });
  mocks.multiCancel.mockClear();
  mocks.savePlanOffline.mockClear();
  mocks.schemeHintProps = null;
  mocks.plan = {
    ...mocks.plan,
    result_status: "SUCCESS",
    norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  };
  mocks.wagonFor = (id: string) =>
    id === "13-401" ? undefined : id === "unknown-model" || id === "" ? null : mocks.covered;
});

describe("App page", () => {
  it("переключает разделы и отмечает активную вкладку", () => {
    render(<App />);

    const navigation = screen.getByRole("navigation", { name: "Разделы" });
    expect(navigation).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Расчёт" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "История" }));
    expect(screen.getByRole("button", { name: "Открыть сохранённый план" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "История" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "Каталог" }));
    expect(screen.getByTestId("catalog-page")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Каталог" })).toHaveAttribute("aria-current", "page");
  });

  it("первый экран объясняет сервис и путь «вагон → груз → план»", () => {
    render(<App />);
    // легенда первому посетителю: что это, куда идти и какой первый шаг
    expect(screen.getByRole("heading", { level: 2, name: "Что делает эта панель" })).toBeInTheDocument();
    const steps = screen.getByRole("list").textContent ?? "";
    expect(steps).toMatch(/Выберите вагон/);
    expect(steps).toMatch(/Укажите груз/);
    expect(steps).toMatch(/Нажмите «Рассчитать»/);
  });

  it("после расчёта легенда уступает место результату", async () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 2, name: "Что делает эта панель" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
    await waitFor(() => expect(screen.getByRole("region", { name: "Вердикт по плану" })).toBeInTheDocument());
    expect(screen.queryByRole("heading", { level: 2, name: "Что делает эта панель" })).not.toBeInTheDocument();
  });

  it("выбор модели в каталоге уходит в форму расчёта этой моделью (v73)", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Каталог" }));
    fireEvent.click(screen.getByRole("button", { name: "Взять модель из каталога" }));
    // форма расчёта открылась с выбранной моделью, а каталог закрылся
    expect(screen.getByTestId("wagon-id")).toHaveTextContent("13-401");
    expect(screen.queryByTestId("catalog-page")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Расчёт" })).toHaveAttribute("aria-current", "page");
  });

  it("запускает обычный расчёт, сохраняет план и показывает результат", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    expect(mocks.calcRun).toHaveBeenCalledWith(expect.objectContaining({ wagon_id: "11-217", goal: "max_fit" }));
    expect(mocks.savePlanOffline).toHaveBeenCalledWith(mocks.plan);
    expect(screen.getByRole("region", { name: "Вердикт по плану" })).toHaveTextContent("План годится");
    expect(screen.getByTestId("plan-2d")).toBeInTheDocument();
    expect(await screen.findByTestId("wagon-scene")).toBeInTheDocument();
  });

  it("подсказка типовой схемы описывает вагон показанного плана, а не выбор формы", async () => {
    // must_keep: после смены модели без пересчёта на экране остаётся прошлый план,
    // и его подсказка схемы должна называть вагон плана, а не новый выбор формы
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
    await waitFor(() => expect(screen.getByTestId("scheme-hint")).toBeInTheDocument());
    expect(mocks.schemeHintProps).toMatchObject({ wagonId: "11-217", wagonType: "covered" });

    // модель в форме сменилась, пересчёта не было — план на экране прежний
    fireEvent.click(screen.getByRole("button", { name: "Выбрать платформу" }));
    expect(screen.getByTestId("wagon-id")).toHaveTextContent("13-401");

    expect(mocks.schemeHintProps).toMatchObject({ wagonId: "11-217", wagonType: "covered" });
  });

  it("показывает сводку мультивагонного расчёта и неразмещённый груз", () => {
    mocks.multiState = "done";
    mocks.multiResult = {
      wagon_id: "11-217",
      total_wagons: 2,
      estimated_min: 2,
      plans: [mocks.plan],
      unplaced: [{ type_id: "box", quantity: 3, reason: "does_not_fit" }],
      all_placed: false,
    };
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать мульти" }));

    expect(mocks.multiRun).toHaveBeenCalled();
    expect(screen.getByText("вагонов нужно: 2")).toBeInTheDocument();
    expect(screen.getByText("груз размещён частично")).toBeInTheDocument();
    expect(screen.getByText(/не поместилось: box×3/)).toBeInTheDocument();
    expect(mocks.savePlanOffline).toHaveBeenCalledWith(mocks.plan);
  });

  it("легенда показывает понятное имя груза, а не внутренний код типа", () => {
    mocks.plan = {
      ...mocks.plan,
      placed: [{ type_id: "box-600x400x400", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", height: 400 }],
    };
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    expect(screen.getByText("Ящик 600×400×400")).toBeInTheDocument();
    expect(container.querySelector(".legend")?.textContent).not.toContain("box-600x400x400");
  });

  it("легенда называет и грузы вне ящиков и контейнеров (v80)", () => {
    // лес, металл, рулоны, техника: локальная копия словаря знала только ящики
    // и контейнеры — в легенде появлялся внутренний код «timber-stack-6m»
    mocks.plan = {
      ...mocks.plan,
      placed: [{ type_id: "timber-stack-6m", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", height: 400 }],
    };
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    expect(screen.getByText("Штабель брёвен 6 м")).toBeInTheDocument();
    expect(container.querySelector(".legend")?.textContent).not.toContain("timber-stack-6m");
  });

  it("3D-вид описан так, как он нарисован: без обещания разреза", () => {
    // приёмка зоны «думпкар»: подпись уговаривала «продольный разрез — ближняя
    // половина скрыта», но сцена рисует вагон целиком со полупрозрачными стенами
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
    expect(container.textContent).toContain("Стены и крыша показаны полупрозрачными");
    expect(container.textContent).toContain("груз внутри виден");
    expect(container.textContent).not.toContain("продольном разрезе");
  });

  it("под легендой поясняется, что означают цвет и подпись типа груза", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
    // абзац-инструкция убран из тела вида: пояснение живёт в подсказке карточки
    const body = container.querySelector(".view-card.scene .body");
    expect(body?.textContent).not.toContain("Цвет квадрата соответствует типу груза");
    expect(screen.getByText(/Цвет квадрата соответствует типу груза/)).toBeInTheDocument();
    expect(screen.getByText(/название типа написано рядом/)).toBeInTheDocument();
  });

  it("размеры в шапке 3D расшифровываются пояснением о миллиметрах", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    // подсказка вида названа своим именем, а не общим «пояснение»
    const units = screen.getByRole("button", { name: "пояснение к 3D-виду" });
    expect(units.parentElement?.textContent).toContain("миллиметр");
  });

  it("гид по чтению плана сверху прикреплён к карточке «План сверху»", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    // связь «пояснение ↔ карточка» такая же, как у 3D-виду: подсказка вида
    // лежит в шапке своей карточки, а не висит где попало
    const card = screen.getByRole("heading", { name: "План сверху" }).closest("section.view-card");
    const hint = within(card as HTMLElement).getByRole("button", { name: "пояснение к плану сверху" });
    expect(hint.parentElement?.textContent).toContain("Каждый прямоугольник — одно место груза");
  });

  it("неизвестный вид схемы объясняется словами, а не сырым кодом", () => {
    mocks.plan = {
      ...mocks.plan,
      result_status: "NEEDS_DATA",
      norms: { ...mocks.plan.norms, compliance_status: "SOMETHING_NEW" as Plan["norms"]["compliance_status"] },
    };
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    expect(screen.getByRole("region", { name: "Вердикт по плану" }))
      .toHaveTextContent("неизвестный вид схемы");
  });

  it("открывает сохранённый план из истории и возвращается к расчёту", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "История" }));
    fireEvent.click(screen.getByRole("button", { name: "Открыть сохранённый план" }));

    expect(screen.getByRole("region", { name: "Вердикт по плану" })).toHaveTextContent("План годится");
    expect(screen.getByTestId("request-form")).toBeInTheDocument();
  });

  it("показывает отмену и ошибку расчёта доступным сообщением", () => {
    mocks.calcState = "cancelled";
    const cancelled = render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Расчёт отменён пользователем");
    cancelled.unmount();

    mocks.calcState = "error";
    mocks.calcError = "Сбой сервера";
    render(<App />);
    expect(screen.getByRole("alert")).toHaveTextContent("Сбой сервера");
  });

  it("отказ расчёта не показывает сырой код груза: «dump-ore» называется словом", () => {
    // приёмка зоны «думпкар»: отказ матрицы/массы приходит текстом сервера с
    // внутренним идентификатором места («количество места dump-ore (2)…») —
    // пользователю этот код ничего не говорит, словарь панели умеет его называть
    mocks.calcState = "error";
    mocks.calcError = "количество места dump-ore (2) превышает грузоподъёмность 90 т при массе 60000.0 кг";
    render(<App />);
    const alert = screen.getByRole("alert");
    expect(alert).not.toHaveTextContent("dump-ore");
    expect(alert).toHaveTextContent("груз думпкара");
    // шум сериализации чисел («60000.0») убирает форматировщик ошибки хука —
    // здесь проверяем только имя груза: код не должен доходить до экрана
    expect(alert).toHaveTextContent("превышает грузоподъёмность");
  });

  it("открытый из истории план виден, даже если расчёт до этого отказал", () => {
    // приёмка зоны «думпкар», четвёртый круг: в офлане думпкар не выбрать из
    // справочника (его нет в сиде) — план думпкара открывается только из кэша.
    // Но состояние отказа расчёта глушило показанный план: после «Сервер
    // недоступен» пользователь жал «Открыть» и видел первый экран вместо плана
    mocks.calcState = "error";
    mocks.calcError = "Сервер недоступен — проверьте связь и повторите запрос";
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "История" }));
    fireEvent.click(screen.getByRole("button", { name: "Открыть сохранённый план" }));
    // состояние отказа снято — повторный рендер показывает план без ошибки
    fireEvent.click(screen.getByRole("button", { name: "Расчёт" }));
    expect(screen.getByRole("region", { name: "Вердикт по плану" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("отказ расчёта называет причину и не показывает прошлый план", () => {
    // прошлый план под шапкой отказа вводил бы в заблуждение — его место не тут;
    // явное «открыть план из истории» отказ снимает (тест выше)
    mocks.calcState = "error";
    mocks.calcError = "Предупреждение после расчёта";
    render(<App />);

    expect(screen.getByRole("alert")).toHaveTextContent("Предупреждение после расчёта");
    expect(screen.queryByRole("region", { name: "Вердикт по плану" })).not.toBeInTheDocument();
  });

  it("сообщает о недостающих данных по нормативному гейту", () => {
    mocks.plan = {
      ...mocks.plan,
      result_status: "NEEDS_DATA",
      norms: { norms_status: "INSUFFICIENT_DATA", compliance_status: "NON_TYPICAL", checks: [] },
    };
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    // сырой код вида схемы не показываем — причина названа словом в вердикте
    expect(screen.getByRole("region", { name: "Вердикт по плану" }))
      .toHaveTextContent("нетиповая схема");
    expect(screen.queryByText(/NON_TYPICAL/)).not.toBeInTheDocument();
  });

  it("не подменяет неизвестную модель вагона", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Выбрать неизвестную модель" }));

    expect(screen.getByText(/Модель вагона «unknown-model» недоступна/)).toBeInTheDocument();
  });

  it("модель без номера названа причиной, а не пустыми кавычками (v98)", () => {
    // значение select сбрасывается в пустую строку, пока список моделей ещё
    // грузится: панель писала «Модель вагона «» недоступна» — подпись выглядела
    // поломкой. Пустой выбор называем своим словом
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Сбросить модель" }));

    expect(screen.getByText("Модель вагона не выбрана")).toBeInTheDocument();
    expect(screen.queryByText(/Модель вагона «» недоступна/)).not.toBeInTheDocument();
  });

  it("использует локальные данные открытого ПС без дверного проёма", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Выбрать платформу" }));
    fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));

    expect(screen.getByText(/открытая платформа, борт 500 мм/)).toBeInTheDocument();
    expect(screen.getByText(/дверного проёма нет/)).toBeInTheDocument();
  });

  it("запускает расчёт по Ctrl+Enter и Cmd+Enter только на вкладке расчёта", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(window, { key: "Enter", metaKey: true });
    expect(mocks.calcRun).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "История" }));
    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    expect(mocks.calcRun).toHaveBeenCalledTimes(2);
  });

  it("передаёт режим, отмену и время работы в форму", () => {
    mocks.calcState = "running";
    mocks.calcElapsedS = 3;
    const { unmount } = render(<App />);
    expect(screen.getByTestId("running")).toHaveTextContent("true");
    expect(screen.getByTestId("elapsed")).toHaveTextContent("3");

    fireEvent.click(screen.getByRole("button", { name: "Мультирежим" }));
    expect(screen.getByTestId("multi-mode")).toHaveTextContent("true");
    fireEvent.click(screen.getByRole("button", { name: "Отменить" }));
    expect(mocks.calcCancel).toHaveBeenCalled();
    unmount();

    mocks.calcState = "idle";
    mocks.multiState = "running";
    mocks.multiElapsedS = 7;
    render(<App />);
    expect(screen.getByTestId("elapsed")).toHaveTextContent("7");
  });
describe("App: вкладка «Паспортные данные» (v137)", () => {
  it("клик по вкладке открывает панель остатка (ветка tab === gaps)", async () => {
    render(<App />);
    const tab = screen.getByRole("button", { name: /Паспортные данные/ });
    fireEvent.click(tab);
    expect(await screen.findByText(/Паспортные данные — остаток/)).toBeInTheDocument();
  });
});

});

describe("v93: вкладка «Паспортные данные»", () => {
  it("клик по вкладке рендерит панель остатка", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Паспортные данные" }));
    expect(screen.getByRole("button", { name: "Паспортные данные" })).toHaveAttribute("aria-current", "page");
  });
});
