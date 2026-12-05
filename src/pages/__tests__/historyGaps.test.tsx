// History: офлайн-кэш с FAILED, открытие плана, ошибка скачивания, реальный запрос аудита.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { History } from "../History";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("History — офлайн-кэш и скачивание", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("../../api/offline", () => ({
      loadOfflinePlans: () => [
        { plan_id: "p-off", wagon_id: "12-132", result_status: "FAILED", plan_source: "L1" },
      ],
    }));
  });
  afterEach(() => { vi.restoreAllMocks(); vi.doUnmock("../../api/offline"); });

  it("офлайн-план со статусом FAILED: красный чип и читаемая причина", async () => {
    const { History: H } = await import("../History");
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
    const chip = screen.getByTitle("FAILED");
    expect(chip).toHaveClass("bad");
    expect(chip).toHaveTextContent("отказ");
  });
  it("офлайн-FAILED с кодом причины показывает человекочитаемый текст", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: () => ({ data: undefined, isPending: false, isError: false, error: null }),
    }));
    vi.doMock("../../api/offline", () => ({
      loadOfflinePlans: () => [{
        plan_id:
"p-fail",
        wagon_id:
"11-217",
        result_status:
"FAILED",
        failure_reason:
[{ code:
"МЕСТО_ЗАБЛОКИРОВАНО", objects:
["box"] }],
      }],
    }));
const { History: H }=
await import("../History");
render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
expect(screen.getByTitle(
"FAILED")).toBeInTheDocument();
// причина отказа читаемая, а не сырой код
expect(document.body.textContent).toContain(
"Место не проходит через дверной проём");
expect(document.body.textContent).not.toContain(
"МЕСТО_ЗАБЛОКИРОВАНО");
});

  it("кнопка «Открыть» отдаёт офлайн-план наружу", async () => {
    const { History: H } = await import("../History");
    const opened: unknown[] = [];
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={(p) => opened.push(p)} /></QueryClientProvider>);
    await userEvent.click(screen.getByRole("button", { name: /Открыть/i }));
    expect(opened).toHaveLength(1);
    expect((opened[0] as { plan_id: string }).plan_id).toBe("p-off");
  });

  it("недоступный API и офлайн-FAILED: видны и обрыв связи, и причина отказа", async () => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data: undefined, isPending: false, isError: true,
            error: new Error("network"), refetch: vi.fn() };
        }
        return { data: undefined, isPending: false, isError: false, error: null };
      },
    }));
    vi.doMock("../../api/offline", () => ({
      loadOfflinePlans: () => [{
        plan_id:
"p-off-fail",
        wagon_id:
"11-217",
        result_status:
"FAILED",
        failure_reason:
[{ code:
"ПЕРЕГРУЗ_МАССА", objects:
["box"] }],
      }],
    }));
const { History: H }=
await import("../History");
render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
expect(screen.getByText(/Нет связи с сервером/)).toBeInTheDocument();
// причина отказа читаемая, сырой код не показываем
expect(document.body.textContent).toContain(
"Превышена грузоподъёмность вагона");
expect(document.body.textContent).not.toContain(
"ПЕРЕГРУЗ_МАССА");
});

  it("ошибка скачивания PDF показана в разметке с ролью alert, без нативного окна", async () => {
    // снимаем мок react-query из соседних тестов — здесь нужен настоящий запрос
    vi.doUnmock("@tanstack/react-query");
    vi.resetModules();
    const alertSpy = vi.spyOn(globalThis, "alert").mockImplementation(() => {});
    // серверная история есть — иначе не будет кнопок PDF/DXF
    vi.stubGlobal("fetch", vi.fn(async () => json(200, [
      { plan_id: "srv-1", wagon_id: "11-217", created: "2026-11-15T10:00:00Z", result_status: "SUCCESS" },
    ])));
    vi.doMock("../../api/client", async () => {
      const actual = await vi.importActual<typeof import("../../api/client")>("../../api/client");
      return {
        ...actual,
        downloadFile: vi.fn().mockRejectedValue(new Error("план не найден")),
      };
    });
    const { History: H } = await import("../History");
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByText("srv-1")).toBeInTheDocument());
    await userEvent.click(screen.getAllByRole("button", { name: /PDF/i })[0]);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("план не найден"));
    // нативное окно больше не используется: причина должна быть в разметке
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

