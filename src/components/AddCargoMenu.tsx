// Единая точка добавления груза: одна кнопка «+ Груз» с меню
// (пустая позиция / из справочника / типовой комплект).
// Справочник — с поиском и чипами категорий; комплект — список готовых наборов.
import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_PRESETS, CARGO_CATEGORIES, type CargoPreset } from "../api/cargo";
import { SET_TEMPLATES, type CargoSetTemplate } from "../api/cargoSets";

interface Props {
  /** меню открыто снаружи (пустое состояние панели тоже открывает его) */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddEmpty: () => void;
  onAddPreset: (preset: CargoPreset) => void;
  onAddTemplate: (template: CargoSetTemplate) => void;
}

type View = "menu" | "catalog" | "templates";

// иконки пунктов меню: 18 px, наследуют цвет текста (currentColor)
const ICON_PROPS = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const IconEmpty = () => (
  <svg {...ICON_PROPS}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M12 9v6M9 12h6" /></svg>
);
const IconCatalog = () => (
  <svg {...ICON_PROPS}><path d="M4 6h16M4 12h16M4 18h10" /></svg>
);
const IconTemplate = () => (
  <svg {...ICON_PROPS}><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></svg>
);

export function AddCargoMenu({ open, onOpenChange, onAddEmpty, onAddPreset, onAddTemplate }: Props) {
  const [view, setView] = useState<View>("menu");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const rootRef = useRef<HTMLDivElement>(null);

  // закрытие по клику вне меню и по Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  // при закрытии возвращаемся в корень меню и чистим поиск:
  // сброс состояния при смене пропа — во время рендера, а не в эффекте
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setView("menu");
      setQuery("");
      setCategory("all");
    }
  }
  // фокус в поиск при открытии справочника (autoFocus нельзя — a11y)
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open && view === "catalog") searchRef.current?.focus();
  }, [open, view]);

  // категории, реально встречающиеся в справочнике, — чипы фильтра
  const categoryChips = useMemo(() => {
    const present = new Set(ALL_PRESETS.map((p) => p.category));
    return CARGO_CATEGORIES.filter((c) => present.has(c.id));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_PRESETS.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return [p.title, p.desc, p.type_id].some((s) => s.toLowerCase().includes(q));
    });
  }, [query, category]);

  const close = () => onOpenChange(false);

  return (
    <div className="add-cargo" ref={rootRef}>
      <button
        type="button"
        className="btn add-cargo-btn"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Добавить груз"
        title="добавить в комплект ещё один тип груза: пустая позиция, из справочника или типовой комплект"
        onClick={() => onOpenChange(!open)}
      >
        <span aria-hidden="true" className="add-cargo-plus">+</span> Груз
      </button>
      {open && (
        <div className="add-cargo-menu" role="menu">
          {view === "menu" && (
            <>
              <button type="button" className="add-cargo-item" role="menuitem"
                onClick={() => { onAddEmpty(); close(); }}>
                <span className="add-cargo-item-icon"><IconEmpty /></span>
                <span className="add-cargo-item-text">
                  <span className="add-cargo-item-title">Пустая позиция</span>
                  <span className="add-cargo-item-desc">пустая карточка — заполните размеры и массу сами</span>
                </span>
              </button>
              <button type="button" className="add-cargo-item" role="menuitem" onClick={() => setView("catalog")}>
                <span className="add-cargo-item-icon"><IconCatalog /></span>
                <span className="add-cargo-item-text">
                  <span className="add-cargo-item-title">Из справочника</span>
                  <span className="add-cargo-item-desc">готовые грузы с габаритами и правилами</span>
                </span>
              </button>
              <button type="button" className="add-cargo-item" role="menuitem" onClick={() => setView("templates")}>
                <span className="add-cargo-item-icon"><IconTemplate /></span>
                <span className="add-cargo-item-text">
                  <span className="add-cargo-item-title">Типовой комплект</span>
                  <span className="add-cargo-item-desc">набор мест и подходящий вагон одним выбором</span>
                </span>
              </button>
            </>
          )}
          {view === "catalog" && (
            <div className="add-cargo-panel">
              <div className="add-cargo-panel-head">
                <button type="button" className="add-cargo-back" onClick={() => setView("menu")} aria-label="Назад к меню">←</button>
                <input
                  type="search"
                  className="add-cargo-search"
                  placeholder="Поиск груза…"
                  aria-label="Поиск груза в справочнике"
                  value={query}
                  ref={searchRef}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="add-cargo-chips" role="group" aria-label="Категория груза">
                <button type="button" className={`chip chip-btn${category === "all" ? " active" : ""}`} onClick={() => setCategory("all")}>Все</button>
                {categoryChips.map((c) => (
                  <button key={c.id} type="button" className={`chip chip-btn${category === c.id ? " active" : ""}`}
                    title={c.hint} onClick={() => setCategory(c.id)}>
                    {c.title}
                  </button>
                ))}
              </div>
              <div className="add-cargo-list" role="listbox" aria-label="Грузы справочника">
                {filtered.length === 0 && <p className="add-cargo-empty">Ничего не нашлось — измените запрос или категорию</p>}
                {filtered.map((p) => (
                  <button key={p.type_id} type="button" className="add-cargo-preset" role="option" aria-selected="false"
                    data-preset-id={p.type_id}
                    title={p.desc}
                    onClick={() => { onAddPreset(p); close(); }}>
                    <span className="add-cargo-preset-title">{p.title}</span>
                    <span className="add-cargo-preset-dims">{p.length}×{p.width}×{p.height} мм{p.mass_kg ? ` · ${p.mass_kg} кг` : ""}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {view === "templates" && (
            <div className="add-cargo-panel">
              <div className="add-cargo-panel-head">
                <button type="button" className="add-cargo-back" onClick={() => setView("menu")} aria-label="Назад к меню">←</button>
                <span className="add-cargo-panel-title">Типовой комплект</span>
              </div>
              <div className="add-cargo-list">
                {SET_TEMPLATES.map((t) => (
                  <button key={t.id} type="button" className="add-cargo-preset" title={t.desc}
                    onClick={() => { onAddTemplate(t); close(); }}>
                    <span className="add-cargo-preset-title">{t.title}</span>
                    <span className="add-cargo-preset-dims">{t.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
