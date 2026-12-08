// Закрытие пробелов покрытия: Hint, StatusBar, SchemeHint, FasteningSchemesPanel, Header, PlanWarnings.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { Hint } from "../Hint";
import { StatusBar } from "../StatusBar";
import { downloadFailureText } from "../downloadsText";
import { SchemeHint } from "../SchemeHint";
import { FasteningSchemesPanel } from "../FasteningSchemesPanel";
import { Header } from "../Header";
import { PlanWarnings } from "../PlanWarnings";
import type { Plan } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: {
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
    fasteningSchemes: vi.fn(),
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
}));

import { api, downloadFile } from "../../api/client";

const BASE_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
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

beforeEach(() => {
  vi.mocked(downloadFile).mockReset();
  vi.mocked(downloadFile).mockResolvedValue(undefined);
  vi.mocked(api.fasteningSchemes).mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Hint — пробелы взаимодействия", () => {
  it("клик по кнопке открывает подсказку (aria-expanded=true), повторный клик закрывает", async () => {
    const user = userEvent.setup();
    render(<Hint text="Пояснение к полю" />);
    const btn = screen.getByRole("button", { name: "пояснение" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    // закрытый поповер скрыт от скринридера, но текст остаётся в разметке
    expect(screen.getByText("Пояснение к полю")).toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).toBeNull();

    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    // открытый поповер доступен как tooltip и связан с кнопкой
    const pop = screen.getByRole("tooltip");
    expect(pop).toHaveTextContent("Пояснение к полю");
    expect(btn.getAttribute("aria-describedby")).toBe(pop.id);

    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  it("onBlur закрывает открытую подсказку", async () => {
    const user = userEvent.setup();
    render(<Hint text="Текст" />);
    const btn = screen.getByRole("button", { name: "пояснение" });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    await user.tab(); // уход фокуса с кнопки
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  it("Escape на window закрывает открытую подсказку, другой ключ — нет", async () => {
    const user = userEvent.setup();
    render(<Hint text="Текст" />);
    const btn = screen.getByRole("button", { name: "пояснение" });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    });
    expect(btn).toHaveAttribute("aria-expanded", "true");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });
});

describe("StatusBar — пробелы ветвей", () => {
  it("gate1/gate2 NOT_CHECKED и norms NOT_CHECKED рендерятся своими чипами", () => {
    const plan: Plan = {
      ...BASE_PLAN,
      gate1_status: "NOT_CHECKED",
      gate2_status: "NOT_CHECKED",
      norms: { norms_status: "NOT_CHECKED", compliance_status: "NOT_CHECKED", checks: [] },
    };
    render(<StatusBar plan={plan} />);
    expect(screen.getByText("проверка размещения: не проводилась").closest(".chip")).toHaveClass("bad");
    expect(screen.getByText("проверка крепления: не проводилась").closest(".chip")).toHaveClass("bad");
    expect(screen.getByText("правила перевозки: не проводилась").closest(".chip")).toHaveClass("warn");
  });

  it("не показывет блок проверок, если checks не массив (undefined)", () => {
    const plan = {
      ...BASE_PLAN,
      norms: { norms_status: "PASSED", compliance_status: "TYPICAL_SCHEME", checks: undefined },
    } as unknown as Plan;
    render(<StatusBar plan={plan} />);
    expect(screen.queryByText(/Проверки по правилам перевозок/)).not.toBeInTheDocument();
  });

  it("не показывает 'не вошло' при unplaced = [] и показывает при quantity > 0", () => {
    const { rerender } = render(<StatusBar plan={BASE_PLAN} />);
    expect(screen.queryByText(/не поместилось:/)).not.toBeInTheDocument();
    rerender(<StatusBar plan={{ ...BASE_PLAN, unplaced: [{ type_id: "b", quantity: 2, reason: "x" }, { type_id: "c", quantity: 3, reason: "y" }] }} />);
    expect(screen.getByText("не поместилось: 5")).toBeInTheDocument();
  });

  it("скачивание всех форматов: успех вызывает downloadFile с верными URL", async () => {
    const user = userEvent.setup();
    render(<StatusBar plan={BASE_PLAN} />);
    await user.click(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" }));
    await user.click(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" }));
    await user.click(screen.getByRole("button", { name: "Скачать ведомость крепления в JSON" }));
    await user.click(screen.getByRole("button", { name: "Скачать ведомость крепления в CSV" }));
    await waitFor(() => expect(downloadFile).toHaveBeenCalledTimes(4));
    expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/pdf", "p1.pdf");
    expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/dxf", "p1.dxf");
    expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/manifest?format=json", "p1.json");
    expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/manifest?format=csv", "p1.csv");
  });

  it("неизвестный result_status → человеческая фраза, код в подсказке", () => {
    const plan = { ...BASE_PLAN, result_status: "UNKNOWN_STATUS" } as unknown as Plan;
    render(<StatusBar plan={plan} />);
    expect(screen.queryByText("UNKNOWN_STATUS")).not.toBeInTheDocument();
    expect(screen.getByTitle("UNKNOWN_STATUS")).toHaveTextContent("статус вне известного перечня");
  });

  it("ошибка скачивания (не-Error) показывается через String(e) в alert", async () => {
    const user = userEvent.setup();
    vi.mocked(downloadFile).mockRejectedValueOnce("таймаут сети");
    render(<StatusBar plan={BASE_PLAN} />);
    await user.click(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" }));
    // отказ называет файл, план и причину словами, без служебного префикса
    expect(await screen.findByRole("alert")).toHaveTextContent(
      downloadFailureText("dxf", BASE_PLAN.plan_id, "таймаут сети"),
    );
  });
});

describe("SchemeHint — все префиксы kindByWagon и граничные случаи", () => {
  const SCHEMES = {
    schemes: [
      { category: "tarno-shtuchny", chapter: "глава 11", means: ["брус"], norm_point: "п. 11.1" },
      { category: "liquid", chapter: "глава 15", means: [], norm_point: "п. 15.1" },
      { category: "bulk", chapter: "глава 13", means: ["крышка"], norm_point: "п. 13.1" },
      { category: "dumpcar", chapter: "глава 14", means: ["фиксатор"], norm_point: "п. 14.1" },
    ],
  };

  const cases: Array<[string, string]> = [
    ["11-217", "глава 11"],
    ["12-066", "глава 11"],
    ["13-401", "глава 11"],
    ["15-001", "глава 15"],
    ["16-001", "глава 11"],
    ["19-001", "глава 13"],
    ["20-001", "глава 13"],
    ["22-001", "глава 13"],
    ["25-001", "глава 13"],
    ["55-001", "глава 13"],
    ["31-001", "глава 14"],
    ["32-001", "глава 14"],
    ["33-001", "глава 14"],
    ["99-999", "глава 11"], // неизвестный префикс → tarno-shtuchny
  ];

  for (const [wagonId, chapter] of cases) {
    it(`wagonId=${wagonId} → категория схемы ${chapter}`, async () => {
      vi.mocked(api.fasteningSchemes).mockResolvedValue(SCHEMES);
      const { container } = render(<SchemeHint wagonId={wagonId} />);
      await waitFor(() => expect(container.textContent).toContain(`Раздел правил перевозок: ${chapter}`));
    });
  }

  it("категория не найдена в списке схем → рендерит null", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [{ category: "liquid", chapter: "глава 15", means: [], norm_point: "п. 15.1" }],
    });
    const { container } = render(<SchemeHint wagonId="19-001" />); // ищет bulk, в ответе только liquid
    await waitFor(() => expect(api.fasteningSchemes).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
  });

  it("ошибка запроса → setScheme(null), рендерит null", async () => {
    vi.mocked(api.fasteningSchemes).mockRejectedValue(new Error("boom"));
    const { container } = render(<SchemeHint wagonId="11-217" />);
    await waitFor(() => expect(api.fasteningSchemes).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
  });
});

describe("FasteningSchemesPanel — пробелы ветвей", () => {
  it("ошибка загрузки не-Error → сообщение как есть", async () => {
    vi.mocked(api.fasteningSchemes).mockRejectedValue("сбой 500");
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText(/Не загружены: сбой 500/)).toBeInTheDocument());
  });

  it.each([
    [429, "Слишком много запросов"],
    [401, "Требуется авторизация"],
    [403, "Доступ запрещён"],
    [500, "Ошибка сервера (500)"],
  ])("код %i → понятная причина, как у остальных панелей", async (status, text) => {
    // мок клиента в этом файле не отдаёт ApiError — строим ошибку с тем же видом
    vi.mocked(api.fasteningSchemes).mockRejectedValue(Object.assign(new Error("detail"), { status }));
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes(text))).toBeInTheDocument());
  });

  it("повторный клик по открытой группе закрывает её (open → null)", async () => {
    const user = userEvent.setup();
    vi.mocked(api.fasteningSchemes).mockResolvedValue({
      schemes: [{ category: "Лес", chapter: "Гл. 12", means: ["ремень"], norm_point: "п. 12.1" }],
    });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText(/1 родов груза/)).toBeInTheDocument());
    const btn = screen.getByText("Лес").closest("button")!;
    expect(btn).toHaveAttribute("aria-expanded", "false");

    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Раздел правил перевозок: глава 12")).toBeInTheDocument();

    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Раздел правил перевозок: глава 12")).not.toBeInTheDocument();
  });

  it("состояние загрузки до резолва промиса", () => {
    vi.mocked(api.fasteningSchemes).mockImplementation(() => new Promise(() => {}));
    render(<FasteningSchemesPanel />);
    expect(screen.getByText("Загрузка…")).toBeInTheDocument();
  });

  it("пустой список схем → '0 родов груза' без элементов", async () => {
    vi.mocked(api.fasteningSchemes).mockResolvedValue({ schemes: [] });
    render(<FasteningSchemesPanel />);
    await waitFor(() => expect(screen.getByText("0 родов груза")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /повторить/i })).not.toBeInTheDocument();
  });
});

