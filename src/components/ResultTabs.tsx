// Уровень 4 экрана результата — подробности во вкладках с клавиатурной навигацией.
// Одна видимая панель во всю ширину вместо пяти панелей в ряд; неактивные панели
// остаются в разметке (print.css раскрывает их на бумаге), но скрыты от экрана
// и скринридера атрибутом hidden.
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

interface Props {
  sequence: ReactNode;
  fastening: ReactNode;
  norms: ReactNode;
  compare: ReactNode;
  scheme: ReactNode;
}

/** Вкладки подробностей в порядке следования: дефолтная — «Порядок погрузки». */
const TABS = [
  { id: "sequence", label: "Порядок погрузки" },
  { id: "fastening", label: "Крепление" },
  { id: "norms", label: "Проверки норм" },
  { id: "compare", label: "Сравнение вагонов" },
  { id: "scheme", label: "Типовая схема" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function ResultTabs({ sequence, fastening, norms, compare, scheme }: Props) {
  const [active, setActive] = useState<TabId>("sequence");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const content: Record<TabId, ReactNode> = { sequence, fastening, norms, compare, scheme };

  // стрелки ведут фокус по вкладкам и открывают панель; Home/End — края списка
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const order = TABS.map((t) => t.id);
    const i = order.indexOf(active);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % order.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + order.length) % order.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = order.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setActive(order[next]);
    tabRefs.current[order[next]]?.focus();
  };
  return (
    <section className="result-tabs" aria-label="Подробности плана">
      {/* список вкладок — одна остановка Tab: дальше ходят стрелки */}
      <div className="result-tablist" role="tablist" aria-label="Подробности плана" tabIndex={0} onKeyDown={onKeyDown}>
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`result-tab-${t.id}`}
            className={`btn ghost sm${active === t.id ? " active" : ""}`}
            aria-selected={active === t.id}
            aria-controls={`result-panel-${t.id}`}
            // одна остановка Tab на список вкладок: дальше ходят стрелки
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {TABS.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`result-panel-${t.id}`}
          aria-labelledby={`result-tab-${t.id}`}
          className="result-tabpanel"
          hidden={active !== t.id}
        >
          {content[t.id]}
        </div>
      ))}
    </section>
  );
}
