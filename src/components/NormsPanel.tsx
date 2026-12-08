// Панель правил перевозок: применимые главы ТУ ЦМ-943 по модели,
// статус проверки по ним, модули норм.
// Данные — из /v1/catalog/norms-for/{wagon_id}?kind=... (или из плана при его наличии).
import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
// статусы словами через общий чип: терминология из волны v82 плюс подписи выпуска
import { COMPLIANCE_LABEL, NORMS_STATUS_LABEL, checkLabel, statusChip } from "./status";
import { APPLICABILITY_KEY, meansNameText, normRefText, WAGON_KIND_LABEL, productionStatusLabel } from "./labels";
import { EmptyState, Panel } from "./ui";
import type { Plan, NormsForWagonResponse } from "../api/types";

interface Props {
  plan?: Plan | null;
  wagonId: string;
  kind: string;
}

const APPLICABILITY_VALUE: Record<string, Record<string, string>> = {
  wagon_type: WAGON_KIND_LABEL,
};

/** «wagon_type=covered» → «вид вагона: крытый», «one_layer=true» → «один ярус: да». */
export function applicabilityText(key: string, value: unknown): string {
  const label = APPLICABILITY_KEY[key] ?? key;
  if (typeof value === "boolean") return `${label}: ${value ? "да" : "нет"}`;
  const raw = String(value);
  return `${label}: ${APPLICABILITY_VALUE[key]?.[raw] ?? raw}`;
}


export function NormsPanel({ plan, wagonId, kind }: Props) {
  // если есть план — сразу формируем данные из него (без эффектов)
  const normsFromPlan = useMemo(() => plan ? {
    wagon_id: plan.wagon_id,
    kind,
    applicable_chapters: plan.norms.checks?.map((c: Record<string, unknown>) => String(c.name ?? c.chapter ?? c.id ?? "")).filter(Boolean) ?? [],
    fastening_scheme: null,
    service_life_years: undefined,
    production_status: undefined,
    withdrawal_estimate: undefined,
    norms_modules: [],
  } as NormsForWagonResponse : null, [plan, kind]);

  const [norms, setNorms] = useState<NormsForWagonResponse | null>(normsFromPlan);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!normsFromPlan);

  // запрашиваем с сервера только если плана нет
  useEffect(() => {
    if (normsFromPlan) return;
    // loading уже true из initial state, error уже null
    api
      .normsForWagon(wagonId, kind)
      .then(setNorms)
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setLoading(false));
  }, [wagonId, kind, normsFromPlan]);

  if (loading) {
    return (
      <Panel title="Проверка по правилам перевозки" className="norms">
        <p className="muted">Загрузка…</p>
      </Panel>
    );
  }
  if (error) {
    return (
      <Panel title="Проверка по правилам перевозки" className="norms">
        <p className="error" role="alert">Не загружен: {error}</p>
      </Panel>
    );
  }
  if (!norms) {
    return (
      <Panel title="Проверка по правилам перевозки" className="norms">
        <EmptyState title="Данные недоступны" />
      </Panel>
    );
  }

  const chapters = norms.applicable_chapters?.length
    ? norms.applicable_chapters.filter(Boolean)
    : [];

  return (
    <Panel
      className="norms"
      title="Проверка по правилам перевозки"
      actions={
        plan && (
          <span className="muted" title={`${plan.norms.norms_status} · ${plan.norms.compliance_status}`}>
            {/* коды статусов — в подсказке, на виду слова */}
            {statusChip(NORMS_STATUS_LABEL as Record<string, string>, plan.norms.norms_status).text}
            {" · "}
            схема: {statusChip(COMPLIANCE_LABEL as Record<string, string>, plan.norms.compliance_status).text}
          </span>
        )
      }
    >
        {chapters.length > 0 ? (
          <>
            <h3>Применимые главы правил перевозки (ТУ ЦМ-943)</h3>
            <ul>
              {/* имя проверки словами; сырой код остаётся в подсказке строки */}
              {chapters.map((c, i) => <li key={i} title={c}>{checkLabel(c)}</li>)}
            </ul>
          </>
        ) : (
          <EmptyState title="Для этого типа груза и вагона применимые главы не определены" />
        )}
        {norms.fastening_scheme && (
          <>
            <h3>Схема крепления</h3>
            {/* название схемы и её источник словами: сырые строки сервера с
                сокращениями ссылок остаются в подсказках строк */}
            <p className="muted" title={`${norms.fastening_scheme.name} (${norms.fastening_scheme.source})`}>
              {meansNameText(norms.fastening_scheme.name)} ({normRefText(norms.fastening_scheme.source) || "—"})
            </p>
            {/* применимость — парами «ключ: значение», а не сырым JSON */}
            {norms.fastening_scheme.applicability && Object.keys(norms.fastening_scheme.applicability).length > 0 && (
              <p className="muted">
                Применимость: {Object.entries(norms.fastening_scheme.applicability).map(([k, v]) => applicabilityText(k, v)).join("; ")}
              </p>
            )}
          </>
        )}
        {norms.service_life_years && (
          <p className="muted">Срок службы вагона: {norms.service_life_years} лет</p>
        )}
        {/* статус выпуска — из общего словаря панели, а не своей копии условия */}
        {norms.production_status && (
          <p className="muted">Статус выпуска: {productionStatusLabel(norms.production_status)}</p>
        )}
        {norms.withdrawal_estimate && (
          <p className="muted">Оценка вывода: {norms.withdrawal_estimate.note ?? "—"}</p>
        )}
    </Panel>
  );
}