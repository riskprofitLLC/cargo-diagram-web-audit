// Единый источник терминов (v79): каждому коду сервера — человеческая подпись,
// каждая подпись словарей — используется в панели (нет мёртвых записей).
// Коды статусов сверяются с серверными enum'ами (server/schemas/models.py),
// чтобы новое значение сервера не уходило в интерфейс сырым.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import {
  FAILURE_TEXT,
  FAILURE_ACTION,
  UNPLACED_TEXT,
  UNPLACED_ACTION,
  FASTENING_WARNING,
  ORIENTATION_LABEL,
} from "../reasons";
import {
  STATUS_LABEL,
  GATE_STATUS_LABEL,
  NORMS_STATUS_LABEL,
  CHECK_STATUS_LABEL,
  COMPLIANCE_LABEL,
  PLAN_SOURCE_LABEL,
} from "../status";
import {
  WAGON_GROUP_LABEL,
  WAGON_KIND_LABEL,
  OPEN_KIND_LABEL,
  CARGO_WAGON_LABEL,
  PRODUCTION_STATUS_LABEL,
  cargoCodeLabel,
  cargoCodeKind,
  meansCountText,
  plansCountText,
  orientationCode,
  wagonModelLabel,
  wagonRowLabel,
} from "../labels";

const SRC = join(__dirname, "..", "..");
const SERVER = join(SRC, "..", "..", "server");

/** Значения серверного enum'а: class ResultStatus(str, Enum): X = "X". */
function serverEnum(name: string): string[] {
  const content = readFileSync(join(SERVER, "schemas", "models.py"), "utf-8");
  const start = content.indexOf(`class ${name}(str, Enum):`);
  expect(start, `enum ${name} не найден в schemas/models.py`).toBeGreaterThan(-1);
  const body = content.slice(start).split("\nclass ")[0];
  return [...body.matchAll(/^\s{4}([A-Z_]+)\s*=/gm)].map((m) => m[1]);
}

/** Исходники панели без тестов: ими проверяем используемость подписей. */
function panelSources(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) {
        if (e !== "__tests__") walk(p);
        continue;
      }
      if (!/\.[jt]sx?$/.test(e) || /\.test\.[jt]sx?$/.test(e)) continue;
      out.push(p);
    }
  };
  walk(join(SRC, "components"));
  walk(join(SRC, "pages"));
  return out;
}

const ALL_TEXT = panelSources().map((f) => readFileSync(f, "utf-8")).join("\n");

