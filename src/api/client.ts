// Тонкий клиент API /v1 (ADR-021). В dev — тот же origin (прокси vite), иначе VITE_API.
import { WAGONS } from "./wagons";
import type {
  CalcRequest,
  JobInfo,
  MultiWagonResult,
  Plan,
  SchemeInfo,
  WagonInfo,
  Catalog,
  CompareRow,
  RecommendResponse,
  ManifestResponse,
  NormsForWagonResponse,
  PassportGapsResponse,
  RevisionsResponse,
  CatalogState,
} from "./types";

function apiKey(): string | undefined {
  return (import.meta.env.VITE_API_KEY as string | undefined) || undefined;
}
const BASE = (import.meta.env.VITE_API as string | undefined) ?? "";

function headers(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  const key = apiKey();
  if (key) h["X-API-Key"] = key;
  return h;
}

/** Элемент списка ошибок: msg + путь поля (loc), иначе JSON записи. */
function detailText(d: unknown): string {
  const loc = Array.isArray((d as { loc?: unknown[] })?.loc) ? (d as { loc: unknown[] }).loc.join(".") : "";
  const msg = (d as { msg?: string })?.msg ?? JSON.stringify(d);
  return loc ? `${msg} (${loc})` : msg;
}

/** Текст ошибки API: конверт {error:{message,details}}, иначе detail —
 *  строка или массив ошибок валидации pydantic.
 *  null — причину извлечь не удалось (тело не наше): решает вызывающий. */
function errorDetail(body: unknown): string | null {
  // сервер отдаёт отказы конвертом {error:{code,message,details}} — без этого
  // клиент показывал голый код ответа («422») вместо причины
  const err = (body as { error?: { message?: unknown; details?: unknown } } | null)?.error;
  if (err && typeof err === "object") {
    const details = Array.isArray(err.details) ? err.details.map(detailText).join("; ") : "";
    const message = typeof err.message === "string" ? err.message : "";
    return details ? `${message}: ${details}` : message || null;
  }
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (Array.isArray(detail)) {
    return detail.map(detailText).join("; ");
  }
  return typeof detail === "string" ? detail : null;
}

/** Причина отказа по телу ответа: обрыв связи за шлюзом отдаёт не-JSON и 5xx,
 *  и панель писала «Ошибка сервера (500)» вместо «сервер недоступен».
 *  Шлюзовый сбой отдаём как статус 0 («ответа API нет») — иначе индикатор
 *  здоровья и фолбэк справочника считают его ошибкой самого API. */
function failureOf(bodyText: string, status: number): { status: number; message: string } {
  try {
    const body = JSON.parse(bodyText);
    return { status, message: errorDetail(body) ?? `${status}` };
  } catch {
    // API всегда отвечает JSON — не-JSON тело при отказе значит шлюз/обрыв связи
    return status >= 500 ? { status: 0, message: NETWORK_ERROR } : { status, message: `${status}` };
  }
}

/** Сеть недоступна: браузерное «Failed to fetch» пользователю не показываем. */
const NETWORK_ERROR = "Сервер недоступен — проверьте связь и повторите запрос";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(BASE + path, { ...init, headers: { ...headers(), ...((init?.headers as object) ?? {}) } });
  } catch (e) {
    // браузер сообщает об обрыве связи как TypeError — его и переводим в понятный текст
    if (e instanceof TypeError) throw new ApiError(0, NETWORK_ERROR);
    throw e;
  }
  if (!r.ok) {
    const f = failureOf(await r.text(), r.status);
    throw new ApiError(f.status, f.message);
  }
  return r.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    detail: string,
  ) {
    super(detail);
  }
}

