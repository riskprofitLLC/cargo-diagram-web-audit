// Экран результата после редизайна (этап 3b): вердикт уровня 1, ключевые числа
// и файлы уровня 2, вкладки подробностей уровня 4. Селекторы — на роли и подписи.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { VerdictCard } from "../VerdictCard";
import { PlanFiles, PlanMetrics } from "../MetricCard";
import { ResultTabs } from "../ResultTabs";
import type { Plan } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: {
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
}));

import { downloadFile } from "../../api/client";

const BASE_PLAN: Plan = {  plan_id: "p1",
  wagon_id: "11-217",
  placed: [
    { type_id: "box-a", index: 1, x: 0, y: 0, z: 0, orientation: "xyz", mass: 350 },
    { type_id: "box-b", index: 2, x: 2000, y: 0, z: 0, orientation: "yxz", mass: 200 },
    { type_id: "box-c", index: 3, x: 0, y: 1000, z: 600, orientation: "xyz", mass: 100 },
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

beforeEach(() => {
  vi.mocked(downloadFile).mockReset();
  vi.mocked(downloadFile).mockResolvedValue(undefined);
});

describe("VerdictCard — уровень 1 экрана результата", () => {
  it("SUCCESS: статус словами, причина и одно следующее действие", () => {
    render(<VerdictCard plan={BASE_PLAN} onNextAction={() => {}} />);
    const verdict = screen.getByRole("region", { name: "Вердикт по плану" });
    expect(verdict).toHaveTextContent("План годится — груз размещён и укреплен");
    expect(verdict).toHaveTextContent("Размещено все 3 места");
    // сырой код статуса на виду не показываем
    expect(verdict.textContent).not.toContain("SUCCESS");
    expect(screen.getByRole("button", { name: "Сверить план с нормативом" })).toBeInTheDocument();
  });

  it("второстепенные чипы проверок стоют под вердиктом", () => {
    render(<VerdictCard plan={BASE_PLAN} onNextAction={() => {}} />);
    const chips = document.querySelector(".verdict-chips");
    expect(chips?.textContent).toContain("источник плана:");
    expect(chips?.textContent).toContain("проверка размещения:");
    expect(chips?.textContent).toContain("проверка крепления:");
    expect(chips?.textContent).toContain("правила перевозки:");
    expect(chips?.textContent).toContain("размещено мест:");
    // код источника в текст чипа не утекает
    expect(chips?.textContent).not.toContain("L1");
  });

  it("FAILED: причина из словаря и «что сделать» рядом", () => {
    const failed: Plan = {
      ...BASE_PLAN,
      result_status: "FAILED",
      gate1_status: "FAILED",
      failure_reason: [{ code: "ПЕРЕГРУЗ_МАССА", objects: [] }],
    };
    render(<VerdictCard plan={failed} onNextAction={() => {}} />);
    const verdict = screen.getByRole("region", { name: "Вердикт по плану" });
    expect(verdict).toHaveTextContent("План не годится");
    expect(verdict).toHaveTextContent("Превышена грузоподъёмность вагона");
    expect(verdict).toHaveTextContent("Что сделать:");
    // сырой код причины остаётся в подсказке, а не в тексте
    expect(verdict.textContent).not.toContain("ПЕРЕГРУЗ_МАССА");
    expect(screen.getByRole("button", { name: "Разобрать отказ в проверке норм" })).toBeInTheDocument();
  });

  it("NEEDS_DATA: причина нехватки данных словом, без сырого кода вида схемы", () => {
    const needsData: Plan = {
      ...BASE_PLAN,
      result_status: "NEEDS_DATA",
      norms: { ...BASE_PLAN.norms, compliance_status: "WEIRD" as Plan["norms"]["compliance_status"] },
    };
    render(<VerdictCard plan={needsData} onNextAction={() => {}} />);
    const verdict = screen.getByRole("region", { name: "Вердикт по плану" });
    expect(verdict).toHaveTextContent("План неполный — нужны дополнительные данные");
    expect(verdict).toHaveTextContent("неизвестный вид схемы");
    // сырой код вида схемы на экран не уходит
    expect(verdict.textContent).not.toContain("WEIRD");
  });
});

describe("PlanMetrics — ключевые числа уровня 2", () => {
  it("считает места, массу, заполнение грузоподъёмности и ярусы", () => {
    render(<PlanMetrics plan={BASE_PLAN} payloadT={68} />);
    const metrics = screen.getByRole("region", { name: "Ключевые числа плана" });
    // 3 места, масса 650 кг → 0.7 т, заполнение 650/68000 → 1.0 %, ярусов 2
    expect(metrics).toHaveTextContent("3");
    expect(metrics).toHaveTextContent("0.7 т");
    expect(metrics).toHaveTextContent("1.0 %");
    expect(metrics).toHaveTextContent("ярусов в плане");
    const cards = document.querySelectorAll(".metric");
    expect(cards.length).toBe(4);
  });

  it("без опубликованной грузоподъёмности заполнение не выдумывается", () => {
    render(<PlanMetrics plan={BASE_PLAN} />);
    expect(screen.getByRole("region", { name: "Ключевые числа плана" })).toHaveTextContent("—");
  });
});

describe("PlanFiles — файлы плана и правило выгрузки", () => {
  it("SUCCESS: эскиз, чертёж и ведомость доступны", () => {
    render(<PlanFiles planId="p1" status="SUCCESS" />);
    for (const name of [
      "Скачать PDF-эскиз плана",
      "Скачать DXF-чертёж плана",
      "Скачать ведомость крепления в JSON",
      "Скачать ведомость крепления в CSV",
    ]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
  });

  it("FAILED: эскиз и чертёж заблокированы с причиной, ведомость доступна", () => {
    render(<PlanFiles planId="p1" status="FAILED" />);
    // правило выгрузки сервера (_exportable): файлы только для SUCCESS и PARTIALLY_PLACED
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Скачать ведомость крепления в JSON" })).toBeEnabled();
    // причина блокировки видна строкой, а не только при наведении
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
  });

  it("частичный план выгружается: правило не строже контракта сервера", () => {
    render(<PlanFiles planId="p1" status="PARTIALLY_PLACED" />);
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeEnabled();
  });

  it("ведомость скачивается адресом плана через fetch с ключом", async () => {
    render(<PlanFiles planId="p1" status="SUCCESS" />);
    fireEvent.click(screen.getByRole("button", { name: "Скачать ведомость крепления в JSON" }));
    await screen.findByText(/ведомость в JSON плана p1 готов/i);
    expect(downloadFile).toHaveBeenCalledWith("/v1/plans/p1/manifest?format=json", "p1.json");
  });
});

describe("ResultTabs — уровень 4 подробностей", () => {
  const tabs = (
    <ResultTabs
      sequence={<p>строки последовательности</p>}
      fastening={<p>ведомость крепления</p>}
      norms={<p>список проверок норм</p>}
      compare={<p>сравнение вагонов</p>}
      scheme={<p>типовая схема</p>}
    />
  );

  it("по умолчанию открыт порядок погрузки, остальные панели скрыты", () => {
    render(tabs);
    const [first] = screen.getAllByRole("tab");
    expect(first).toHaveTextContent("Порядок погрузки");
    expect(first).toHaveAttribute("aria-selected", "true");
    // видимая панель одна: подробности читаются во всю ширину, а не пять в ряд
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("строки последовательности");
  });

  it("стрелки и End переключают вкладки с клавиатуры", () => {
    render(tabs);
    const list = screen.getByRole("tablist");
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(screen.getByRole("tabpanel")).toHaveTextContent("ведомость крепления");
    fireEvent.keyDown(list, { key: "End" });
    expect(screen.getByRole("tabpanel")).toHaveTextContent("типовая схема");
    fireEvent.keyDown(list, { key: "Home" });
    expect(screen.getByRole("tabpanel")).toHaveTextContent("строки последовательности");
  });

  it("клик по вкладке открывает её панель", () => {
    render(tabs);
    fireEvent.click(screen.getByRole("tab", { name: "Проверки норм" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("список проверок норм");
  });
});
