// Экран выгрузки DXF с метаданными: пустое состояние, метаданные для САПР, скачивание файлов.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ExportPage } from "../ExportPage";
import type { Plan, WagonInfo } from "../../api/types";

// состояние запроса вагона плана — переключается между тестами
const wagonState: { data?: WagonInfo; isPending: boolean; isError: boolean } = {
  data: undefined,
  isPending: false,
  isError: false,
};

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "wagon") return wagonState;
    return { data: undefined, isPending: false, isError: false };
  },
}));

vi.mock("../../api/client", () => ({
  api: {
    wagon: vi.fn(),
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
}));

import { downloadFile } from "../../api/client";

const covered: WagonInfo = {
  wagon_id: "11-217",
  name: "Крытый вагон 11-217",
  type: "covered",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68,
};

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p-42",
    wagon_id: "11-217",
    placed: [
      { type_id: "box", index: 2, x: 0, y: 0, z: 0, orientation: "xyz" },
      { type_id: "box", index: 1, x: 100, y: 0, z: 0, orientation: "xyz" },
    ],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
    result_status: "SUCCESS",
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "FAILED",
    failure_reason: [],
    versions: {},
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(downloadFile).mockClear();
  vi.mocked(downloadFile).mockResolvedValue(undefined);
  wagonState.data = covered;
  wagonState.isPending = false;
  wagonState.isError = false;
});

