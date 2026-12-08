// Липкая шапка: логотип, три группы разделов, индикатор связи с сервером, тема (system/light/dark).
import type { HealthStatus } from "../hooks/useApiHealth";
import type { ThemeMode, ResolvedTheme } from "../hooks/useTheme";
import type { Tab } from "../pages/App";
// согласование числа планов в чипе офлайна: «1 план», «2 плана», «5 планов»
import { plansCountText } from "./labels";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";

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

// три роли разделов: путь оператора первый, инструменты эксперта и владельца не шумят ему
const GROUPS: [string, Tab[]][] = [
  ["Работа оператора", ["calc", "catalog", "history"]],
  ["Инструменты эксперта", ["norms", "export"]],
  ["Инструменты владельца", ["gaps", "status"]],
];

// короткая подпись роли для узких ширин: полная с семью разделами в одну строку
// не влезает, роль целиком остаётся в aria-label группы
const GROUP_SHORT: Record<string, string> = {
  "Работа оператора": "Оператор",
  "Инструменты эксперта": "Эксперт",
  "Инструменты владельца": "Владелец",
};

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
    ? <Chip tone="ok" title={HEALTH_HINT.online}>{ONLINE_LABEL}</Chip>
    : health === "degraded"
      ? <Chip tone="warn" title={HEALTH_HINT.degraded}>сервер с ограничениями</Chip>
      : health === "offline"
      ? <Chip tone="bad" title={HEALTH_HINT.offline}>офлайн{offlineCount > 0 ? `: ${plansCountText(offlineCount)} в кэше` : ""}</Chip>
      : <Chip tone="warn" title={HEALTH_HINT.reconnecting}>{RECONNECT_LABEL}</Chip>;
  return (
    <header className="app-header">
      <div className="logo" aria-hidden />
      <h1 className="title">cargo-diagram <small>схема размещения и крепления груза · ТУ ЦМ-943</small></h1>
      <nav className="tabs" aria-label="Разделы">
        {GROUPS.map(([groupLabel, ids]) => (
          // роль группы названа словом в aria-label и остаётся доступной скринридеру,
          // даже когда на экране видна только короткая подпись роли
          <div className="nav-group" key={groupLabel} role="group" aria-label={groupLabel}>
            <span className="group-label">{groupLabel}</span>
            <span className="group-label group-label-short">{GROUP_SHORT[groupLabel]}</span>
            {ids.map((t) => {
              const [, label, hint] = TABS.find((row) => row[0] === t)!;
              return (
                <Button key={t} variant="ghost" className={tab === t ? "active" : undefined}
                  aria-current={tab === t ? "page" : undefined} title={hint}
                  onClick={() => onTab(t)}>{label}</Button>
              );
            })}
          </div>
        ))}
      </nav>
      {/* связь и тема — своей строкой шапки: на телефоне эта пара встаёт рядом
          с названием, а разделы занимают второй ряд целиком */}
      <div className="head-side">
        {healthChip}
        <Button variant="ghost" onClick={() => onTheme(THEME_NEXT[themeMode])}
          aria-label={`${THEME_LABEL[themeMode]} — нажмите, чтобы переключить`}
          title={`${THEME_LABEL[themeMode]} — нажмите, чтобы переключить`}>
          {THEME_ICON[resolved]} <span className="theme-mode">{THEME_LABEL[themeMode]}</span>
        </Button>
      </div>
    </header>
  );
}