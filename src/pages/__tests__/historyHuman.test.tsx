// История человеческим языком и скачивание артефактов словами:
// дата аудита, пояснение к номеру плана, подписанные действия, состояние и отказ.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { artifactFileName, formatAuditDate } from "../historyText";
// подписи выгрузки — общий словарь со статус-баром: одно состояние на обе страницы
import {
  downloadBusyText,
  downloadDoneText,
  downloadFailureText,
  downloadTitle,
} from "../../components/downloadsText";

// номера планов как на сервере (uuid.uuid4().hex[:12]) — не читаемые глазами
const PLAN_A = "a1b2c3d4e5f6";
const PLAN_B = "0f1e2d3c4b5a";

describe("historyText — текст истории для человека", () => {
  it("дата аудита словами по часам сервера, минуты с ведущим нулём", () => {
    expect(formatAuditDate("2026-11-10T12:05:00Z")).toBe("10 ноября 2026, 12:05 UTC");
    expect(formatAuditDate("2026-01-02T09:07:00Z")).toBe("2 января 2026, 09:07 UTC");
  });

  it("мусор или пусто вместо даты — честная заглушка без падения", () => {
    expect(formatAuditDate("не дата")).toBe("дата неизвестна");
    expect(formatAuditDate("")).toBe("дата неизвестна");
    // сервер мог прислать null при смене контракта — не показываем эпоху 1970
    expect(formatAuditDate(undefined as unknown as string)).toBe("дата неизвестна");
  });

  it("артефакты подписаны словами в обоих форматах", () => {
    expect(downloadTitle("pdf")).toBe("PDF-эскиз");
    expect(downloadTitle("dxf")).toBe("DXF-чертёж");
    // состояние процесса называет файл целиком, а не голый формат
    expect(downloadBusyText("pdf")).toBe("Готовим PDF-эскиз…");
    expect(downloadBusyText("dxf")).toBe("Готовим DXF-чертёж…");
    // успех подтверждаем словами: какой файл и чей план готов
    expect(downloadDoneText("pdf", PLAN_A)).toBe(`PDF-эскиз плана ${PLAN_A} готов`);
  });

  it("имя файла говорит формат и содержит номер плана", () => {
    expect(artifactFileName(PLAN_A, "pdf")).toBe(`эскиз-${PLAN_A}.pdf`);
    expect(artifactFileName(PLAN_B, "dxf")).toBe(`чертёж-${PLAN_B}.dxf`);
  });

  it("отказ скачивания называет файл, план и причину", () => {
    expect(downloadFailureText("pdf", PLAN_A, "Ошибка сервера (500). Попробуйте позже.")).toBe(
      `Не удалось скачать PDF-эскиз плана ${PLAN_A} — Ошибка сервера (500). Попробуйте позже.`,
    );
  });

  it("пустая причина не оставляет предложение без объяснения", () => {
    const expected = `Не удалось скачать DXF-чертёж плана ${PLAN_B} — причина неизвестна`;
    // причина не пришла вовсе
    expect(downloadFailureText("dxf", PLAN_B)).toBe(expected);
    // причина пришла пробелами — для пользователя это то же самое, что молчание
    expect(downloadFailureText("dxf", PLAN_B, "   ")).toBe(expected);
  });
});

// --- страница: аудит-трейл человеческим языком -------------------------------

vi.mock("@tanstack/react-query", async (importOriginal) => {
  // провайдеры нужны и под моком: страница рендерится внутри QueryClientProvider
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
      if (queryKey[0] === "audit") {
        return {
          data: [
            { plan_id: PLAN_A, wagon_id: "11-217", created: "2026-11-10T12:05:00Z", result_status: "SUCCESS" },
            { plan_id: PLAN_B, wagon_id: "13-401", created: "2026-11-09T08:30:00Z", result_status: "FAILED" },
            // сервер прислал пустую дату — страница обязана назвать это словами
            { plan_id: "ff00aa11bb22", wagon_id: "11-280", created: "", result_status: "NEEDS_DATA" },
          ],
          isPending: false,
          isError: false,
          error: null,
        };
      }
      return { data: undefined, isPending: false, isError: false, error: null };
    },
  };
});

vi.mock("../../api/offline", () => ({
  loadOfflinePlans: () => [{ plan_id: "cafe1234babe", wagon_id: "12-132", result_status: "PARTIALLY_PLACED" as const }],
}));

