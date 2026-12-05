// Панель типовых схем крепления по родам груза (v35).
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatApiError } from "../api/errors";
import { cargoCategoryLabel, meansCountText, normRefText } from "./labels";

interface Scheme {
  category: string;
  chapter: string;
  means: string[];
  norm_point: string;
  note?: string;
}

export function FasteningSchemesPanel() {
  const [schemes, setSchemes] = useState<Scheme[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .fasteningSchemes()
      .then((r) => setSchemes(r.schemes as Scheme[]))
      .catch((e) => setError(formatApiError(e)));
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  if (error) {
    return (
      <section className="panel schemes">
        <div className="head"><h2>Схемы крепления</h2></div>
        <div className="body pad">
          <p className="muted">Не загружены: {error}</p>
          {/* кнопка повторяет стиль дизайн-системы: без класса выходит браузерной */}
          <button type="button" className="btn sm" onClick={load}>Повторить</button>
        </div>
      </section>
    );
  }
  if (!schemes) {
    return (
      <section className="panel schemes">
        <div className="head"><h2>Схемы крепления</h2></div>
        <div className="body pad"><p className="muted">Загрузка…</p></div>
      </section>
    );
  }

  return (
    <section className="panel schemes">
      <div className="head">
        <h2>Схемы крепления</h2>
        <span className="muted">{schemes.length} родов груза</span>
      </div>
      <div className="body pad">
        <p className="muted">
          Какие средства крепления применяются к какому роду груза и на каком основании
          (по правилам перевозок ТУ ЦМ-943).
        </p>
        {schemes.map((s) => (
          <div key={s.category} className="catalog-group">
            <button
              type="button"
              className="catalog-group-head"
              aria-expanded={open === s.category}
              onClick={() => setOpen(open === s.category ? null : s.category)}
            >
              {/* род груза названием: код категории сервера пользователю ничего не говорит;
                  число средств согласуем со словом («1 средство», а не «1 средств») */}
              {cargoCategoryLabel(s.category)} <span className="muted">({meansCountText(s.means.length)})</span>
            </button>
            {open === s.category && (
              <>
                {/* раздел правил и основание словами: сокращения, пути модулей и адреса
                    источников из данных сервера не показываем, точное значение —
                    в подсказке */}
                <p className="muted" title={s.chapter}>
                  Раздел правил перевозок: {normRefText(s.chapter) || "—"}
                </p>
                {/* название средства приходит с сервера с нормативной ссылкой:
                    сокращения расшифровываем, точный текст остаётся в подсказке */}
                {s.means.length > 0 ? (
                  <ul>
                    {s.means.map((m, i) => (
                      <li key={i} title={m}>
                        {normRefText(m) || "—"}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Средства крепления не требуются.</p>
                )}
                <p className="muted" title={s.norm_point}>
                  Основание: {normRefText(s.norm_point) || "—"}
                </p>
                {s.note && (
                  <p className="muted" title={s.note}>
                    {normRefText(s.note) || "—"}
                  </p>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
