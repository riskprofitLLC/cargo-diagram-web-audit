// Рекомендация по типовому месту номенклатуры (v36): клиент выбирает место из
// каталога — продукт сам собирает запрос и рекомендует вагон, крепление, погрузку.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { productionStatusLabel } from "./labels";
import { recommendReasonText, utilizationText } from "./compareText";
import { compareWagonsById, normRefText, wagonModelLabel } from "./labels";
import { cargoItemLabel } from "./reasons";

interface ItemOption {
  type_id: string;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  mass?: number | null;
  /** род груза группы каталога: подпись места вне справочника называет им груз */
  category?: string;
}

/** Подпись типового места в списке: название с габаритами из справочника либо род
 *  с габаритами и массой. Раньше сюда дописывалось «({длина}×{масса} кг)» —
 *  миллиметры умножались на килограммы, а масса дублировалась дважды. */
function itemOptionLabel(i: ItemOption): string {
  const base = cargoItemLabel(i);
  const massKnown = typeof i.mass === "number" && i.mass >  0;
  // масса у позиции вне справочника уже названа в подписи — второй раз не повторяем
  return massKnown && !/кг/.test(base) ? `${base}, ${i.mass} кг` : base;
}

interface WagonOption {
  wagon_id: string;
  name?: string;
  wagons_needed: number;
  payload_utilization: number;
  // главы ТУ приходят не всегда: у наливных и насыпных ответ без норм
  norm_chapters?: string[];
  service_life_years?: number | null;
  production_status?: string;
  production_since?: number | null;
  // промышленный/узкоколейный ПС — не магистральная сеть 1520 мм (v35)
  industrial?: boolean;
}

interface RecommendItemResult {
  type_id: string;
  category: string;
  note?: string;
  wagons?: WagonOption[];
  error?: string;
  known_categories?: string[];
  recommended_wagon_id?: string | null;
}

export function RecommendItemPanel() {
  const [items, setItems] = useState<ItemOption[] | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [typeId, setTypeId] = useState("");
  const [quantity, setQuantity] = useState(10);
  const [result, setResult] = useState<RecommendItemResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);

  // причина рекомендации по типовому месту — из чисел сравнения допустимых моделей
  const itemReason = result ? recommendReasonText(result.wagons ?? [], result.recommended_wagon_id) : null;

  const load = useCallback(() => {
    setCatalogLoading(true);
    setCatalogError(null);
    api
      .cargoCatalog()
      .then((r) => {
        if (!mountedRef.current) return;
        const cats = r.categories as Array<{ id?: string; items: ItemOption[] }>;
        // род груза несёт группа: у позиций ответа его нет — подпись места вне
        // справочника оставалась без рода и получалась одними габаритами
        const all = cats
          .flatMap((c) => c.items.map((i) => ({ ...i, category: c.id })))
          .filter((i) => i.length && i.mass);
        setItems(all);
        if (all.length && !typeId) setTypeId(all[0].type_id);
        setCatalogLoading(false);
      })
      .catch((e) => {
        if (!mountedRef.current) return;
        setCatalogError(formatApiError(e));
        setCatalogLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // флаг поднят здесь же: в StrictMode эффект выполняется дважды, и без
    // этого панель навсегда оставалась в «Загрузка номенклатуры…»
    mountedRef.current = true;
    // загрузка номенклатуры при монтировании — как в остальных панелях каталога
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  const run = () => {
    // кнопка выключена без выбранного места — повторная проверка не нужна
    setBusy(true);
    setError(null);
    setResult(null);
    api
      .recommendItem(typeId, quantity)
      .then((r) => setResult(r as unknown as RecommendItemResult))
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setBusy(false));
  };

  return (
    <section className="panel recommend-item">
      <div className="head">
        <h2>Рекомендация по типовому месту</h2>
      </div>
      <div className="body pad">
        {catalogLoading ? (
          <p className="muted">Загрузка номенклатуры…</p>
        ) : catalogError ? (
          <p className="error">Не удалось загрузить номенклатуру: {catalogError}</p>
        ) : items === null || items.length === 0 ? (
          <p className="muted">Номенклатура пуста — нет типовых мест с габаритами и массой.</p>
        ) : (
          <>
            <p className="muted">Выберите место из номенклатуры — ручной ввод габаритов не нужен.</p>
            <label className="field">
              <span className="field-label">Типовое место</span>
              <select value={typeId} onChange={(e) => setTypeId(e.target.value)} disabled={busy}>
                {items.map((i) => (
                  // название из справочника вместо кода; код остаётся в подсказке варианта
                  <option key={i.type_id} value={i.type_id} title={`код типа в системе: ${i.type_id}`}>
                    {itemOptionLabel(i)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Количество</span>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                disabled={busy}
              />
            </label>
            <button type="button" className="btn sm" onClick={run} disabled={busy || !typeId}>
              {busy ? "Считаю…" : "Порекомендовать"}
            </button>
            {error && <p className="error">Не рассчитано: {error}</p>}
            {result && (
              <>
                {typeof result.error === "string" && <p className="error">{result.error}</p>}
                {result.recommended_wagon_id && (
                  <>
                    <p>
                      Рекомендованный вагон:{" "}
                      <b title={result.recommended_wagon_id}>
                        {wagonModelLabel(
                          result.recommended_wagon_id,
                          result.wagons?.find((x) => x.wagon_id === result.recommended_wagon_id)?.name,
                        )}
                      </b>
                    </p>
                    {/* почему рекомендована эта модель: только факты сравнения */}
                    {itemReason && <p className="muted">{itemReason}</p>}
                    {result.wagons && result.wagons.length > 0 && (
                      <p className="muted">
                        Допустимых моделей: {result.wagons.length}
                        {result.wagons.some((w) => w.production_status === "discontinued") && (
                          <span className="warn"> — есть снятые с производства</span>
                        )}
                      </p>
                    )}
                    {result.wagons && result.wagons.length > 0 && (
                      <ul>
                        {[...result.wagons].sort((a, b) => compareWagonsById(a.wagon_id, b.wagon_id)).slice(0, 5).map((w) => (
                          <li key={w.wagon_id}>
                            {wagonModelLabel(w.wagon_id, w.name)} — вагонов: {w.wagons_needed}, занято{" "}
                            {utilizationText(w.wagons_needed, w.payload_utilization)} грузоподъёмности
                            {/* глава ТУ по каждому вагону — налив/насыпь её не даёт */}
                            {/* разделы правил словами: раньше здесь сливались «глава ТУ гл. 11» */}
                            {w.norm_chapters && w.norm_chapters.filter(normRefText).length > 0 && (
                              <>, разделы правил: {w.norm_chapters.map(normRefText).filter(Boolean).join("; ")}</>
                            )}{" "}
                            {productionStatusLabel(w.production_status, w.production_since)}
                            {/* промышленный ПС: сеть 1520 мм им не обслуживается */}
                            {w.industrial && (
                              <span className="warn" title="промышленный или узкоколейный вагон — не для магистральной сети 1520 мм">
                                {" "}— промышленный ПС
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {result.wagons && result.wagons.length > 5 && (
                      <p className="muted">… и ещё {result.wagons.length - 5} моделей</p>
                    )}
                  </>
                )}
                {typeof result.note === "string" && <p className="muted">{result.note}</p>}
                {!result.recommended_wagon_id && !result.error && (
                  <p className="muted">Подходящих вагонов не найдено.</p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