describe("Header — клик по теме", () => {
  const renderHeader = (overrides: Partial<Parameters<typeof Header>[0]> = {}) => {
    const props: Parameters<typeof Header>[0] = {
      tab: "calc",
      onTab: vi.fn(),
      health: "online",
      offlineCount: 0,
      themeMode: "system",
      resolved: "light",
      onTheme: vi.fn(),
      ...overrides,
    };
    render(<Header {...props} />);
    return props;
  };

  it("клик по кнопке темы вызывает onTheme со следующим режимом (system→light→dark→system)", async () => {
    const user = userEvent.setup();
    const onTheme = vi.fn();
    renderHeader({ themeMode: "system", onTheme });
    await user.click(screen.getByRole("button", { name: /тема: авто/ }));
    expect(onTheme).toHaveBeenCalledWith("light");
  });

  it("клик по теме light → dark, dark → system", async () => {
    const user = userEvent.setup();
    const onTheme = vi.fn();
    const { unmount } = render(<Header tab="calc" onTab={vi.fn()} health="online" offlineCount={0}
      themeMode="light" resolved="light" onTheme={onTheme} />);
    await user.click(screen.getByRole("button", { name: /тема: светлая/ }));
    expect(onTheme).toHaveBeenCalledWith("dark");
    unmount();

    const onTheme2 = vi.fn();
    render(<Header tab="calc" onTab={vi.fn()} health="online" offlineCount={0}
      themeMode="dark" resolved="dark" onTheme={onTheme2} />);
    await user.click(screen.getByRole("button", { name: /тема: тёмная/ }));
    expect(onTheme2).toHaveBeenCalledWith("system");
  });

  it("клик по вкладкам вызывает onTab с id вкладки", async () => {
    const user = userEvent.setup();
    const onTab = vi.fn();
    renderHeader({ onTab });
    await user.click(screen.getByRole("button", { name: "История" }));
    expect(onTab).toHaveBeenCalledWith("history");
    await user.click(screen.getByRole("button", { name: "Каталог" }));
    expect(onTab).toHaveBeenCalledWith("catalog");
    await user.click(screen.getByRole("button", { name: "Расчёт" }));
    expect(onTab).toHaveBeenCalledWith("calc");
  });

  it("offlineCount > 0 показывает счётчик кэша, = 0 — нет", () => {
    const { unmount } = render(<Header tab="calc" onTab={vi.fn()} health="offline" offlineCount={4}
      themeMode="system" resolved="light" onTheme={vi.fn()} />);
    // согласование по числу: «4 плана», а не «4 планов»
    expect(screen.getByText(/офлайн: 4 плана в кэше/)).toBeInTheDocument();
    unmount();
    render(<Header tab="calc" onTab={vi.fn()} health="offline" offlineCount={0}
      themeMode="system" resolved="light" onTheme={vi.fn()} />);
    expect(screen.getByText(/^офлайн$/)).toBeInTheDocument();
    expect(screen.queryByText(/планов в кэше/)).not.toBeInTheDocument();
  });
});