describe("ExportPage", () => {
  it("без плана — пустое состояние и переход к расчёту", () => {
    const onOpenCalc = vi.fn();
    render(<ExportPage plan={null} onOpenCalc={onOpenCalc} />);
    expect(screen.getByText(/План ещё не рассчитан/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "К расчёту" }));
    expect(onOpenCalc).toHaveBeenCalledTimes(1);
  });

  it("метаданные DXF: единицы, габариты, проём, номера мест, ссылка на план, гейты", () => {
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/\$INSUNITS = MM/)).toBeInTheDocument();
    expect(screen.getByText("13844×2764×2737 мм (Д×Ш×В)")).toBeInTheDocument();
    // положение проёма — словами: сырой код позиции сервера пользователю не показываем
    expect(screen.getByText("3794×2343 мм, посередине длинного борта")).toBeInTheDocument();
    expect(screen.queryByText(/center_side/)).toBeNull();
    // номера мест по порядку, а не по порядку массива
    expect(screen.getByText("2 шт.: 1, 2")).toBeInTheDocument();
    expect(screen.getByText("/v1/plans/p-42/manifest")).toBeInTheDocument();
    expect(screen.getByText(/гейт 1: пройдена/)).toBeInTheDocument();
    expect(screen.getByText(/гейт 2: не пройдена/)).toBeInTheDocument();
    // четыре артефакта на скачивание
    expect(screen.getByRole("button", { name: "DXF-чертёж" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PDF-эскиз" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ведомость в JSON" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ведомость в CSV" })).toBeInTheDocument();
  });

  it("цистерна без проёма: причина названа видом вагона, а не «открытый ПС»", () => {
    // у цистерны и хоппера дверного проёма нет по устройству кузова, но это не
    // открытый подвижной состав: строка метаданных объясняла отсутствие проёма
    // чужим родом вагона — эксперт в САПР видел противоречие с моделью
    wagonState.data = {
      wagon_id: "15-1755",
      name: "Цистерна модели 15-1755",
      type: "tank",
      inner: { length: 11200, width: 3200, height: 3200 },
      payload_t: 68,
    };
    render(<ExportPage plan={makePlan({ wagon_id: "15-1755" })} onOpenCalc={() => {}} />);
    const row = screen.getByRole("rowheader", { name: "Дверной проём" }).closest("tr");
    const text = row?.textContent ?? "";
    expect(text).toMatch(/цистерна/);
    expect(text).not.toMatch(/открытый ПС/);
  });

  it("модель вне известных типов: причина отсутствия проёма без выдумывания рода", () => {
    // сервер мог добавить тип ПС, которого панель не знает: род вагона не
    // называем — «нет», а не ложное «открытый ПС» или пустые скобки
    wagonState.data = {
      ...covered,
      // тип вне словаря панели: род вагона назвать нечем
      type: "special" as never,
      inner: { length: 13300, width: 2770 },
      door: undefined,
    };
    render(<ExportPage plan={makePlan({ placed: [] })} onOpenCalc={() => {}} />);
    const row = screen.getByRole("rowheader", { name: "Дверной проём" }).closest("tr");
    expect(row?.textContent).toContain("нет");
    expect(row?.textContent).not.toContain("()");
  });

  it("отказанный план (FAILED/NO_PLAN): выгрузка заблокирована, как в статус-баре", () => {
    // сервер отдаёт файлы только для SUCCESS и PARTIALLY_PLACED (_exportable):
    // страница выгрузки предлагала эскиз для любого плана, и клик по отказу
    // заканчивался ошибкой 409 вместо названной причины
    for (const status of ["FAILED", "NO_PLAN"] as const) {
      cleanup();
      render(<ExportPage plan={makePlan({ result_status: status })} onOpenCalc={() => {}} />);
      expect(screen.getByRole("button", { name: /PDF-эскиз/ })).toBeDisabled();
      expect(screen.getByRole("button", { name: /DXF-чертёж/ })).toBeDisabled();
      expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
    }
  });

  it("NEEDS_DATA: выгрузка заблокирована с причиной — сервер не отдаёт файлы (409)", () => {
    // сервер отвечает на PDF/DXF для плана NEEDS_DATA отказом 409: страница
    // предлагала скачивание, и каждый клик заканчивался ошибкой
    const needs = makePlan({ result_status: "NEEDS_DATA" });
    render(<ExportPage plan={needs} onOpenCalc={() => {}} />);
    for (const name of [/PDF-эскиз/, /DXF-чертёж/, /ведомость в JSON/, /ведомость в CSV/]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
  });

  it("подсказка для САПР не обещает слоёв, которых в DXF нет", () => {
    // сервер рисует все места на одном слое («0»), номерами мест; слоёв по
    // type_id в файле нет — прежняя подсказка обещала их, и проверка в САПР
    // упиралась в несуществующие слои
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    const hint = screen.getAllByRole("button", { name: "пояснение" })
      .find((h) => h.closest("p")?.textContent?.includes("AutoCAD"));
    expect(hint).toBeDefined();
    const text = hint!.closest("p")!.textContent ?? "";
    expect(text).not.toMatch(/отдельный слой/i);
    expect(text).not.toMatch(/имя слоя/i);
    // что действительно есть в файле: единицы, начало координат, номера мест
    expect(text).toMatch(/миллиметры/i);
    expect(text).toMatch(/\(0,0\)/);
  });

  it("вагон ещё грузится — габариты с пометкой загрузки", () => {
    wagonState.data = undefined;
    wagonState.isPending = true;
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText("загрузка…")).toBeInTheDocument();
  });

  it("вагон недоступен — честная заглушка вместо цифр", () => {
    wagonState.data = undefined;
    wagonState.isError = true;
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText(/недоступны — сверьтесь с карточкой модели/)).toBeInTheDocument();
  });

  it("открытый ПС: без высоты и без проёма — другие формулировки", () => {
    // настоящая платформа: у открытого ПС проёма нет по роду вагона
    wagonState.data = {
      ...covered,
      type: "open",
      open_kind: "platform",
      inner: { length: 13300, width: 2770 },
      door: undefined,
    };
    const plan = makePlan({ placed: [] });
    render(<ExportPage plan={plan} onOpenCalc={() => {}} />);
    expect(screen.getByText("13300×2770 мм (Д×Ш)")).toBeInTheDocument();
    expect(screen.getByText("нет (открытый ПС)")).toBeInTheDocument();
    expect(screen.getByText("груз не размещён")).toBeInTheDocument();
  });

  it("высота проёма не опубликована — причиной, а не «?» или null", () => {
    // «?» ничего не объяснял: паспорт модели не публикует высоту — так и говорим
    wagonState.data = { ...covered, door: { width: 3794, height: null, position: "center_side" } };
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    expect(screen.getByText("3794 мм, высота не опубликована, посередине длинного борта")).toBeInTheDocument();
  });

  it("скачивание DXF: имя файла с номером плана, успех — словами", async () => {
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "DXF-чертёж" }));
    expect(vi.mocked(downloadFile)).toHaveBeenCalledWith("/v1/plans/p-42/dxf", "чертёж-p-42.dxf");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("DXF-чертёж плана p-42 готов"));
  });

  it("отказ скачивания — причина в алерте страницы", async () => {
    vi.mocked(downloadFile).mockRejectedValueOnce(new Error("Сервер недоступен"));
    render(<ExportPage plan={makePlan()} onOpenCalc={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "PDF-эскиз" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Не удалось скачать PDF-эскиз плана p-42"),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Сервер недоступен");
  });
});
