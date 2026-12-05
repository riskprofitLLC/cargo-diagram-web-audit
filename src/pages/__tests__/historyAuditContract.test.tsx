// Контракт страницы истории под реалистичный ответ сервера: номера планов —
// короткие коды (uuid.uuid4().hex[:12]), статусы — все значения контракта.
// То же требование смок проверяет в живом браузере; здесь оно держится быстрым
// юнитом: номер плана пояснён в каждой строке, статус назван словами, действия
// подписаны, причина отказа в кэше читаема, а код — только в подсказке.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const AUDIT_ROWS = [
  { plan_id : "52876462f612" , wagon_id : "11-217" , created : "2026-11-17T09:00:00Z" , result_status : "SUCCESS" },
  { plan_id : "a1b2c3d4e5f6" , wagon_id : "13-401" , created : "2026-11-17T09:05:00Z" , result_status : "FAILED" },
  { plan_id : "0f1e2d3c4b5a" , wagon_id : "12-132" , created : "2026-11-17T09:10:00Z" , result_status : "NEEDS_DATA" },
];

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
      if (queryKey[0] === "audit") {
        return { data : AUDIT_ROWS , isPending : false , isError : false , error : null };
      }
      return { data : undefined , isPending : false , isError : false , error : null };
    },
  };
});

vi.mock("../../api/offline", () => ({
  loadOfflinePlans: () => [
    // полный план в кэше: у отказа есть коды причин — они не должны утекать в текст
    {
      plan_id : "316206d69103" ,
      wagon_id : "11-217" ,
      result_status : "FAILED" ,
      failure_reason : [{ code : "ПРЕДПРОВЕРКА" , objects : [] }],
    },
    {
      plan_id : "b7941145be47" ,
      wagon_id : "11-217" ,
      result_status : "SUCCESS" ,
      failure_reason : [],
    },
  ],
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

function renderHistory() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <History onOpenPlan={() => {}} />
    </QueryClientProvider>,
  );
}

describe("History — контракт строк под серверные номера планов", () => {
  it("каждая строка аудита: номер плана пояснён, статус словами, действия подписаны", () => {
    renderHistory();
    // только таблица аудита: у строк офлайн-кэша другое число действий
    const auditTable = document.querySelector(".history table.data");
    const auditRows = [...(auditTable?.querySelectorAll("tbody tr") ?? [])];
    expect(auditRows.length).toBe(AUDIT_ROWS.length);
for (const row of auditRows) {
const mono = row.querySelector("td.mono");
expect(mono?.getAttribute("title")).toMatch(/Номер плана \S+ — по нему сервер находит расчёт/);
// подпись для чтения вслух — без неё скринридер прочитает голый код
expect([...row.querySelectorAll(".sr-only")].some((s) => /номер плана/.test(s.textContent ?? ""))).toBe(true);
const buttons = [...row.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? "");
expect(buttons.length).toBeGreaterThanOrEqual(2);
expect(buttons.every((label) => label.trim() !== "")).toBe(true);
}
});

it("статусы аудита названы словами всех значений контракта", () => {
renderHistory();
const joined = document.body.textContent ?? "";
expect(joined).toContain("размещено полностью");
expect(joined).toContain("отказ");
expect(joined).toContain("нужны данные");
});

it("отказанный план в кэше назван причиной словами, код — только в подсказке", () => {
renderHistory();
const failedRow = screen.getAllByRole("row").find((tr) =>
/отказ/.test(tr.textContent ?? "") && tr.querySelector("span.muted.small"),
);
expect(failedRow).toBeDefined();
const reason = failedRow?.querySelector("span.muted.small");
// человеческий текст причины на виду
expect(reason?.textContent).toMatch(/Комплект не проходит предварительную проверку/);
// сырой код не в тексте — только в подсказке
expect(reason?.textContent).not.toContain("ПРЕДПРОВЕРКА");
expect(reason?.getAttribute("title")).toContain("ПРЕДПРОВЕРКА");
});
});
