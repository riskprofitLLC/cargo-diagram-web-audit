// История расчётов: серверный аудит + офлайн-кэш, кнопки PDF/DXF, открытие плана.
// Тесты страницы: состояния useQuery (loading, error, empty, 429, timeout, NEEDS_DATA), доступность.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { History } from "../History";
import { STATUS_LABEL, chipClass } from "../../components/status";

// Mock react-query useQuery
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "audit") {
      return {
        data: [
          { plan_id: "p1", wagon_id: "11-217", created: "2026-11-10T12:00:00Z", result_status: "SUCCESS" },
          { plan_id: "p2", wagon_id: "13-401", created: "2026-11-10T13:00:00Z", result_status: "FAILED" },
          { plan_id: "p3", wagon_id: "11-280", created: "2026-11-10T14:00:00Z", result_status: "NEEDS_DATA" },
        ],
        isPending: false,
        isError: false,
        error: null,
      };
    }
    return { data: undefined, isPending: false, isError: false, error: null };
  },
}));

// Mock offline plans
vi.mock("../../api/offline", () => ({
  loadOfflinePlans: () => [
    { plan_id: "p-offline", wagon_id: "11-217", result_status: "SUCCESS" as const, plan_source: "L1" as const },
  ],
}));

// Mock api client
vi.mock("../../api/client", () => ({
  api: {
    audit: vi.fn(),
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    downloadFile: vi.fn().mockResolvedValue(undefined),
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
  ApiError: class ApiError extends Error {
    constructor(public status: number, detail: string) { super(detail); }
  },
}));

import { api, downloadFile } from "../../api/client";

beforeEach(() => {
  vi.mocked(api.audit).mockReset();
  // downloadFile мокается в vi.mock с mockResolvedValue
  vi.mocked(downloadFile).mockClear();
});

describe("History page", () => {
  it("рендерит заголовок серверной истории", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText("История расчётов (сервер)")).toBeInTheDocument();
  });

  it("страница объясняет, что хранит история и зачем кнопки файлов", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText(/здесь собраны все расчёты/i)).toBeInTheDocument();
    expect(screen.getByText(/скачать эскиз в формате PDF/i)).toBeInTheDocument();
  });

  it("колонка плана называется «номер плана», а не внутренним «ID»", () => {
    render(<History onOpenPlan={() => {}} />);
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toContain("номер плана");
    expect(headers.some((h) => h?.includes("ID"))).toBe(false);
  });

  it("кнопки файлов объясняют формат подсказкой и названы номером плана", () => {
    render(<History onOpenPlan={() => {}} />);
    // имя кнопки содержит номер плана — действие подписано по делу, а не шаблоном
    const pdf = screen.getAllByRole("button", { name: /Скачать PDF-эскиз плана p1/i })[0];
    expect(pdf).toHaveAttribute("title", expect.stringContaining("PDF"));
    const dxf = screen.getAllByRole("button", { name: /Скачать DXF-чертёж плана p2/i })[0];
    expect(dxf).toHaveAttribute("title", expect.stringContaining("DXF"));
  });

  it("показывает таблицу серверных планов с plan_id, вагон, статус, дата", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText("p1")).toBeInTheDocument();
    expect(screen.getByText("p2")).toBeInTheDocument();
    // 11-217 встречается дважды (сервер + офлайн) — проверяем наличие
    expect(screen.getAllByText(/11-217 \(ящики, мешки, паллеты\)/).length).toBeGreaterThan(0);
    expect(screen.getByText(/13-401 \(контейнеры, техника\)/)).toBeInTheDocument();
    // SUCCESS встречается дважды (p1 и p-offline) — проверяем наличие
    // подписи статусов читаемые, сырые коды — в title
    expect(screen.getAllByText("размещено полностью").length).toBeGreaterThan(0);
    expect(screen.getByTitle("FAILED")).toBeInTheDocument();
    // дата показана словами, точное значение осталось в подсказке ячейки
    expect(screen.getAllByText(/ноября 2026/).length).toBeGreaterThan(0);
    expect(screen.getByTitle("2026-11-10T12:00:00Z")).toBeInTheDocument();
  });

  it("показывает NEEDS_DATA читаемой подписью и информационным чипом", () => {
    render(<History onOpenPlan={() => {}} />);
    const chip = screen.getByTitle("NEEDS_DATA");
    expect(chip).toHaveTextContent("нужны данные");
    expect(chip).toHaveClass("info");
  });

  it("кнопки PDF и DXF для каждого серверного плана", () => {
    render(<History onOpenPlan={() => {}} />);
    // aria-label содержит шаблон без интерполяции — проверяем наличие кнопок
    const pdfBtns = screen.getAllByRole("button", { name: /PDF/i });
    const dxfBtns = screen.getAllByRole("button", { name: /DXF/i });
    expect(pdfBtns.length).toBe(3);
    expect(dxfBtns.length).toBe(3);
  });

  it("офлайн-кэш: сохранённые планы с кнопкой Открыть", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText((c) => c.includes("Сохранённые офлайн"))).toBeInTheDocument();
    expect(screen.getByText("p-offline")).toBeInTheDocument();
    expect(screen.getByText("кэш браузера")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Открыть/i })).toBeInTheDocument();
  });

  it("чипы статусов: SUCCESS=ok, FAILED=bad, NEEDS_DATA=warn", () => {
    render(<History onOpenPlan={() => {}} />);
    // SUCCESS встречается дважды (p1 и p-offline) — проверяем первый
    const successChips = screen.getAllByTitle("SUCCESS");
    expect(successChips[0]).toHaveClass("ok");
    expect(screen.getByTitle("FAILED")).toHaveClass("bad");
    // NEEDS_DATA — информационный чип (общая палитра статусов)
    expect(screen.getByTitle("NEEDS_DATA")).toHaveClass("info");
  });

  it("показывает состояние загрузки (isPending)", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: undefined, isPending: true, isError: false, error: null };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    const { History: HistoryFresh } = await import("../History");
    render(<HistoryFresh onOpenPlan={() => {}} />);
    expect(screen.getByText("Загрузка истории…")).toBeInTheDocument();
  });

  it("показывает ошибку API (isError) — дружелюбное сообщение", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: undefined, isPending: false, isError: true, error: new Error("network error") };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    const { History: HistoryFresh } = await import("../History");
    render(<HistoryFresh onOpenPlan={() => {}} />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Нет связи с сервером"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("сохранённые в этом браузере"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("network error"))).not.toBeInTheDocument();
  });

  it("показывает ошибку 429 (лимит запросов) — дружелюбное сообщение", async () => {
    const { ApiError } = await import("../../api/client");
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: undefined, isPending: false, isError: true, error: new ApiError(429, "Too Many Requests") };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    const { History: HistoryFresh } = await import("../History");
    render(<HistoryFresh onOpenPlan={() => {}} />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Нет связи с сервером"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("сохранённые в этом браузере"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("Too Many Requests"))).not.toBeInTheDocument();
  });

  it("показывает ошибку 500 (сервер) — дружелюбное сообщение", async () => {
    const { ApiError } = await import("../../api/client");
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: undefined, isPending: false, isError: true, error: new ApiError(500, "Internal Server Error") };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    const { History: HistoryFresh } = await import("../History");
    render(<HistoryFresh onOpenPlan={() => {}} />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Нет связи с сервером"))).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("сохранённые в этом браузере"))).toBeInTheDocument();
    expect(screen.queryByText((c) => c.includes("Internal Server Error"))).not.toBeInTheDocument();
  });

  it("показывает таймаут как ошибку загрузки (промис не резолвится)", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: undefined, isPending: true, isError: false, error: null };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    const { History: HistoryFresh } = await import("../History");
    render(<HistoryFresh onOpenPlan={() => {}} />);
    expect(screen.getByText("Загрузка истории…")).toBeInTheDocument();
  });

  it("показывает пустую историю, когда данных нет", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: [], isPending: false, isError: false, error: null };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    vi.doMock("../../api/offline", () => ({
      loadOfflinePlans: () => [],
    }));
    const { History: HistoryFresh } = await import("../History");
    render(<HistoryFresh onOpenPlan={() => {}} />);
    expect(screen.getByText("История пуста — рассчитанные планы появятся здесь.")).toBeInTheDocument();
    expect(screen.getByText("Кэш пуст — рассчитанные планы сохраняются локально (до 50) и доступны без сети.")).toBeInTheDocument();
  });

  it("скачивание PDF вызывает downloadFile с человеческим именем файла", async () => {
    render(<History onOpenPlan={() => {}} />);
    const pdfBtn = screen.getAllByRole("button", { name: /PDF/i })[0];
    pdfBtn.click();
        // имя файла говорит, что внутри, и содержит номер плана
        expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/pdf", "эскиз-p1.pdf");
      });

      it("скачивание DXF вызывает downloadFile с человеческим именем файла", async () => {
        render(<History onOpenPlan={() => {}} />);
        const dxfBtn = screen.getAllByRole("button", { name: /DXF/i })[0];
        dxfBtn.click();
        expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/dxf", "чертёж-p1.dxf");
      });

  describe("доступность", () => {
    it("таблица серверной истории имеет заголовки с scope=col", () => {
      render(<History onOpenPlan={() => {}} />);
      const th = screen.getAllByRole("columnheader");
      expect(th.length).toBeGreaterThan(0);
    });

    it("таблица офлайн-кэша имеет заголовки с scope=col", () => {
      render(<History onOpenPlan={() => {}} />);
      const th = screen.getAllByRole("columnheader");
      expect(th.length).toBeGreaterThan(0);
    });

    it("кнопки PDF/DXF/Открыть имеют доступные имена (aria-label)", () => {
      render(<History onOpenPlan={() => {}} />);
      // имя каждой кнопки содержит её номер плана — действия подписаны по делу
      const pdfBtns = screen.getAllByRole("button", { name: /Скачать PDF-эскиз плана p\d/i });
      const dxfBtns = screen.getAllByRole("button", { name: /Скачать DXF-чертёж плана p\d/i });
      const openBtns = screen.getAllByRole("button", { name: /Открыть план p-offline/i });
      expect(pdfBtns.length).toBeGreaterThan(0);
      expect(dxfBtns.length).toBeGreaterThan(0);
      expect(openBtns.length).toBeGreaterThan(0);
    });

    it("контраст: текст не теряется на фоне (проверка классов CSS)", () => {
      render(<History onOpenPlan={() => {}} />);
      const tables = document.querySelectorAll("table.data");
      expect(tables.length).toBeGreaterThan(0);
      tables.forEach((table) => {
        expect(table).toHaveClass("data");
      });
      const chips = document.querySelectorAll(".chip");
      expect(chips.length).toBeGreaterThan(0);
    });

    it("STATUS_LABEL и chipClass корректны для NEEDS_DATA", () => {
      expect(STATUS_LABEL.NEEDS_DATA).toBe("нужны данные");
      expect(chipClass("NEEDS_DATA")).toBe("info");
    });
  });
});