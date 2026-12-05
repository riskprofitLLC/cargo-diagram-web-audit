// Подписи скачивания человеческим языком: один словарь на статус-бар расчёта и
// на историю. Сырые «PDF…» и молчащие кнопки пользователю не показываем —
// состояние файла называется словами в обоих местах панели.
import { describe, it, expect } from "vitest";
import { downloadBusyText, downloadDoneText, downloadFailureText, downloadTitle, drawingBlockedHint, drawingBlockedReason } from "../downloadsText";

const PLAN = "a1b2c3d4e5f6";

describe("подписи выгрузки — словарь для человека", () => {
  it("каждый формат назван файлом, а не голым расширением", () => {
    expect(downloadTitle("pdf")).toBe("PDF-эскиз");
    expect(downloadTitle("dxf")).toBe("DXF-чертёж");
    expect(downloadTitle("json")).toBe("ведомость в JSON");
    expect(downloadTitle("csv")).toBe("ведомость в CSV");
  });

  it("процесс называет файл целиком: «Готовим PDF-эскиз…»", () => {
    expect(downloadBusyText("pdf")).toBe("Готовим PDF-эскиз…");
    expect(downloadBusyText("dxf")).toBe("Готовим DXF-чертёж…");
    expect(downloadBusyText("json")).toBe("Готовим ведомость в JSON…");
    expect(downloadBusyText("csv")).toBe("Готовим ведомость в CSV…");
  });

  it("успех подтверждается словами: какой файл и чей план", () => {
    expect(downloadDoneText("pdf", PLAN)).toBe(`PDF-эскиз плана ${PLAN} готов`);
    expect(downloadDoneText("dxf", PLAN)).toBe(`DXF-чертёж плана ${PLAN} готов`);
  });

  it("отказ называет файл, план и причину", () => {
    expect(downloadFailureText("pdf", PLAN, "Файл недоступен")).toBe(
      `Не удалось скачать PDF-эскиз плана ${PLAN} — Файл недоступен`,
    );
  });

  it("пустая причина не оставляет предложение без объяснения", () => {
    const expected = `Не удалось скачать DXF-чертёж плана ${PLAN} — причина неизвестна`;
    // причина не пришла вовсе
    expect(downloadFailureText("dxf", PLAN)).toBe(expected);
    // причина пришла пробелами — для пользователя это то же самое, что молчание
    expect(downloadFailureText("dxf", PLAN, "   ")).toBe(expected);
  });
});

describe("drawingBlockedHint — причина недоступности эскиза и чертежа", () => {
  it("NEEDS_DATA назван отсутствием данных, отказ — отказом, остальное — отсутствием плана", () => {
    // сервер отвечает 409 на PDF/DXF для плана без данных: причина одна на
    // статус-бар и страницу выгрузки, чтобы экраны не спорили
    expect(drawingBlockedHint("NEEDS_DATA")).toMatch(/не хватает данных/);
    expect(drawingBlockedHint("NO_PLAN")).toMatch(/план не построен/);
    // у отказа места в плане есть — «план не построен» было бы ложью (думпкар
    // с нарушенными нормами массы: план построен, нормы его не выпускают)
    expect(drawingBlockedHint("FAILED")).toMatch(/расчёт завершился отказом/);
    expect(drawingBlockedHint("FAILED")).not.toMatch(/план не построен/);
  });
});

describe("drawingBlockedReason — правило выгрузки одним местом", () => {
  it("файлы только для SUCCESS и PARTIALLY_PLACED (контракт _exportable)", () => {
    expect(drawingBlockedReason({ status: "SUCCESS" })).toBeNull();
    expect(drawingBlockedReason({ status: "PARTIALLY_PLACED" })).toBeNull();
    // частичный план без мест сервер тоже экспортирует — правило не строже контракта
    expect(drawingBlockedReason({ status: "PARTIALLY_PLACED" })).toBeNull();
    for (const status of ["FAILED", "NO_PLAN", "NEEDS_DATA"]) {
      expect(drawingBlockedReason({ status }), status).toMatch(
        /не хватает данных|план не построен|расчёт завершился отказом/,
      );
    }
  });

  it("объёмный груз со статусом FAILED файл не отдаёт — как и любой отказ", () => {
    // думпкар/цистерна/хоппер с нарушенными нормами: сервер отвечает на PDF/DXF
    // тем же 409 (_exportable знает только SUCCESS и PARTIALLY_PLACED) —
    // исключение панели врало, и каждый клик заканчивался отказом вместо файла
    expect(drawingBlockedReason({ status: "FAILED" })).toMatch(/расчёт завершился отказом/);
  });
});
