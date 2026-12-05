// Липкая шапка: логотип, вкладки, индикатор связи с сервером, тема (system/light/dark).
import type { HealthStatus } from "../hooks/useApiHealth";
import type { ThemeMode, ResolvedTheme } from "../hooks/useTheme";
import type { Tab } from "../pages/App";
// название раздела словами + подсказка, что внутри: первому посетителю видно, куда идти
const TABS: [Tab, string, string][] = [
  ["calc", "Расчёт", "Построить схему размещения и крепления груза в вагоне"],
  ["history", "История", "Сохранённые планы и файлы: эскиз в PDF и чертёж в DXF"],
  ["catalog", "Каталог", "Модели вагонов, номенклатура грузов и типовые схемы крепления"],
  ["gaps", "Паспортные данные", "Остаток «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА»: модель, поле, где искали"],
  ["norms", "Нормы", "Сверка схемы погрузки с нормативом: пункты ТУ ЦМ-943 с цитированием"],
  ["export", "Экспорт", "Выгрузка DXF с метаданными для проверки в САПР"],
  ["status", "Статус", "Состояние проекта: живые цифры с сервера расчёта"],
];

const THEME_ICON: Record<ResolvedTheme, string> = { dark: "☾", light: "☀" };
const THEME_NEXT: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" };
const THEME_LABEL: Record<ThemeMode, string> = { system: "тема: авто", light: "тема: светлая", dark: "тема: тёмная" };

// Статус связи словами: пользователю важен смысл (есть связь / нет / ждём), а не «API».
const HEALTH_HINT: Record<HealthStatus, string> = {
  online: "Панель на связи с сервером расчёта",
  // сервер отвечает, но его БД или очередь недоступны: расчёты могут не работать
  degraded: "Сервер отвечает, но его компоненты недоступны — расчёты могут не работать",
  offline: "Панель работает из локального кэша браузера",
  reconnecting: "Панель пытается восстановить связь с сервером",
};
const ONLINE_LABEL = "сервер на связи";
const RECONNECT_LABEL = "соединяемся…";

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  health: HealthStatus;
  offlineCount: number;
  themeMode: ThemeMode;
  resolved: ResolvedTheme;
  onTheme: (m: ThemeMode) => void;
}

export function Header({ tab, onTab, health, offlineCount, themeMode, resolved, onTheme }: Props) {
  // формулировка офлайн-чипа закреплена тестами соседних блоков — смысл дополняем подсказкой
  const healthChip = health === "online"
    ? <span className="chip ok" title={HEALTH_HINT.online}><span className="dot" />{ONLINE_LABEL}</span>
    : health === "degraded"
      ? <span className="chip warn" title={HEALTH_HINT.degraded}><span className="dot" />сервер с ограничениями</span>
      : health === "offline"
      ? <span className="chip bad" title={HEALTH_HINT.offline}><span className="dot" />офлайн{offlineCount > 0 ? `: ${offlineCount} планов в кэше` : ""}</span>
      : <span className="chip warn" title={HEALTH_HINT.reconnecting}><span className="dot" />{RECONNECT_LABEL}</span>;
  return (
    <header className="app-header">
      <div className="logo" aria-hidden />
      <h1 className="title">cargo-diagram <small>схема размещения и крепления груза · ТУ ЦМ-943</small></h1>
      <nav className="tabs" aria-label="Разделы">
        {TABS.map(([t, label, hint]) => (
          <button key={t} className={`btn ghost${tab === t ? " active" : ""}`} aria-current={tab === t ? "page" : undefined}
            title={hint} onClick={() => onTab(t)}>{label}</button>
        ))}
      </nav>
      <div className="spacer" />
      {healthChip}
      <button className="btn ghost" onClick={() => onTheme(THEME_NEXT[themeMode])}
        aria-label={`${THEME_LABEL[themeMode]} — нажмите, чтобы переключить`}
        title={`${THEME_LABEL[themeMode]} — нажмите, чтобы переключить`}>
        {THEME_ICON[resolved]} {THEME_LABEL[themeMode]}
      </button>
    </header>
  );
}