describe("History — реальный запрос аудита (queryFn)", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("данные аудита приходят с сервера и попадают в таблицу", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, [
      { plan_id: "srv-1", wagon_id: "11-217", created: "2026-11-15T10:00:00Z", result_status: "SUCCESS" },
      { plan_id: "srv-2", wagon_id: "13-401", created: "2026-11-15T11:00:00Z", result_status: "NO_PLAN" },
    ])));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><History onOpenPlan={() => {}} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByText("srv-1")).toBeInTheDocument());
    // NO_PLAN — «плохой» чип с читаемой подписью
    expect(screen.getByTitle("NO_PLAN")).toHaveClass("bad");
    expect(screen.getByTitle("NO_PLAN")).toHaveTextContent("план не построен");
  });

  it("ошибка сети → сообщение «Нет связи с сервером» и кнопка повтора", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(500, { detail: "сбой" })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><History onOpenPlan={() => {}} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByText(/Нет связи с сервером/)).toBeInTheDocument());
  });
});

describe("History — кнопка повтора", () => {
  it("«Повторить» при ошибке вызывает refetch", async () => {
    const refetch = vi.fn();
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data:
undefined, isPending:
false, isError:
true, error:
new Error("сеть"), refetch };
        }
        return { data:
undefined, isPending:
false, isError:
false, error:
null };
      },
    }));
    const { History: H } = await import("../History");
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
    await userEvent.click(screen.getByRole("button", { name:
/повторить загрузку истории/i }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe("History — отказ скачивания с кодом ответа", () => {
  it("код 500 → понятная причина в разметке, без сырого статуса и нативного окна", async () => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    const alertSpy = vi.spyOn(globalThis, "alert").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => json(200, [
      { plan_id:
"srv-8", wagon_id:
"11-217", created:
"2026-11-15T10:00:00Z", result_status:
"SUCCESS" },
    ])));
    // мок клиента не отдаёт ApiError — строим ошибку того же вида (статус у Error)
    vi.doMock("../../api/client", async () => {
      const actual = await vi.importActual<typeof import("../../api/client")>("../../api/client");
      return { ...actual, downloadFile: vi.fn().mockRejectedValue(Object.assign(new Error("internal"), { status: 500 })) };
    });
    const { History: H } = await import("../History");
render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
await waitFor(() =>
expect(screen.getByText(
"srv-8")).toBeInTheDocument());
await userEvent.click(
screen.getAllByRole(
"button",
{ name:/PDF/i
})[0]);
await waitFor(() =>
expect(screen.getByRole(
"alert")).toHaveTextContent(
"Ошибка сервера (500). Попробуйте позже."));
expect(document.body.textContent).not.toContain(
"internal");
expect(alertSpy).not.toHaveBeenCalled();
vi.doUnmock(
"../../api/client");
  });
});

describe("History — отказ скачивания не-Error", () => {
  it("отказ строкой → alert с текстом", async () => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    const alertSpy = vi.spyOn(globalThis, "alert").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => json(200, [
      { plan_id:
"srv-9", wagon_id:
"11-217", created:
"2026-11-15T10:00:00Z", result_status:
"SUCCESS" },
    ])));
    vi.doMock("../../api/client", async () => {
      const actual = await vi.importActual<typeof import("../../api/client")>("../../api/client");
      return { ...actual, downloadFile: vi.fn().mockRejectedValue("нет файла") };
    });
    const { History: H } = await import("../History");
render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
await waitFor(() =>
expect(screen.getByText(
"srv-9")).toBeInTheDocument());
await userEvent.click(
screen.getAllByRole(
"button",
{ name:/DXF/i
})[0]);
await waitFor(() =>
expect(screen.getByRole(
"alert")).toHaveTextContent(
"нет файла"));
expect(alertSpy).not.toHaveBeenCalled();
vi.doUnmock(
"../../api/client");
});
});

