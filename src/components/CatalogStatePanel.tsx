// v174: сводка состояния каталога из /v1/catalog/state — одна панель с цифрами.
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { OPEN_KIND_SUMMARY_LABEL, PRODUCTION_STATUS_LABEL, wagonKindLabel } from "./labels";
import { EmptyState, Panel } from "./ui";

export function CatalogStatePanel() {
  const q = useQuery({ queryKey: ["catalog-state"], queryFn: () => api.catalogState() });
  if (q.isError) {
    return (
      <Panel title="Состояние каталога">
        <EmptyState title="Состояние каталога недоступно">
          Сводка собирается из данных сервера. Если цифры должны быть — возможно, ответ не пришёл из-за сбоя связи.
        </EmptyState>
      </Panel>
    );
  }
  if (!q.data) {
    return (
      <Panel title="Состояние каталога">
        <p className="muted">Загрузка состояния каталога…</p>
      </Panel>
    );
  }
  const s = q.data;
  return (
    <Panel title="Состояние каталога">
      <p>
        Моделей: <b>{s.total}</b>{" "}
        {/* род парка и статусы выпуска — словами общего словаря панели: сырые коды
            сервера («covered», «in_production») пользователю ничего не говорят */}
        ({Object.entries(s.by_type).map(([t, n]) => `${wagonKindLabel(t) || t}: ${n}`).join(", ")});
        второй источник: {s.second_source_covered}/{s.second_source_total};
        годы выпуска известны: {s.years_known};
        статусы:{" "}
        {Object.entries(s.production_status)
          .map(([k, n]) => `${PRODUCTION_STATUS_LABEL[k] ?? k}: ${n}`)
          .join(", ")};
        {/* открытый парк по родам — иначе 206 моделей остаются одним «open» */}
        {s.by_open_kind && Object.keys(s.by_open_kind).length > 0 && (
          <> из них открытого ПС:{" "}
            {Object.entries(s.by_open_kind)
              .map(([k, n]) => `${OPEN_KIND_SUMMARY_LABEL[k] ?? k}: ${n}`)
              .join(", ")};</>
        )}
        остаток реестра: {s.gaps_total}.
      </p>
    </Panel>
  );
}
