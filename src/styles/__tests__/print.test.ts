// Вид для печати: бумажный лист плана и ведомости. Правила живут в print.css,
// поэтому проверяем сам файл: нумерацию листов, служебное управление, разрывы.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/print.css"), "utf8");

/** Блок правила по селектору: селектор может быть в списке через запятую. */
function block(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // перед селектором — начало правила или предшедующий селектор списка
  const re = new RegExp("(?:^|[\\s{,;])" + esc + "\\s*(?:,[^{}]*)?\\{([^}]*)\\}");
  const m = re.exec(css);
  expect(m, `правило ${selector} должно быть в print.css`).not.toBeNull();
  return m![1];
}

/** Таблицы оболочки: у всех четырёх видов таблиц вид для печати одинаков. */
const TABLES = ["data", "catalog-table", "manifest-table", "recommend-table"];

/** Весь блок @page вместе с колонтитулами: у него вложенные правила. */
function atPage(): string {
  const start = css.indexOf("@page");
  expect(start, "блок @page должен быть в print.css").toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error("блок @page не закрыт — колонтитулы не напечатаются");
}

describe("print.css — панели нижнего ряда на бумаге", () => {
  it("панели ряда не сворачиваются в ноль: правило экрана специфичнее общей .panel", () => {
    // на экране .bottom > .panel делит ширину по весу (flex: 1 1 0); в печати это
    // сворачивало секции в высоту 2 px, и ведомость с последовательностью
    // рисовались друг поверх друга — нужно правило не меньшей специфичности
    expect(css).toMatch(/@media print\s*\{[^}]*\.bottom > \.panel \{ flex: none; \}/);
  });
});