describe("History — офлайн и обрыв связи", () => {
  it("при недоступном API показывается кэш, а не технический мусор", async () => {
    vi.resetModules();
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => {
        if (queryKey[0] === "audit") {
          // именно то, что теперь бросает клиент при обрыве связи
          return { data:
undefined, isPending:
false, isError:
true,
            error:
new ApiError(0,
"Сервер недоступен — проверьте связь и повторите запрос"),
            refetch:
vi.fn() };
        }
        return { data:
undefined, isPending:
false, isError:
false, error:
null };
      },
    }));
    vi.doMock("../../api/offline", () => ({
      loadOfflinePlans:



() => [{ plan_id:
"off-1", wagon_id:
"11-217", result_status:
"SUCCESS" }],
    }));
const { ApiError } =
await import("../../api/client");
const { History: H }=
await import("../History");
render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
// сообщение понятное и без технических слов
const err=
screen.getByText(/Нет связи с сервером/);
expect(err).toBeInTheDocument();
expect(document.body.textContent).not.toMatch(/fetch|TypeError|undefined|null/i);
// кэшированный план доступен
expect(screen.getByText("off-1")).toBeInTheDocument();
});

it("пустой офлайн-кэш и недоступный API — понятное сообщение", async () => {
  vi.resetModules();
  vi.doMock("@tanstack/react-query", () => ({
    useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
      if (queryKey[0] === "audit") {
        return { data: undefined, isPending: false, isError: true,
          error: new Error("network"), refetch: vi.fn() };
      }
      return { data: undefined, isPending: false, isError: false, error: null };
    },
  }));
  vi.doMock("../../api/offline", () => ({ loadOfflinePlans: () => [] }));
  const { History: H } = await import("../History");
  render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
  expect(screen.getByText(/Нет связи с сервером/)).toBeInTheDocument();
  expect(screen.getByText(/Кэш пуст/)).toBeInTheDocument();
});
});

describe("History — битые данные вместо массивов", () => {
  const mockQuery = (auditData: unknown) => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
        data: queryKey[0] === "audit" ? auditData : undefined,
        isPending: false, isError: false, error: null,
      }),
    }));
  };

  it("аудит отдал не массив — страница показывает «История пуста», а не падает", async () => {
    mockQuery({ plan_id: "p-1" });
    vi.doMock("../../api/offline", () => ({ loadOfflinePlans: () => [] }));
    const { History: H } = await import("../History");
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
    expect(screen.getByText(/История пуста/)).toBeInTheDocument();
  });

  it("кэш отдал не массив — показываем «Кэш пуст», а не падаем", async () => {
    mockQuery([]);
    vi.doMock("../../api/offline", () => ({ loadOfflinePlans: () => ({ plan_id: "p-1" }) }));
    const { History: H } = await import("../History");
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
    expect(screen.getByText(/Кэш пуст/)).toBeInTheDocument();
  });
});

describe("History — неизвестный код статуса", () => {
  it("незнакомый код статуса выводится как есть, а не молчанием", async () => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: ({ queryKey }: { queryKey:
unknown[] }) => {
        if (queryKey[0] === "audit") {
          return { data:
[{ plan_id:
"p-x", wagon_id:
"11-217",
            created:
"2026-11-16T10:00:00Z", result_status:
"WEIRD_STATUS" }],
            isPending:
false, isError:
false, error:
null };
        }
        return { data:
undefined, isPending:
false, isError:
false, error:
null };
      },
    }));
