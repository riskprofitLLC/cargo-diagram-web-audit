// Приёмочная проверка блока результата для думпкара (зона «думпкар»): сквозной
// сценарий выбор модели → комплект → расчёт → разбор плана → выгрузка файлов.
// Дефекты закреплены тестами ДО починки: каждый тест называет живой случай
// думпкара и правило, которое панель нарушала.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { StatusBar } from "../StatusBar";
import { ExportPage } from "../../pages/ExportPage";
import { failureAction, failureChip } from "../reasons";
import { checkLabel } from "../status";
import { checkView } from "../../pages/normsChecks";
import { drawingBlockedReason } from "../downloadsText";
import type { Plan } from "../../api/types";
import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";

// страница «Экспорт» запрашивает модель плана через useQuery — заглушка состояния
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: null, isPending: false, isError: false }),
  QueryClient: class {},
  QueryClientProvider: ({ children }: { children: unknown }) => <>{children as ReactNode}</>,
}));

vi.mock("../../api/client", () => ({
  api: {
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
    wagon: vi.fn().mockResolvedValue(null),
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
}));

/** Живой план думпкара 31-634 с рудой одним местом на весь кузов: сервер отдаёт
 *  FAILED чипом (масса единицы и суммарная масса выше допуска главы 5), места
 *  при этом размещены — план есть, но нормы его не выпускают. */
const DUMPCAR_FAILED: Plan = {
  plan_id: "d1",
  wagon_id: "31-634",
  placed: [
    {
      type_id: "dump-ore",
      index: 1,
      x: 0,
      y: 0,
      z: 0,
      orientation: "xyz",
      length: 13400,
      width: 3150,
      height: 1300,
      mass: 60000,
    },
  ],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: {
    norms_status: "VIOLATION",
    compliance_status: "NON_TYPICAL",
    checks: [
      { name: "МАССА_МЕСТА_ПРЕВЫШЕНА", status: "VIOLATION" },
      { name: "МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА", status: "VIOLATION" },
      // две проверки, которые думпкар получает всегда: коэффициент ветровой
      // нагрузки вне таблицы 18 и неразмеченная высота борта
      {
        name: "КОЭФФИЦИЕНТ_ВЕТРА_НЕ_ИЗ_ПЕРВОИСТОЧНИКА",
        status: "ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА",
        reason: "род открытого ПС 'dumpcar' вне области применимости табл.18 гл.10 (gondola, platform)",
      },
      {
        name: "БОРТ_НЕ_РАЗМЕЧЕН",
        status: "ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА",
        reason: "высота борта не размечена",
      },
    ],
  },
  result_status: "FAILED",
  solver_status: "OPTIMAL",
  plan_source: "L1",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [
    { code: "МАССА_МЕСТА_ПРЕВЫШЕНА", objects: ["dump-ore"] },
    { code: "МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА", objects: [] },
  ],
  versions: {},
};

describe("думпкар — выгрузка эскиза и чертежа", () => {
  it("отказанный план думпкара не предлагает файлы: сервер отвечает на них 409", () => {
    // контракт сервера (_exportable): PDF/DXF только для SUCCESS и
    // PARTIALLY_PLACED. Панель включала кнопки для объёмного FAILED, и каждый
    // клик заканчивался отказом вместо файла
    render(<StatusBar plan={DUMPCAR_FAILED} wagonType="open" openKind="dumpcar" />);
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" })).toBeDisabled();
    // причина названа словами на экране, а не только в подсказке
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
    // ведомость крепления остаётся доступной — отказ тоже нужно оформить
    expect(screen.getByRole("button", { name: /ведомость крепления в JSON/ })).toBeEnabled();
  });

  it("правило выгрузки одно на статус-бар и страницу «Экспорт»", () => {
    // страница выгрузки считает правило тем же именем — экраны не спорят
    // исключения для объёмного груза в правиле нет — отказ есть отказ
    expect(drawingBlockedReason({ status: "FAILED" })).not.toBeNull();
    render(
      <QueryClientProvider client={undefined as never}>
        <ExportPage plan={DUMPCAR_FAILED} onOpenCalc={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
    // на странице выгрузки кнопки названы форматом файла
    expect(screen.getByRole("button", { name: "DXF-чертёж" })).toBeDisabled();
  });

  it("причина блокировки для отказа называет отказ, а не отсутствие плана", () => {
    // места в плане есть — «план не построен» было бы ложью
    render(<StatusBar plan={DUMPCAR_FAILED} />);
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
    expect(screen.queryByText(/план не построен/)).not.toBeInTheDocument();
  });
});

describe("думпкар — причины отказа словами по устройству вагона", () => {
  it("масса груза в думпкаре не называется массой на платформе", () => {
    // норма главы 5 общая для открытого ПС; у думпкара платформы нет вовсе
    const chip = failureChip("МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА");
    expect(chip.text).not.toMatch(/платформ/i);
    expect(chip.text).toMatch(/открытом вагоне/i);
    const action = failureAction("МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА");
    expect(action).not.toMatch(/платформ/i);
  });
});

describe("думпкар — названия нормативных проверок", () => {
  it("проверки думпкара названы, а не общим словом «проверка правил перевозки»", () => {
    // эти две проверки получает каждый план думпкара; без подписи эксперт не знает,
    // какой пункт нормы не проверен
    expect(checkLabel("КОЭФФИЦИЕНТ_ВЕТРА_НЕ_ИЗ_ПЕРВОИСТОЧНИКА")).not.toBe(
      "проверка правил перевозки",
    );
    expect(checkLabel("БОРТ_НЕ_РАЗМЕЧЕН")).not.toBe("проверка правил перевозки");
  });

  it("строки норм плана думпкара называют свою проверку в статус-баре", () => {
    render(<StatusBar plan={DUMPCAR_FAILED} wagonType="open" openKind="dumpcar" />);
    const details = document.querySelector("details.norms-checks");
    expect(details?.textContent).toMatch(/ветров/i);
  });
});

describe("думпкар — сверка норм числами без шума плавающей точки", () => {
  it("порог допуска округлён до десятых, как в статус-баре", () => {
    const view = checkView(
      {
        formula: "b_c = интерполяция табл.11 по массе и высоте ЦТ (п.6.3.4)",
        result_mm: 175.77499999999998,
        norm_point: "ЦМ-943 табл.11, п.6.3.2",
      },
      0,
    );
    expect(view.limit).toBe("175.8 мм");
  });
});