describe("полнота: кодам сервера соответствует подпись", () => {
  it("все значения ResultStatus подписаны словами", () => {
    const codes = serverEnum("ResultStatus");
    for (const code of codes) {
      expect(STATUS_LABEL[code as keyof typeof STATUS_LABEL], code).toBeTruthy();
    }
    // лишних нет: клиент не держит подписей для несуществующих статусов
    expect(Object.keys(STATUS_LABEL).sort()).toEqual([...codes].sort());
  });

  it("все значения GateStatus подписаны словами", () => {
    const codes = serverEnum("GateStatus");
    for (const code of codes) {
      expect(GATE_STATUS_LABEL[code as keyof typeof GATE_STATUS_LABEL], code).toBeTruthy();
      // статус отдельной проверки — тот же набор плюс OK
      expect(CHECK_STATUS_LABEL[code], code).toBeTruthy();
    }
    expect(CHECK_STATUS_LABEL.OK).toBeTruthy();
    expect(Object.keys(GATE_STATUS_LABEL).sort()).toEqual([...codes].sort());
  });

  it("все значения NormsStatus и ComplianceStatus подписаны словами", () => {
    for (const code of serverEnum("NormsStatus")) {
      expect(NORMS_STATUS_LABEL[code as keyof typeof NORMS_STATUS_LABEL], code).toBeTruthy();
    }
    for (const code of serverEnum("ComplianceStatus")) {
      expect(COMPLIANCE_LABEL[code as keyof typeof COMPLIANCE_LABEL], code).toBeTruthy();
    }
    expect(Object.keys(NORMS_STATUS_LABEL).length).toBe(serverEnum("NormsStatus").length);
    expect(Object.keys(COMPLIANCE_LABEL).length).toBe(serverEnum("ComplianceStatus").length);
  });

  it("источник плана: все значения PlanSource подписаны, Л1/L2 не показываются", () => {
    const codes = serverEnum("PlanSource");
    for (const code of codes) {
      expect(PLAN_SOURCE_LABEL[code as keyof typeof PLAN_SOURCE_LABEL], code).toBeTruthy();
    }
    for (const text of Object.values(PLAN_SOURCE_LABEL)) {
      // сокращения уровня решателя не должны доходить до интерфейса
      expect(text).not.toMatch(/\bL[12]\b/);
      expect(text).not.toMatch(/CATALOG/);
    }
  });

  it("каждая причина отказа — текст, а не сам код", () => {
    for (const [code, text] of Object.entries(FAILURE_TEXT)) {
      expect(text.trim(), code).not.toBe("");
      expect(text, code).not.toBe(code);
      // сырой код не должен торчать в подписи
      expect(text.includes(code), code).toBe(false);
    }
  });

  it("каждая причина «не вошло» — текст, а не сам код", () => {
    for (const [code, text] of Object.entries(UNPLACED_TEXT)) {
      expect(text.trim(), code).not.toBe("");
      expect(text, code).not.toBe(code);
      expect(text.includes(code), code).toBe(false);
    }
  });

  it("у каждой причины отказа есть и подпись, и что делать", () => {
    for (const code of Object.keys(FAILURE_TEXT)) {
      expect(FAILURE_ACTION[code], `нет действия для ${code}`).toBeTruthy();
    }
    for (const code of Object.keys(UNPLACED_TEXT)) {
      expect(UNPLACED_ACTION[code], `нет действия для ${code}`).toBeTruthy();
    }
    // действие не повторяет причину дословно и не содержит сырой код
    for (const [code, action] of Object.entries(FAILURE_ACTION)) {
      expect(action.includes(code), code).toBe(false);
      expect(action).not.toBe(FAILURE_TEXT[code]);
    }
  });

  it("предупреждения ведомости: причина и «Что делать» в каждой ветви", () => {
    // ветви те же, что считает getFasteningStatus в панели ведомости
    const branches = ["insufficient_tie_points", "gate2_failed", "plan_has_means_no_manifest"];
    for (const b of branches) {
      expect(FASTENING_WARNING[b], b).toBeTruthy();
      expect(FASTENING_WARNING[b]).toContain("Что делать");
    }
  });

  it("словарь ориентаций — единственный источник поворотов формы расчёта", () => {
    // форма рендерит варианты из ORIENTATION_LABEL (приёмка блока ввода): в коде
    // карточки нет дубля опций с value="xyz" и т.п.
    const card = readFileSync(join(SRC, "components", "CargoItemCard.tsx"), "utf-8");
    expect(card).toContain("ORIENTATION_LABEL");
    expect(card).not.toMatch(/<option value="(xyz|yxz|zxy|yzx|xzy|zyx)">/);
    const codes = Object.keys(ORIENTATION_LABEL).sort();
    expect(codes).toEqual(["xyz", "xzy", "yxz", "yzx", "zxy", "zyx"]);
    for (const code of codes) {
      expect(ORIENTATION_LABEL[code], code).toBeTruthy();
    }
  });
});

describe("коды типовых мест вне справочника (v83)", () => {
  it("род груза выводим из самого кода, латиница в подписи не остаётся", () => {
    expect(cargoCodeLabel("box-1200x800x800")).toBe("box 1200×800×800 мм");
    expect(cargoCodeLabel("bulk-coal")).toBe("насыпной груз, уголь");
    expect(cargoCodeLabel("tank-lpg-propane")).toContain("сжиженный газ");
    // слов кода нет в словаре и размеров в нём нет — назвать нечего
    expect(cargoCodeLabel("zzz-qqq")).toBe("");
    expect(cargoCodeLabel("")).toBe("");
    // поле могло не прийти совсем — подпись остаётся пустой, а не «undefined»
    expect(cargoCodeLabel(undefined)).toBe("");
    expect(cargoCodeLabel(null)).toBe("");
  });

  it("название модели и код поворота переживают пустые значения", () => {
    // сервер мог не отдать поле — подпись остаётся человекочитаемой
    expect(wagonRowLabel(undefined)).toBe("модель не указана");
    expect(wagonRowLabel("нет-такой")).toBe("нет-такой");
  });
  it("Вариант номера модели — другая модель: имя соседа не заимствуется", () => {
    // «13-9004М» и «13-9004» — РАЗНЫЕ модели с разной грузоподъёмностью (40 т
    // против 65 т по сид-файлам сервера), как и «11-К-001»/«11-К001» (63 т против
    // 68 т). Прежняя нормализация вариантов выдавала одну модель за другую: в
    // списке вагонов и в рекомендации вариант показывался именом базовой
    // платформы, и пользователь выбирал не тот вагон.
    expect(wagonRowLabel("13-9004М")).toBe("13-9004М");
    expect(wagonModelLabel("11-К001")).toBe("11-К001");
    // точное совпадение по-прежнему даёт подпись из справочника панели
    expect(wagonRowLabel("13-401")).toBe("13-401 (контейнеры, техника)");
    // код поворота и род груза переживают пустые значения
    expect(orientationCode(undefined)).toBe("");
    expect(orientationCode(null)).toBe("");
    expect(cargoCodeKind(undefined)).toBe("");
    expect(cargoCodeKind("")).toBe("");
  });

  it("число средств крепления согласуется со словом", () => {
    expect(plansCountText(1)).toBe("1 план");
    expect(plansCountText(2)).toBe("2 плана");
    expect(plansCountText(4)).toBe("4 плана");
    expect(plansCountText(5)).toBe("5 планов");
    expect(plansCountText(11)).toBe("11 планов");
    expect(plansCountText(21)).toBe("21 план");
    // двузначные с остатком 2–4 согласуются как «плана»: «22 плана»
    expect(plansCountText(22)).toBe("22 плана");
    expect(plansCountText(24)).toBe("24 плана");
    expect(plansCountText(0)).toBe("0 планов");
    expect(meansCountText(1)).toBe("1 средство");
    expect(meansCountText(0)).toBe("0 средств");
    expect(meansCountText(5)).toBe("5 средств");
  });
});

