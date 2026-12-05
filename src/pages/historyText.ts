// Текст истории для человека: дата аудита и подписи скачиваемых файлов.
// Сырые ISO-даты и молчащие кнопки пользователю не показываем.
const MONTHS_RU = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

/** Дата аудита словами: «10 ноября 2026, 12:05 UTC». Мусор вместо даты — честная заглушка. */
export function formatAuditDate(value: string): string {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return "дата неизвестна";
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, "0");
  // UTC-часы берём всегда: локальный часовой пояс сдвигал бы время сервера
  return `${d.getUTCDate()} ${MONTHS_RU[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** Формат артефакта плана, который скачивается из истории. */
export type ArtifactFormat = "pdf" | "dxf";

/** Начало имени файла: в папке загрузок видно, что внутри, без открытия. */
const ARTIFACT_FILE_PREFIX: Record<ArtifactFormat, string> = {
  pdf: "эскиз",
  dxf: "чертёж",
};

/** Имя файла артефакта человеческим языком + номер плана для поиска на сервере. */
export function artifactFileName(planId: string, format: ArtifactFormat): string {
  return `${ARTIFACT_FILE_PREFIX[format]}-${planId}.${format}`;
}
