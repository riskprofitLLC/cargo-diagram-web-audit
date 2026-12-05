// Подписи скачивания человеческим языком: один словарь на статус-бар расчёта
// и на историю. Сырые «PDF…», молчащие кнопки и технические причины обрыва
// пользователю не показываем — состояние файла называется словами.
export type DownloadFormat = "pdf" | "dxf" | "json" | "csv";

/** Название файла словами — для кнопок, состояний и отказов. */
const TITLE: Record<DownloadFormat, string> = {
  pdf: "PDF-эскиз",
  dxf: "DXF-чертёж",
  json: "ведомость в JSON",
  csv: "ведомость в CSV",
};

export function downloadTitle(format: DownloadFormat): string {
  return TITLE[format];
}

/** Идёт скачивание: «Готовим PDF-эскиз…». */
export function downloadBusyText(format: DownloadFormat): string {
  return `Готовим ${TITLE[format]}…`;
}

/** Скачивание завершено: «PDF-эскиз плана p1 готов». */
export function downloadDoneText(format: DownloadFormat, planId: string): string {
  return `${TITLE[format]} плана ${planId} готов`;
}

/** Почему эскиз и чертёж недоступны: сервер отвечает на PDF/DXF отказом 409 —
 *  причина названа одна на все экрана. Для отказа (FAILED) причина не «план не
 *  построен»: места в плане есть, его не выпускают нормы — и файл появится
 *  только после устранения нарушений. */
export function drawingBlockedHint(status: string): string {
  if (status === "NEEDS_DATA") {
    return "серверу не хватает данных для расчёта — файлы появятся после дополнения заявки";
  }
  if (status === "FAILED") {
    return "расчёт завершился отказом — файлы появятся после устранения нарушений правил";
  }
  return "план не построен — эскиз и чертёж недоступны";
}

/** Выгрузка эскиза и чертежа: правило сервера (_exportable в app/main.py) одним
 *  местом — статус-бар и страница «Экспорт» не могут разойтись. Файлы отдаются
 *  только для SUCCESS и PARTIALLY_PLACED; null — выгрузка доступна.
 *  Исключения для объёмного груза здесь нет: думпкар, цистерна и хоппер с
 *  нарушенными нормами получают тот же отказ 409 на PDF/DXF, что и любой другой
 *  отказанный план (проверено сквозным сценарием зоны «думпкар»). */
export function drawingBlockedReason(input: { status: string }): string | null {
  const { status } = input;
  if (status === "SUCCESS" || status === "PARTIALLY_PLACED") return null;
  return drawingBlockedHint(status);
}

/** Отказ скачивания словами: какой файл, чей план и почему не получилось. */
export function downloadFailureText(format: DownloadFormat, planId: string, reason?: string): string {
  // причина из чужого кода может прийти пустой строкой — иначе предложение
  // обрывалось бы на двоеточии и не говорило пользователю ничего
  const why = typeof reason === "string" && reason.trim() !== "" ? reason.trim() : "причина неизвестна";
  return `Не удалось скачать ${TITLE[format]} плана ${planId} — ${why}`;
}