describe("используемость: нет мёртвых записей в словарях", () => {
  it("каждый ключ словаря вагонов — настоящий тип из каталога или сида", () => {
    // типы и уточнения вагонов приходят с сервера и из сид-справочника
    // сид-справочник вагонов живёт в api/wagons.ts (вынесен из client.ts)
    const seed = readFileSync(join(SRC, "api", "wagons.ts"), "utf-8");
    for (const key of Object.keys(WAGON_GROUP_LABEL)) {
      const used = ALL_TEXT.includes(`"${key}"`) || seed.includes(`"${key}"`);
      expect(used, `вид вагона «${key}» не встречается в панели и справочнике`).toBe(true);
    }
    for (const key of Object.keys(WAGON_KIND_LABEL)) {
      expect(seed.includes(`"${key}"`), `тип «${key}» не встречается в панели и справочнике`).toBe(true);
    }
    for (const key of Object.keys(CARGO_WAGON_LABEL)) {
      const used = ALL_TEXT.includes(`"${key}"`) || seed.includes(`"${key}"`);
      expect(used, `вагон номенклатуры «${key}» не встречается в панели и справочнике`).toBe(true);
    }
  });

  it("каждое уточнение открытого вагона приходит с сервера", () => {
    const serverModels = readFileSync(join(SERVER, "schemas", "models.py"), "utf-8");
    for (const key of Object.keys(OPEN_KIND_LABEL)) {
      expect(
        serverModels.includes(`"${key}"`) || ALL_TEXT.includes(`"${key}"`),
        `уточнение «${key}» не встречается на сервере и в панели`,
      ).toBe(true);
    }
  });

  it("статусы выпуска модели — те же коды, что приходят с сервера", () => {
    // production_status — свободная строка в схеме, значения приходят в данных
    // каталога и паспортов моделей
    const passports = readdirSync(join(SERVER, "data", "wagons"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => readFileSync(join(SERVER, "data", "wagons", f), "utf-8"))
      .join("\n");
    for (const key of Object.keys(PRODUCTION_STATUS_LABEL)) {
      expect(passports.includes(`"${key}"`), `статус выпуска «${key}» не приходит с сервера`).toBe(true);
    }
  });

  it("v82: одни и те же вещи называются одним словарём на всех экранах", () => {
    // статус выпуска, группы вагонов и подпись режима «минимум вагонов» берутся
    // из общих словарей панели — копии условия по файлам расходились
    const sources = panelSources();
    const all = sources.map((f) => readFileSync(f, "utf-8")).join("\n");
    // подпись режима «минимум вагонов» — одна константа на сводку и статус-бар
    expect(all).toContain("MULTI_MODE_NOTE");
    const appSrc = readFileSync(join(SRC, "pages", "App.tsx"), "utf-8");
    const multiSrc = readFileSync(join(SRC, "components", "MultiSummary.tsx"), "utf-8");
    expect(appSrc.includes("MULTI_MODE_NOTE"), "App.tsx").toBe(true);
    expect(multiSrc.includes("MULTI_MODE_NOTE"), "MultiSummary.tsx").toBe(true);
    // статус выпуска не описывают своим условием в панелях
    expect(all).not.toMatch(/production_status === "in_production" \?/);
    // сводка каталога и фильтры берут группы из общего словаря
    expect(all).toContain("WAGON_GROUP_SUMMARY_LABEL");
    expect(all).toContain("wagonGroupOptionLabel");
  });

  it("каждый экспорт модулей терминов используется в панели", () => {
    // модули терминов живут только для панели: неиспользуемый экспорт — мёртвый код
    const modules = ["status.ts", "reasons.ts", "labels.ts"];
    for (const mod of modules) {
      const src = readFileSync(join(SRC, "components", mod), "utf-8");
      const names = [...src.matchAll(/^export (?:const|function|type) ([A-Za-z_]+)/gm)].map((m) => m[1]);
      expect(names.length, mod).toBeGreaterThan(0);
      for (const name of names) {
        const used = ALL_TEXT.includes(name);
        expect(used, `${mod}: «${name}» нигде не используется`).toBe(true);
      }
    }
  });
});