vi.mock("../../api/client", () => ({
  api: {
    audit: vi.fn(),
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
}));

import { History } from "../History";
import { downloadFile } from "../../api/client";

beforeEach(() => {
  vi.mocked(downloadFile).mockClear();
});

describe("History — аудит-трейл человеческим языком", () => {
  it("заголовок сохраняет формулировку и добавляет число расчётов", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText("История расчётов (сервер)")).toBeInTheDocument();
    expect(screen.getByText(/всего 3/)).toBeInTheDocument();
  });

  it("страница объясняет, что такое номер плана и как называются файлы", () => {
    render(<History onOpenPlan={() => {}} />);
    const intro = screen.getByText(/здесь собраны все расчёты/i);
    expect(intro).toHaveTextContent(/Номер плана — короткий код расчёта/i);
    expect(intro).toHaveTextContent(/эскиз-номер\.pdf/i);
    expect(intro).toHaveTextContent(/чертёж-номер\.dxf/i);
  });

  it("дата показана словами, точное значение осталось в подсказке ячейки", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText("10 ноября 2026, 12:05 UTC")).toBeInTheDocument();
    expect(screen.getByTitle("2026-11-10T12:05:00Z")).toBeInTheDocument();
  });

  it("пустая дата названа заглушкой, а не эпохой 1970 и не молчанием", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByText("дата неизвестна")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/1970|Invalid|NaN/i);
  });

  it("номер плана не голый код: у ячейки пояснение и подпись для чтения вслух", () => {
    render(<History onOpenPlan={() => {}} />);
    const cell = screen.getByTitle(`Номер плана ${PLAN_A} — по нему сервер находит расчёт`);
    // сам номер остаётся текстом ячейки (его копируют), но читается как «номер плана …»
    expect(cell).toHaveTextContent(`номер плана ${PLAN_A}`);
    // та же забота про офлайн-кэш
    const offlineCell = screen.getByTitle(`Номер плана cafe1234babe — по нему сервер находит расчёт`);
    expect(offlineCell).toHaveTextContent("номер плана cafe1234babe");
  });

  it("действия подписаны номером плана, а не шаблоном без подстановки", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByRole("button", { name: `Скачать PDF-эскиз плана ${PLAN_A}` })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Скачать DXF-чертёж плана ${PLAN_B}` })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Открыть план cafe1234babe" })).toBeInTheDocument();
  });

  it("статусы по-прежнему словами, отказ читаем", () => {
    render(<History onOpenPlan={() => {}} />);
    expect(screen.getByTitle("FAILED")).toHaveTextContent("отказ");
    expect(screen.getByTitle("SUCCESS")).toHaveTextContent("размещено полностью");
  });
});

// --- страница: скачивание PDF/DXF словами ------------------------------------

describe("History — скачивание артефактов словами", () => {
  /** Серверная история из одной строки + управляемый исход скачивания. */
  async function renderWithDownload(result: "pending" | "fail" | "ok") {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    let finish: (() => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              { plan_id: PLAN_A, wagon_id: "11-217", created: "2026-11-10T12:05:00Z", result_status: "SUCCESS" },
            ]),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
      ),
    );
    // шпион создаём здесь и возвращаем наружу: у мока верхнего уровня свой экземпляр
    const spy =
      result === "fail"
        ? vi.fn().mockRejectedValue(new Error("архив плана недоступен"))
        : result === "pending"
          ? vi.fn(
              () =>
                new Promise<void>((resolve) => {
                  finish = resolve;
                }),
            )
          : vi.fn().mockResolvedValue(undefined);
    vi.doMock("../../api/client", async () => {
      const actual = await vi.importActual<typeof import("../../api/client")>("../../api/client");
      return { ...actual, downloadFile: spy };
    });
    const { History: H } = await import("../History");
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <H onOpenPlan={() => {}} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText(PLAN_A)).toBeInTheDocument());
    return { done: () => finish?.(), spy };
  }

  it("пока файл готовится, кнопка подписана состоянием, а строка объявлена вслух", async () => {
    const { done } = await renderWithDownload("pending");
    const pdf = screen.getByRole("button", { name: `Скачать PDF-эскиз плана ${PLAN_A}` });
    await userEvent.click(pdf);
    // состояние видно на кнопке и произносится скринридером, а не молчание
    expect(pdf).toHaveTextContent(downloadBusyText("pdf"));
    expect(pdf).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(`${downloadBusyText("pdf")} для плана ${PLAN_A}`);
    done();
    // строка процесса уходит, ей на смену приходит строка результата: «готов»
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(downloadDoneText("pdf", PLAN_A)),
    );
    expect(screen.queryByText(`${downloadBusyText("pdf")} для плана`)).not.toBeInTheDocument();
    // кнопка возвращает название файла и снова доступна
    expect(pdf).toHaveTextContent(downloadTitle("pdf"));
    expect(pdf).toBeEnabled();
  });

  it("отказ называет файл, план и причину — в разметке, без нативного окна", async () => {
    const alertSpy = vi.spyOn(globalThis, "alert").mockImplementation(() => {});
    await renderWithDownload("fail");
    await userEvent.click(screen.getByRole("button", { name: `Скачать DXF-чертёж плана ${PLAN_A}` }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        `Не удалось скачать DXF-чертёж плана ${PLAN_A} — архив плана недоступен`,
      ),
    );
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("файл сохраняется с человеческим именем в обоих форматах", async () => {
    const { spy } = await renderWithDownload("ok");
    await userEvent.click(screen.getByRole("button", { name: `Скачать PDF-эскиз плана ${PLAN_A}` }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith(`/v1/plans/${PLAN_A}/pdf`, `эскиз-${PLAN_A}.pdf`));
    spy.mockClear();
    await userEvent.click(screen.getByRole("button", { name: `Скачать DXF-чертёж плана ${PLAN_A}` }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith(`/v1/plans/${PLAN_A}/dxf`, `чертёж-${PLAN_A}.dxf`));
  });
});
