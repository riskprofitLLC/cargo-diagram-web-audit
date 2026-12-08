// Панель «Паспортные данные»: остаток ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА (v158/v159).
// Данные — только с API /v1/catalog/passport-gaps, фильтры по полю и модели.
// v95: разбивка остатка по главам ТУ ЦМ-943 — по клику на главу раскрывается список
// её моделей с метками остатка, цитатой нормы (документ + редакция + пункт) и
// ссылками на первоисточники, где искались метки.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { PassportGapsResponse } from "../api/types";
import { chapterGapTotalsOf, chaptersByFailureCode, failureCodeFilterCounts, gapFieldGroupsOf, passportGapsSummaryOf } from "../pages/expertisePacket";
import { TU_DOC_FILE } from "../pages/normsChecks";
import { DataTable, EmptyState, Panel } from "./ui";

/** Подписи полей остатка словами: сырой код поля сервера владельцу ничего не
 *  говорит. Словарь общий со страницей «Статус» — одна расшифровка на панель. */
export const FIELD_LABEL: Record<string, string> = {
  tie_down_devices: "увязочные устройства",
  inner: "внутренние размеры",
  door: "дверной проём",
  // приёмка зоны «цистерна»: пробел по объёму котла выходил сырым кодом поля
  tank_volume_m3: "объём котла",
  tare_ct_mm: "высота центра тяжести тары",
  "axle_load_t/wheels": "осность/осевая нагрузка",
  "boiler_diameter/length": "котёл: диаметр/длина",
  production_years: "годы выпуска",
  bogie_wheelbase_mm: "база тележек",
  прочее: "прочее",
};

/** v161: выгрузка остатка в CSV — владелец забирает список «что закрывать». */
function gapsToCsv(gaps: PassportGapsResponse["gaps"]): string {
  const head = ["model", "fields", "requirement", "searched", "task"];
  const esc = (v: string) => `"${v.replaceAll('"', '""')}"`;
  return [head.join(","), ...gaps.map((g) => [g.model, g.fields.join(";"), g.requirement, g.searched, g.task].map(esc).join(","))].join("\n");
}

