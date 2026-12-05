// Подсказка по типовой схеме крепления (v36): какая схема применима к вагону.
import { memo, useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { Hint } from "./Hint";
import { normRefText } from "./labels";

interface Scheme {
  category: string;
  chapter: string;
  means: string[];
  norm_point: string;
}

/** Род груза по роду вагона — для подсказки без указанного комплекта.
 *  Тип берём из каталога сервера: номера моделей роду не соответствуют —
 *  цистерны есть с префиксом 13-, хопперы с 11- и 12-, думпкары «ВС-100». */
function kindByWagon(wagonId: string, wagonType?: string, openKind?: string): string {
  if (wagonType === "tank") return "liquid";
  if (wagonType === "hopper") return "bulk";
  if (wagonType === "open" && openKind === "dumpcar") return "dumpcar";
  // крытый вагон и открытый ПС с местами — тарно-штучный род норм
  if (wagonType === "covered" || wagonType === "open") return "tarno-shtuchny";
  // фолбэк по номеру модели — когда каталог ещё не загружен
  if (wagonId.startsWith("15-")) return "liquid";
  if (/^(19|20|22|25|55)-/.test(wagonId)) return "bulk";
  if (/^(31|32|33)-/.test(wagonId)) return "dumpcar";
  return "tarno-shtuchny";
}

/** Основание схемы словами; адреса источников из данных сервера (provenance)
 *  остаются в подсказке, а не в тексте панели. */
function normBasis(normPoint: string): { text: string; source: string | null } {
  const m = normPoint.match(/\s*\(([^()]*\.(?:com|ua|ru|net|org)[^()]*)\)/i);
  if (!m) return { text:
normPoint,
source:
null };
  // висячий разделитель после скобки убираем, текст основания сохраняем
  const text =
normPoint.replace(m[0],
"").replace(/:\s*$/,
"").trim();
  return { text,
source:
m[1].trim() };
}

interface Props {
  wagonId: string;
  /** тип вагона из каталога сервера: по номеру модели род груза не угадать */
  wagonType?: string;
  openKind?: string;
}

export const SchemeHint = memo(function SchemeHint({ wagonId, wagonType, openKind }: Props) {
  const [scheme, setScheme] = useState<Scheme | null>(null);

  const load = useCallback(() => {
    api
      .fasteningSchemes()
      .then((r) => {
        const all = r.schemes as Scheme[];
        const cat = kindByWagon(wagonId, wagonType, openKind);
        setScheme(all.find((s) => s.category === cat) ?? null);
      })
      .catch(() => setScheme(null));
  }, [wagonId, wagonType, openKind]);

  useEffect(load, [load]);

  if (!scheme) return null;
  const basis = normBasis(scheme.norm_point);
  return (
    <section className="panel scheme-hint">
      <div className="head">
        <h2>
          Типовая схема крепления{" "}
          {/* документ не называем: у наливных и насыпных грузов он не ЦМ-943 — точное
              основание названо строкой ниже, и подсказка не должна ему противоречить */}
          <Hint text="Стандартный способ закрепить груз такого рода в этом вагоне по правилам перевозки. Ведомость для вашего комплекта смотрите выше." />
        </h2>
      </div>
      <div className="body pad">
        {/* подписи раздела и основания теми же словами, что в каталоге схем (единообразие) */}
        <p className="muted">
          {/* раздел правил словами: сокращения сервера расшифровываем, точное
              значение остаётся в подсказке рядом */}
          Раздел правил перевозок: <span title={scheme.chapter}>{normRefText(scheme.chapter) || "—"}</span>{" "}
          <Hint text="Раздел документа правил перевозки, к которому относится эта типовая схема; точное значение — в подсказке строки." />
        </p>
        {/* название средства приходит с сервера с нормативной ссылкой:
            сокращения расшифровываем, точный текст остаётся в подсказке */}
        {scheme.means.length > 0 ? (
          <ul>
            {scheme.means.map((m, i) => (
              <li key={i} title={m}>
                {normRefText(m) || "—"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Средства крепления не требуются.</p>
        )}
        <p className="muted">
          Основание: <span title={basis.source ? `${basis.text} (${basis.source})` : basis.text}>{normRefText(basis.text) || "—"}</span>{" "}
          <Hint
            text={
              basis.source
                ? `Источник данных: ${basis.source}. Пункт свода правил, на котором построена эта типовая схема.`
                : "Пункт свода правил, на котором построена эта типовая схема."
            }
          />
        </p>
      </div>
    </section>
  );
});