describe("PlanWarnings — fallback-ветви", () => {
  const base = {
    plan_id: "p", wagon_id: "11-217", placed: [], unplaced: [],
    fastening: { means: [] }, norms: {}, result_status: "SUCCESS",
    solver_status: "OPTIMAL", plan_source: "L1",
  } as unknown as Plan;

  it("warnings отсутствует (undefined) → null", () => {
    const { container } = render(<PlanWarnings plan={base} />);
    expect(container.firstChild).toBeNull();
  });

  it("СРОК_СЛУЖБЫ_ИСТЁК без objects и value → пустая модель и '?'", () => {
    const plan = { ...base, warnings: [{ code: "СРОК_СЛУЖБЫ_ИСТЁК" }] } as unknown as Plan;
    render(<PlanWarnings plan={plan} />);
    expect(screen.getByText(/Модель : назначенный срок службы истёк \(возраст \? лет\)/)).toBeInTheDocument();
  });

  it("СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ с пустым objects и value=null → '?'", () => {
    const plan = { ...base, warnings: [{ code: "СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ", objects: [], value: null }] } as unknown as Plan;
    render(<PlanWarnings plan={plan} />);
    expect(screen.getByText(/остаток срока службы \? лет/)).toBeInTheDocument();
  });

  it("СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ без objects вообще → пустая модель", () => {
    const plan = { ...base, warnings: [{ code: "СРОК_СЛУЖБЫ_ЗАКАНЧИВАЕТСЯ", value: 1 }] } as unknown as Plan;
    render(<PlanWarnings plan={plan} />);
    expect(screen.getByText(/Модель : остаток срока службы 1 лет/)).toBeInTheDocument();
  });

  it("объект без code → fallback с действием", () => {
    const plan = { ...base, warnings: [{}] } as unknown as Plan;
    render(<PlanWarnings plan={plan} />);
    expect(screen.getByText(/предупреждение без описания/)).toBeInTheDocument();
  });
});