/** Скачивание файла с заголовками (X-API-Key): <a href> заголовок не пришлёт → 401 (аудит, пункт 7). */
export async function downloadFile(path: string, filename: string): Promise<void> {
  // api.*Url уже отдают абсолютный адрес с BASE — не приклеиваем его второй раз
  const target = /^https?:\/\//.test(path) || (BASE !== "" && path.startsWith(BASE)) ? path : BASE + path;
  let r: Response;
  try {
    r = await fetch(target, { headers: headers() });
  } catch (e) {
    if (e instanceof TypeError) throw new ApiError(0, NETWORK_ERROR);
    throw e;
  }
  if (!r.ok) {
    const f = failureOf(await r.text(), r.status);
    throw new ApiError(f.status, f.message);
  }
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// справочник моделей остаётся доступен из client.ts: его импортируют форма, каталог и тесты
export { WAGONS, WAGON_LIST } from "./wagons";

/** Характеристики модели из локального справочника: офлайн-фолбэк клиента. */
function fallbackWagon(id: string): WagonInfo {
  const w = WAGONS[id];
  if (!w) throw new ApiError(404, `неизвестный вагон ${id}`);
  return w;
}

/** Серверный model (/v1/catalog/models/{id}) → WagonInfo панели: поле inner
 *  вместо сид-поля inner_mm, высота стенок полувагона — из wall_height_mm. */
function normalizeServerModel(id: string, m: Record<string, unknown>): WagonInfo {
  const inner = (m.inner ?? m.inner_mm) as WagonInfo["inner"] | undefined;
  const door = m.door as WagonInfo["door"] | undefined;
  return {
    wagon_id: id,
    // имени у модели вне сида может не быть — тогда номер модели вместо имени
    name: (m.name as string | undefined) ?? WAGONS[id]?.name ?? `Вагон модели ${id}`,
    type: m.type as string | undefined,
    open_kind: m.open_kind as WagonInfo["open_kind"],
    inner: inner ?? { length: 0, width: 0 },
    door: door ?? undefined,
    wall_height_mm: m.wall_height_mm as number | undefined,
    board_height_mm: m.board_height_mm as number | undefined,
    floor_height_urg: m.floor_height_urg as number | undefined,
    payload_t: (m.payload_t as number) ?? 0,
    tare_t: m.tare_t as number | undefined,
    tare_ct_mm: m.tare_ct_mm as number | undefined,
    bogie_wheelbase_mm: (m.bogie_wheelbase_mm as number | null | undefined) ?? undefined,
    // v73: длина по раме — её читают нормы выхода груза за концевую балку
    frame_length_mm: (m.frame_length_mm as number | null | undefined) ?? undefined,
    service_life_years: m.service_life_years as number | undefined,
    production_status: m.production_status as WagonInfo["production_status"],
    // годы выпуска: без них предупреждение «год постройки вне диапазона выпуска»
    // не срабатывало никогда — правило висело мёртвым кодом (validateWarnings)
    production_since: m.production_since as number | undefined,
    production_until: m.production_until as number | undefined,
    // объём котла цистерны и бункеров хоппера: без них форма расчёта называла
    // опубликованный объём «не опубликован производителем» и просила задать
    // массу вручную — хотя сервер его только что отдал
    hopper_volume_m3: m.hopper_volume_m3 as number | undefined,
    // объём кузова из паспорта (v40): думпкар публикует его этим полем — без
    // переноса форма называла объём каждого думпкара «не опубликован»
    // производителем и просила задать массу вручную (приёмка зоны «думпкар»)
    body_volume_m3: m.body_volume_m3 as number | undefined,
    tank_volume_m3: m.tank_volume_m3 as number | undefined,
    axle_load_t: m.axle_load_t as number | undefined,
    axles: m.axles as number | undefined,
  };
}

export const api = {
  health: () => req<{ status: string }>("/health"),
  wagons: () => req<string[]>("/v1/wagons"),
  /** характеристики модели: /v1/catalog/models/{id} — единственный источник на сервере */
  // 404 и обрыв связи гасим локальным справочником (офлайн, ADR-021);
  // 401/403/5xx пробрасываем — иначе индикатор «API недоступен» не работает
  wagon: (id: string) =>
    req<{ model: Record<string, unknown> }>(`/v1/catalog/models/${encodeURIComponent(id)}`)
      // живой сервер отдаёт model с полями inner/door/wall_height_mm, а не
      // сид-формат inner_mm — приводим к WagonInfo один раз здесь
      .then((r) => normalizeServerModel(id, r.model))
      .catch((e) => {
        if (e instanceof ApiError && e.status !== 404 && e.status !== 0) throw e;
        return fallbackWagon(id);
      }),
  schemes: () => req<SchemeInfo[]>("/v1/schemes"),
  catalog: () => req<Catalog>("/v1/catalog"),
  compare: (body: CalcRequest, wagonIds?: string[]) => {
    const q = wagonIds && wagonIds.length ? `?wagon_ids=${encodeURIComponent(wagonIds.join(","))}` : "";
    return req<{
      cargo_summary: { positions: number; total_mass_t: number };
      compared: number;
      rows: CompareRow[];
      best: string | null;
    }>(`/v1/compare${q}`, { method: "POST", body: JSON.stringify(body) });
  },
  recommendItem: (typeId: string, quantity = 1) =>
    req<Record<string, unknown>>(`/v1/recommend/item/${encodeURIComponent(typeId)}` + `?quantity=${quantity}`),
  modelCard: (wagonId: string) => req<Record<string, unknown>>(`/v1/catalog/models/${encodeURIComponent(wagonId)}`),
  fasteningSchemes: () => req<{ schemes: unknown[] }>("/v1/catalog/fastening-schemes"),
  cargoCatalog: () => req<{ categories: unknown[] }>("/v1/catalog/cargo"),
  wagonsFor: (category: string) =>
    req<{ category: string; count: number; wagons: unknown[] }>(
      `/v1/catalog/wagons-for?category=${encodeURIComponent(category)}`,
    ),
  normsForWagon: (wagonId: string, kind: string) =>
    req<NormsForWagonResponse>(`/v1/catalog/norms-for/${encodeURIComponent(wagonId)}?kind=${encodeURIComponent(kind)}`),
  recommend: (body: CalcRequest) =>
    req<RecommendResponse>("/v1/recommend", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  calc: (body: CalcRequest, idempotencyKey?: string) =>
    req<Plan | JobInfo>("/v1/calc", {
      method: "POST",
      body: JSON.stringify(body),
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    }),
  /** мультивагонный расчёт «минимум вагонов» (ЦМ-943 гл. 10, v5) */
  calcMulti: (body: CalcRequest) =>
    req<MultiWagonResult>("/v1/calc/multi", { method: "POST", body: JSON.stringify(body) }),
  job: (jobId: string) => req<JobInfo>(`/v1/calc/${jobId}`),
  /** отмена задания на сервере: без неё расчёт продолжается после «Отменить» и
   *  план отменённого запуска появляется в аудит-трейле (истории) */
  cancelJob: (jobId: string) =>
    req<{ job_id: string; job_state: string }>(`/v1/calc/${jobId}`, { method: "DELETE" }),
  /** plan_id тоже принимается GET /v1/calc/{id} (сервер отдаёт план владельцу) */
  planById: (planId: string) => req<Plan>(`/v1/calc/${planId}`),
  audit: () => req<{ plan_id: string; wagon_id: string; created: string; result_status: string }[]>("/v1/audit/plans"),
  revisions: () => req<RevisionsResponse>("/v1/norms/revisions"),
  /** v159: реестр остатка паспортных данных с фильтрами field/model */
  passportGaps: (field?: string, model?: string) => {
    const q = new URLSearchParams();
    if (field) q.set("field", field);
    if (model) q.set("model", model);
    return req<PassportGapsResponse>(`/v1/catalog/passport-gaps${q.size ? `?${q}` : ""}`);
  },
  /** v174: сводка состояния каталога */
  catalogState: () => req<CatalogState>("/v1/catalog/state"),
  manifest: (planId: string, format?: "json" | "csv") =>
    req<ManifestResponse>(`/v1/plans/${planId}/manifest${format ? `?format=${format}` : ""}`),
  planPdfUrl: (planId: string) => `${BASE}/v1/plans/${planId}/pdf`,
  planDxfUrl: (planId: string) => `${BASE}/v1/plans/${planId}/dxf`,
  manifestUrl: (planId: string) => `${BASE}/v1/plans/${planId}/manifest`,
};