vi.doMock(
"../../api/offline",
() =>
({ loadOfflinePlans:



() => [] }));
const { History: H }=
await import("../History");
render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
expect(screen.getByTitle(
"WEIRD_STATUS")).toBeInTheDocument();
// сырой код не в тексте чипа — только человеческая фраза
    expect(screen.queryByText("WEIRD_STATUS")).not.toBeInTheDocument();
});

  it("незнакомый код статуса в офлайн-кэше выводится как есть", async () => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    vi.doMock("@tanstack/react-query", () => ({
      useQuery: () => ({ data: undefined, isPending: false, isError: false, error: null }),
    }));
    vi.doMock("../../api/offline", () => ({
      loadOfflinePlans: () => [
        { plan_id: "p-off-weird", wagon_id: "11-217", result_status: "WEIRD" },
      ],
    }));
    const { History: H } = await import("../History");
    render(<QueryClientProvider client={new QueryClient()}><H onOpenPlan={() => {}} /></QueryClientProvider>);
    // код статуса — в подсказке, в тексте чипа человеческая фраза
    expect(screen.getByTitle("WEIRD")).toHaveTextContent("статус вне известного перечня");
  });
});

describe("History — скачивание артефакта: занятость и сброс причины", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock("../../api/client");
    vi.doUnmock("@tanstack/react-query");
  });

  /** Серверная история из одной строки + управляемый отказ/resolve скачивания. */
  async function renderWithControlledDownload(onDownload: (fn: () => void) => void) {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    let finish: (() => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify([
            { plan_id: "srv-dl", wagon_id: "11-217", created: "2026-11-16T10:00:00Z", result_status: "SUCCESS" },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    vi.doMock("../../api/client", async () => {
      const actual = await vi.importActual<typeof import("../../api/client")>("../../api/client");
      return {
        ...actual,
        downloadFile: vi.fn(
          () =>
            new Promise<void>((resolve) => {
              finish = resolve;
              onDownload(() => finish?.());
            }),
        ),
      };
    });
    const { History: H } = await import("../History");
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <H onOpenPlan={() => {}} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText("srv-dl")).toBeInTheDocument());
  }

  it("пока идёт скачивание, кнопки PDF и DXF строки заблокированы", async () => {
    await renderWithControlledDownload(() => {});
    await userEvent.click(screen.getAllByRole("button", { name: /PDF/i })[0]);
    const pdf = screen.getAllByRole("button", { name: /PDF/i })[0];
    const dxf = screen.getAllByRole("button", { name: /DXF/i })[0];
    expect(pdf).toBeDisabled();
    expect(dxf).toBeDisabled();
  });

  it("повторный клик во время скачивания не запускает вторую загрузку", async () => {
    const started: string[] = [];
    await renderWithControlledDownload((done) => {
      started.push("загрузка");
      void done;
    });
    await userEvent.click(screen.getAllByRole("button", { name: /PDF/i })[0]);
    // вторая кнопка строки заблокирована: повторный клик не начинает вторую загрузку
    fireEvent.click(screen.getAllByRole("button", { name: /DXF/i })[0]);
    expect(started).toHaveLength(1);
  });

  it("успешное скачивание снимает причину прошлого отказа", async () => {
    vi.resetModules();
    vi.doUnmock("@tanstack/react-query");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify([
            { plan_id: "srv-dl2", wagon_id: "11-217", created: "2026-11-16T10:00:00Z", result_status: "SUCCESS" },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    const downloadFile = vi
      .fn()
      .mockRejectedValueOnce(new Error("архив плана недоступен"))
      .mockResolvedValue(undefined);
    vi.doMock("../../api/client", async () => {
      const actual = await vi.importActual<typeof import("../../api/client")>("../../api/client");
      return { ...actual, downloadFile };
    });
    const { History: H } = await import("../History");
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <H onOpenPlan={() => {}} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText("srv-dl2")).toBeInTheDocument());
    await userEvent.click(screen.getAllByRole("button", { name: /PDF/i })[0]);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("архив плана недоступен"));
    // повтор после сбоя: причина снимается, нативного окна нет
    await userEvent.click(screen.getAllByRole("button", { name: /PDF/i })[0]);
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(vi.mocked(downloadFile)).toHaveBeenCalledTimes(2);
  });
});