function downloadText(filename: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** v95: остаток по главам ТУ ЦМ-943: строка главы — кнопка; по клику под ней список
 *  моделей главы с метками остатка, цитата нормы и ссылки на источники меток.
 *  v96: модели главы идут по числу незаполненных полей — сначала самые незакрытые.
 *  v97: модели главы сгруппированы по числу незаполненных полей (1 поле / 2 поля /
 *  3+) с количеством моделей в каждой группе.
 *  v98: под списком групп — итог главы: счётчик моделей с метками по всем группам и
 *  общий процент закрытия главы.
 *  v99: строки глав идут в порядке сводки by_chapter — по проценту закрытия, сначала
 *  самые незакрытые (compareByChapterClosure).
 *  v100: в раскрытой главе — коды отказа сервера по её норме с подписями
 *  (failure_codes): эксперт видит, какие отказы возможны по главе.
 *  v101: фильтр глав по наличию кодов отказа сервера — поиск по коду или подписи
 *  отказа оставляет только главы, где такой отказ возможен.
 *  v102: под фильтром — счётчик оставшихся после него глав (из общего числа).
 *  total — всего моделей каталога (для процента закрытых), edition — редакция ТУ. */
function ChapterGapsList(props: { gaps: PassportGapsResponse; total?: number | null; edition?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  // v101: поиск среди кодов отказа сервера; пустая строка — все главы сводки
  const [failureQuery, setFailureQuery] = useState("");
  // gaps не null — сводка по главам собирается всегда
  const summary = passportGapsSummaryOf(props.gaps, props.total, props.edition)!;
  // v101: главы отфильтрованы по наличию подходящих кодов отказа сервера
  const shown = chaptersByFailureCode(summary.by_chapter, failureQuery);
  // v102: сколько глав осталось после фильтра и сколько было до него
  const filterCounts = failureCodeFilterCounts(summary.by_chapter, failureQuery);
  return (
    <div className="chapter-gaps">
      <h3 id="chapter-gaps-title">Остаток по главам ТУ ЦМ-943</h3>
      {/* K4 приёмки: фильтр глав — своя группа полей, а не подпись над списком:
          подпись поля прямо над главами выглядела заголовком самого списка */}
      <div
        className="panel-filters chapter-gaps-filter"
        role="group"
        aria-labelledby="chapter-gaps-filter-label"
      >
        {/* v101: фильтр глав по кодам отказа сервера — ввод ищет по всей сводке,
            поэтому найденную главу можно уточнить другим запросом */}
        <label htmlFor="chapter-gaps-failure-filter">
          <span className="field-label" id="chapter-gaps-filter-label">Отказ сервера</span>
          <input
            id="chapter-gaps-failure-filter"
            value={failureQuery}
            onChange={(e) => setFailureQuery(e.target.value)}
            placeholder="код или подпись отказа"
            aria-label="Фильтр глав по отказу сервера"
          />
        </label>
        {/* v101: под фильтром видно, какой отказ оставил эти главы;
            v102: и сколько глав из сводки он оставил */}
        {failureQuery.trim() && (
          <p className="muted small">
            Показаны только главы, где возможен отказ «{failureQuery.trim()}» — осталось {filterCounts.remaining} из {filterCounts.total}.
          </p>
        )}
      </div>
      {/* список глав — отдельный блок со своей подписью: он не часть фильтра */}
      <section className="chapter-gaps-list" aria-labelledby="chapter-gaps-title">
        {Object.entries(shown).map(([chapter, cov]) => {
        // v98: итог главы — счётчик моделей со всех групп и общий процент закрытия
        const totals = chapterGapTotalsOf(cov);
        return (
          <div key={chapter} className="catalog-group">
            <button
              type="button"
              className="catalog-group-head"
              aria-expanded={open === chapter}
              title={cov.citation}
              onClick={() => setOpen(open === chapter ? null : chapter)}
            >
              {chapter}{" "}
              <span className="muted">
                ({cov.models_with_labels} с метками · остаток {cov.gaps} · закрыто {cov.closed_percent}%)
              </span>
            </button>
            {open === chapter && (
              <div>
                {/* цитата нормы прямо в раскрытой главе: документ + редакция + пункт */}
                <p className="muted small">Норма: {cov.citation}</p>
                {/* v100: отказы сервера, возможные по норме этой главы, с подписями */}
                <p className="muted small">
                  <b>Отказы сервера по главе:</b>
                </p>
                <div className="chapter-gap-codes">
                  {cov.failure_codes.map((f) => (
                    <p key={f.code} className="muted small">
                      <b>{f.code}</b> — {f.text}
                    </p>
                  ))}
                </div>
                {cov.models.length === 0 ? (
                  <p className="muted">Остатка по главе нет — глава закрыта полностью.</p>
                ) : (
                  <div className="chapter-gap-groups">
                    {/* v97: группы по числу незаполненных полей — от самых незакрытых к однопольным */}
                    {gapFieldGroupsOf(cov.models).map((g) => (
                      <div key={g.label} className="chapter-gap-group">
                        <h4 className="muted small">
                          {g.label} — моделей: {g.count}
                        </h4>
                        <ul>
                          {g.models.map((m) => (
                            <li key={m.model}>
                              <b>{m.model}</b> — {m.fields.map((f) => FIELD_LABEL[f] ?? f).join(", ")}
                              {m.sources.length > 0 && (
                                <span>
                                  {" · источники: "}
                                  {m.sources.map((s, i) => (
                                    <span key={s.name}>
                                      {i > 0 && ", "}
                                      {/* sourcesOfSearched отдаёт только известные источники со ссылкой */}
                                      <a href={s.url!} target="_blank" rel="noreferrer">{s.name}</a>
                                    </span>
                                  ))}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
                {/* v98: итог по главе под списком групп — счётчик моделей и процент закрытия */}
                <p className="muted small">
                  Итого моделей с метками: {totals.models_with_labels} · закрыто {totals.closed_percent}%
                </p>
              </div>
            )}
          </div>
        );
      })}
      </section>
    </div>
  );
}

export function PassportGapsPanel() {
  const [field, setField] = useState<string>("all");
  const [model, setModel] = useState<string>("");
  const q = useQuery({
    queryKey: ["passport-gaps", field === "all" ? undefined : field, model || undefined],
    queryFn: () => api.passportGaps(field === "all" ? undefined : field, model || undefined),
  });
  // всего моделей каталога — знаменатель процентов в разбивке по главам (v95)
  const stateQ = useQuery({ queryKey: ["catalog-state"], queryFn: () => api.catalogState() });
  // редакция ТУ ЦМ-943 — попадает в цитату нормы каждой главы (как на экране «Нормы»)
  const revisionsQ = useQuery({ queryKey: ["revisions"], queryFn: () => api.revisions() });
  const edition = revisionsQ.data?.documents?.[TU_DOC_FILE];
  const fields = useMemo(() => Object.keys(q.data?.by_field ?? {}), [q.data]);
  return (
    <Panel className="passport-gaps" title="Паспортные данные — остаток">
      {q.isError ? (
        <p className="error">Реестр остатка недоступен</p>
      ) : q.data ? (
        <>
          <p className="muted">
            Всего моделей в остатке: {q.data.total}. Закрывать выгоднее всего:{" "}
            {Object.entries(q.data.by_field)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([f, n]) => `${FIELD_LABEL[f] ?? f} — ${n}`)
              .join(", ") || "—"}
          </p>
          {/* фильтры и выгрузка остатка — одной строкой над списком */}
          <div className="panel-filters">
            <label>
              Поле{" "}
              <select value={field} onChange={(e) => setField(e.target.value)} aria-label="Фильтр по полю остатка">
                <option value="all">все</option>
                {fields.map((f) => (
                  <option key={f} value={f}>{FIELD_LABEL[f] ?? f}</option>
                ))}
              </select>
            </label>
            <label>
              Модель{" "}
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="например, 15-1620" aria-label="Фильтр по модели" />
            </label>
            <div role="group" aria-label="Экспорт остатка" className="panel-filters-actions">
              <button className="btn ghost sm" aria-label="Скачать остаток в CSV"
                onClick={() => downloadText("passport-gaps.csv", gapsToCsv(q.data.gaps), "text/csv")}>CSV</button>{" "}
              <button className="btn ghost sm" aria-label="Скачать остаток в JSON"
                onClick={() => downloadText("passport-gaps.json", JSON.stringify(q.data.gaps, null, 2), "application/json")}>JSON</button>
            </div>
          </div>
          {/* v95: по клику на главу — её модели с метками, цитата нормы и ссылки на источники */}
          <ChapterGapsList gaps={q.data} total={stateQ.data?.total} edition={edition} />

          {q.data.gaps.length === 0 ? (
            /* фильтр ничего не оставил: называем причину и следующий шаг */
            <EmptyState title="По выбранным фильтрам остаток пуст.">
              <p className="muted small">Снимите фильтр по полю или модели — реестр покажет остаток снова.</p>
            </EmptyState>
          ) : (
            /* реестр остатка — таблицей единой оболочки: подписи полей словами */
            <DataTable<PassportGapsResponse["gaps"][number]>
              rows={q.data.gaps}
              rowKey={(g) => g.model}
              columns={[
                { key: "model", header: "Модель вагона", cell: (g) => g.model },
                {
                  key: "fields",
                  header: "Незакрытые поля",
                  cell: (g) => g.fields.map((f) => FIELD_LABEL[f] ?? f).join(", "),
                },
                { key: "requirement", header: "Что требуется", cell: (g) => g.requirement },
                { key: "searched", header: "Где искали", cell: (g) => g.searched || "источник не назван" },
              ]}
            />
          )}
        </>
      ) : (
        <p className="muted">Загрузка остатка…</p>
      )}
    </Panel>
  );
}