describe("print.css — целость файла", () => {
  it("скобки парны: незакрытый блок съедает все правила после себя", () => {
    const open = (css.match(/\{/g) ?? []).length;
    const close = (css.match(/\}/g) ?? []).length;
    expect(open).toBe(close);
  });

  it("каждый блок @media print закрыт до следующего комментария-селектора", () => {
    // незакрытие внутри @media ломало вид для печати целиком
    const opens = (css.match(/@media print \{/g) ?? []).length;
    expect(opens).toBeGreaterThan(0);
    expect((css.match(/\}/g) ?? []).length).toBe((css.match(/\{/g) ?? []).length);
  });
});

describe("print.css — лист плана", () => {
  it("бумага альбомная A4 с полями", () => {
    expect(atPage()).toMatch(/size:\s*A4 landscape/);
    expect(atPage()).toMatch(/margin:\s*10mm/);
  });

  it("длинная ведомость нумеруется: «Лист N из M» внизу страницы", () => {
    const page = atPage();
    // колонтитулы живут внутри @page — иначе браузер их не печатает
    expect(page).toMatch(/@bottom-right\s*\{[^}]*counter\(page\)/);
    expect(page).toMatch(/@bottom-right\s*\{[^}]*counter\(pages\)/);
    expect(page).toMatch(/content:\s*"Лист "\s*counter\(page\)\s*" из "\s*counter\(pages\)/);
  });

  it("страницы подписаны документом: листы не перемешаются после печати", () => {
    expect(atPage()).toMatch(/@bottom-left\s*\{[^}]*content:\s*"План размещения груза"/);
  });
});

describe("print.css — вид для бумаги по-человечески", () => {
  it("чипы статуса на бумаге белые, а не цветными плашками: правило не слабее экрана", () => {
    // на экране .chip.ok/.warn/.bad/.info (два класса) задают заливку и цвет
    // текста; общая .chip в печати специфичнее их не становится — цветные
    // варианты обязаны быть перечислены в правиле печати, иначе на бумаге
    // остаются полупрозрачные плашки статусов
    for (const variant of ["ok", "warn", "bad", "info"]) {
      const rule = block(`.chip.${variant}`);
      expect(rule).toMatch(/background:\s*#fff/);
      expect(rule).toMatch(/color:\s*#17222e/);
      expect(rule).toMatch(/border-color:\s*#8494a6/);
    }
  });

  it("последовательность погрузки печатается списком шагов, а не таблицей координат", () => {
    // шесть столбцов чисел на листе не читаются; порядок мест — главное здесь
    expect(css).toMatch(/\.panel\.seq table\.data,\s*\.panel\.seq table\.data tbody\s*\{\s*display:\s*block/);
    // шапка колонок на бумаге не нужна: строку читают как шаг списка
    expect(css).toMatch(/\.panel\.seq table\.data thead\s*\{\s*display:\s*none/);
    // каждый шаг — отдельный блок, который не рвётся между листами
    expect(css).toMatch(/\.panel\.seq table\.data tr\s*\{[^}]*display:\s*block/);
    expect(css).toMatch(/\.panel\.seq table\.data tr\s*\{[^}]*break-inside:\s*avoid/);
    // ячейки шага идут одной строкой через разделитель — границы значений видны
    expect(css).toMatch(/\.panel\.seq table\.data td\s*\{[^}]*display:\s*inline/);
    expect(css).toMatch(/\.panel\.seq table\.data td \+ td::before\s*\{[^}]*content:\s*" · "/);
  });

  it("числа шага на бумаге подписаны единицами: голые координаты не читаются", () => {
    // на экране столбцы объясняет шапка («Вдоль вагона, мм»), на листе её нет —
    // без подписей «2558 · 1026» человеку не понять, что есть что
    expect(css).toMatch(/\.panel\.seq table\.data td:nth-child\(3\)::before\s*\{[^}]*content:\s*" · вдоль вагона "/);
    expect(css).toMatch(/\.panel\.seq table\.data td:nth-child\(4\)::before\s*\{[^}]*content:\s*" · поперёк вагона "/);
    expect(css).toMatch(/\.panel\.seq table\.data td:nth-child\(5\)::before\s*\{[^}]*content:\s*" · высота от пола "/);
    // опора на бумаге называется так же, как колонка на экране: у цистерны дно
    // котла, у хоппера и думпкара дно кузова — иначе лист зовёт её полом там, где
    // панель говорит «пола нет»
    expect(css).toMatch(
      /\.panel\.seq table\.data\[data-floor="дна котла"\] td:nth-child\(5\)::before\s*\{[^}]*content:\s*" · высота от дна котла "/,
    );
    expect(css).toMatch(
      /\.panel\.seq table\.data\[data-floor="дна кузова"\] td:nth-child\(5\)::before\s*\{[^}]*content:\s*" · высота от дна кузова "/,
    );
    // единицы измерения названы у всех трёх координат, а не только у первой
    const unitSelectors = css.match(/\.panel\.seq table\.data td:nth-child\(\d\)::after/g) ?? [];
    expect(unitSelectors.length).toBe(3);
    expect(css).toMatch(/\.panel\.seq table\.data td:nth-child\(3\)::after,[\s\S]*?content:\s*" мм"/);
  });

  it("ведомость крепления остаётся таблицей на бумаге", () => {
    // ведомость — документ с колонками средств и пунктов правил: список тут вредит
    expect(css).not.toMatch(/\.panel\.fast table[^{]*\{[^}]*display:\s*block/);
    expect(css).toMatch(/table\.manifest-table th,[\s\S]*?position:\s*static/);
  });

  it("подпись группы ведомости не отрывается от своей таблицы", () => {
    // «Места груза: …» иначе остаётся внизу листа, а строки уходят на следующий
    expect(css).toMatch(/\.fastening-group h4\s*\{[^}]*break-after:\s*avoid/);
  });

  it("группа каталога (заголовок + таблица моделей) не разрывается между листами", () => {
    // в PDF каталога с раскрытыми группами все заголовки «Крытые вагоны (44)»
    // и т.п. оставались внизу листа 39, а таблицы моделей — на листах 40+:
    // группа отрывалась от своих моделей. Группа уезжает целиком.
    expect(css).toMatch(/\.catalog-group\s*\{[^}]*break-inside:\s*avoid/);
    expect(css).toMatch(/\.catalog-group-head\s*\{[^}]*break-after:\s*avoid/);
  });

  it("группа ведомости целиком не разрывается между листами", () => {
    // PDF длинной ведомости (35 листов): группа «Места 1, 2, …» с перечнем из
    // 894 номеров оставалась внизу листа 32, а её таблица средств уезжала на
    // лист 33 — шапка колонок повторялась, но подписи группы терялись.
    // Группа целиком уезжает на следующий лист одним блоком.
    expect(css).toMatch(/\.fastening-group\s*\{[^}]*break-inside:\s*avoid/);
  });

  it("длинный перечень номеров мест переносится, а не уезжает за край листа", () => {
    // запятые без пробелов браузер местом переноса не считает: замер на плане из
    // 60 мест дал 959 px при печатной области 1047 px — дальше список уйдёт за лист
    expect(css).toMatch(/\.fastening-group h4\s*\{[^}]*overflow-wrap:\s*anywhere/);
  });

  it("свёрнутый блок проверок на бумаге — строка, а не управление", () => {
    // треугольник раскрывать нечего: на листе он только выглядит кнопкой
    expect(css).toMatch(/\.norms-checks summary\s*\{[^}]*list-style:\s*none/);
  });
});

describe("print.css — вердикт одной строкой", () => {
  it("статус и главная причина идут одной строкой, а не отдельными блоками", () => {
    // на листе вердикт — ответ документа: «план годится» и причина рядом,
    // а не заголовок, абзац и список тремя отдельными блоками
    const v = block(".verdict");
    expect(v).toMatch(/display:\s*flex/);
    expect(v).toMatch(/flex-wrap:\s*wrap/);
    // вердикт не разрывается между листами: ответ должен быть целиком на одном
    expect(v).toMatch(/break-inside:\s*avoid/);
  });

  it("цветная точка и кнопка следующего шага на листе не нужны", () => {
    // точка несёт только цвет, а смысл уже написан словами в заголовке
    expect(css).toMatch(/\.verdict-title \.mark\s*\{\s*display:\s*none/);
    // кнопка ведёт по экрану — на бумаге она бесполезна
    expect(css).toMatch(/\.verdict-next\s*\{\s*display:\s*none/);
  });

  it("причина и «что сделать» остаются кеглем листа", () => {
    expect(block(".verdict-reason")).toMatch(/font-size:\s*11px/);
    expect(block(".verdict-actions")).toMatch(/font-size:\s*11px/);
  });
});

describe("print.css — служебное управление не занимает место", () => {
  it("кнопки статус-бара и кнопки-пояснения скрыты на бумаге", () => {
    const hidden = css.slice(css.indexOf(".app-header,"), css.indexOf("}", css.indexOf(".app-header,")));
    for (const sel of [".statusbar .btn", ".hint-btn", ".app-header", "aside.sidebar", ".view-card.scene"]) {
      expect(hidden, `${sel} должен быть скрыт в печати`).toContain(sel);
    }
    expect(hidden).toMatch(/display:\s*none !important/);
  });
});

describe("print.css — читаемость ведомости и последовательности", () => {
  it("ячейки таблиц на бумаге не рвутся по буквам — слова переносятся по пробелам", () => {
    // в PDF каталога (50 листов) колонка «Тип» таблицы «Чем можно возить» печатала
    // «полувагон» как «полуваг/он» — слово разрывалось по буквам общим правилом
    // overflow-wrap: anywhere для ячеек. На бумаге anywhere не нужен: перенос
    // внутри слова — только когда оно само не влезает (номера моделей, перечни).
    // правило печати для ячеек всех четырёх таблиц должно задавать перенос слов,
    // а не разрыв по буквам — ищем все блоки с этими селекторами внутри @media print
    const printCss = css.slice(css.indexOf("@media print"));
    const rules = [...printCss.matchAll(/table\.data td,\s*\n\s*table\.catalog-table td,\s*\n\s*table\.manifest-table td,\s*\n\s*table\.recommend-table td\s*\{([^}]*)\}/g)].map((m) => m[1]);
    const wrapRule = rules.find((r) => /overflow-wrap/.test(r));
    expect(wrapRule, "правило переноса для ячеек в печати должно быть").toBeDefined();
    expect(wrapRule).toMatch(/overflow-wrap:\s*break-word/);
    expect(wrapRule).not.toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("строки не рвём, шапка колонок повторяется на каждом листе", () => {
    // все таблицы оболочки, не только план и ведомость: справочники и сравнение
    // раньше печатались правилами браузера и рвались по листам
    for (const t of TABLES) {
      expect(block(`table.${t} tr`)).toMatch(/break-inside:\s*avoid/);
      expect(block(`table.${t} thead`)).toMatch(/display:\s*table-header-group/);
      // липкая шапка снята: на бумаге она налезала бы на строки
      expect(block(`table.${t} th`)).toMatch(/position:\s*static/);
      // заливка строк убрана: на бумаге она только съедает тонер
      expect(block(`table.${t} td`)).toMatch(/background:\s*#fff/);
    }
  });

  it("заголовок панели не остаётся внизу листа один", () => {
    const heads = block(".panel .head,\n  .view-card .head");
    expect(heads).toMatch(/break-after:\s*avoid/);
  });

  it("заголовок листа отделён чертой и не отрывается от плана", () => {
    // второе правило .print-head в файле — оформление границ и разрывов
    const rules = [...css.matchAll(/\.print-head\s*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(rules.length).toBeGreaterThan(1);
    const layout = rules.find((r) => /border-bottom/.test(r));
    expect(layout).toMatch(/border-bottom:\s*1px solid #8494a6/);
    expect(layout).toMatch(/break-inside:\s*avoid/);
    expect(layout).toMatch(/break-after:\s*avoid/);
  });

  it("бумага светлая, а не токенами тёмной темы", () => {
    expect(block("body")).toMatch(/background:\s*#fff/);
    expect(block("body")).toMatch(/color:\s*#17222e/);
  });
});


describe("print.css — бумажные токены в любой активной теме", () => {
  it("тёмная тема не оставляет на бумаге тёмные поверхности и серый текст", () => {
    // замер печати из тёмной темы: фон панели #121924, подписи #8b98a9 на белом
    // листе — контраст ниже нормы. Токены переопределены под media print.
    const tokens = /@media print\s*\{\s*html\[data-theme\]\s*\{([^}]*)\}/.exec(css);
    expect(tokens).not.toBeNull();
    const t = tokens![1];
    expect(t).toMatch(/--surface-1:\s*#fff/);
    expect(t).toMatch(/--surface-2:\s*#fff/);
    expect(t).toMatch(/--surface-3:\s*#fff/);
    expect(t).toMatch(/--text-dim:\s*#5c6b7d/);
  });

  it("заливки статусов на бумаге не нужны: плашка съедает тонер", () => {
    const tokens = /@media print\s*\{\s*html\[data-theme\]\s*\{([^}]*)\}/.exec(css);
    const t = tokens![1];
    expect(t).toMatch(/--bad-bg:\s*#fff/);
    expect(t).toMatch(/--warn-bg:\s*#fff/);
    expect(t).toMatch(/--ok-bg:\s*#fff/);
  });

  it("сцена и план рисуются светлыми даже из тёмной темы", () => {
    const tokens = /@media print\s*\{\s*html\[data-theme\]\s*\{([^}]*)\}/.exec(css);
    const t = tokens![1];
    expect(t).toMatch(/--scene-bg:\s*#fff/);
    expect(t).toMatch(/--scene-floor:\s*#fff/);
  });
});

describe("print.css — план сверху на бумаге в любой теме", () => {
  it("кузов и пол светлые: атрибуты цвета темы на листе не перечитываются", () => {
    // без правила тёмная тема печатает пол цветом --scene-floor (#141c28) —
    // почти чёрный прямоугольник с тонерными местами поверх
    expect(css).toMatch(/\.plan2d svg \.plan-floor\s*\{\s*fill:\s*#fff/);
  });

  it("места груза сохраняют цвета типов, но номер и обводка читаются", () => {
    expect(css).toMatch(/\.plan2d svg \.plan-place\s*\{\s*stroke:\s*#17222e/);
    expect(css).toMatch(/\.plan2d svg \.plan-place-num\s*\{\s*fill:\s*#17222e/);
  });

  it("подписи вагона и шапка плана — документными чернилами", () => {
    expect(css).toMatch(
      /\.plan2d svg \.plan-part,\s*\.plan2d svg \.plan-caption\s*\{[^}]*fill:\s*#17222e/s,
    );
  });

  it("центр тяжести и контур подсветки тёмные на светлом полу", () => {
    expect(css).toMatch(
      /\.plan2d svg \.plan-outline,\s*\.plan2d svg \.plan-ct-line\s*\{[^}]*stroke:\s*#17222e/s,
    );
  });

  it("высота контейнера плана на бумаге — по пропорции viewBox, не процентом (приёмка блока ввода)", () => {
    // на экране .plan2d { height: 100% } от прокручиваемого тела; на бумаге такого
    // тела нет — процентная высота схлопывала чертёж в половину при длинной
    // последовательности (600 мест → 147 px вместо 285 px при ширине 1278)
    const b = block(".plan2d");
    expect(b).toMatch(/height:\s*auto/);
  });
});

describe("print.css — служебное управление не печатается ни на одной странице", () => {
  it("кнопки действий скрыты на бумаге", () => {
    // кнопки «Открыть», «PDF», «DXF», «Рассчитать» на листе бессмысленны
    // и занимают его место; раньше правило печати hid только .statusbar .btn
    const hidden = /\.btn,\s*\.row-actions,[\s\S]*?display:\s*none !important/.exec(css);
    expect(hidden).not.toBeNull();
  });

  it("фильтры и поиск каталога с историей скрыты на бумаге", () => {
    const hidden = /\.catalog-filter,\s*input,\s*select,\s*textarea[\s\S]*?display:\s*none !important/.exec(css);
    expect(hidden).not.toBeNull();
  });
});
