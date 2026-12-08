// Тесты status.ts: STATUS_LABEL и chipClass для всех result_status.
import { describe, it, expect } from "vitest";
import {
  STATUS_LABEL,
  chipClass,
  NORMS_STATUS_LABEL,
  COMPLIANCE_LABEL,
  GATE_NAME,
  GATE_STATUS_LABEL,
  CHECK_STATUS_LABEL,
  resultStatusText,
  checkLabel,
  checkStatusText,
  checkStatusHint,
} from "../status";
import { planSourceHint, planSourceLabel, checkNameText } from "../status";

describe("resultStatusText — статус вне контракта", () => {
  it("новый статус сервера не отдаёт undefined в шапку панели", () => {
    // switch закрыт пятью значениями контракта: сервер добавит шестое — и шапка
    // панели получила бы undefined вместо фразы. Сторож контракта ловит это на
    // тестах, но экран не должен молвить даже до починки словаря
    const text = resultStatusText("BRAND_NEW" as never);
    expect(text).toBeTruthy();
    expect(text).not.toBe("undefined");
    expect(text).toMatch(/статус/i);
  });
});

describe("status.ts", () => {
  it("STATUS_LABEL: все 5 статусов имеют русский текст", () => {
    expect(STATUS_LABEL.SUCCESS).toBe("размещено полностью");
    expect(STATUS_LABEL.PARTIALLY_PLACED).toBe("размещено частично");
    expect(STATUS_LABEL.FAILED).toBe("отказ");
    expect(STATUS_LABEL.NEEDS_DATA).toBe("нужны данные");
    expect(STATUS_LABEL.NO_PLAN).toBe("план не построен");
  });

  it("chipClass: SUCCESS -> ok", () => {
    expect(chipClass("SUCCESS")).toBe("ok");
  });

  it("chipClass: PARTIALLY_PLACED -> warn", () => {
    expect(chipClass("PARTIALLY_PLACED")).toBe("warn");
  });

  it("chipClass: FAILED -> bad", () => {
    expect(chipClass("FAILED")).toBe("bad");
  });

  it("chipClass: NO_PLAN -> bad", () => {
    expect(chipClass("NO_PLAN")).toBe("bad");
  });

  it("chipClass: NEEDS_DATA -> info", () => {
    expect(chipClass("NEEDS_DATA")).toBe("info");
  });

  it("неизвестный код статуса — нейтральный чип, а не «undefined»", () => {
    // сервер может добавить статус раньше панели: класс обязан остаться строкой
    expect(chipClass("WEIRD" as never)).toBe("warn");
  });

  it("подписи статуса нормативного гейта покрывают все значения", () => {
    const statuses = ["PASSED", "VIOLATION", "INSUFFICIENT_DATA", "NOT_CHECKED", "ERROR"] as const;
    for (const s of statuses) {
      expect(NORMS_STATUS_LABEL[s]).toBeTruthy();
      // сырые коды в подписях не остаются
      expect(NORMS_STATUS_LABEL[s]).not.toBe(s);
    }
  });

  it("подписи вида схемы покрывают все значения", () => {
    const statuses = ["TYPICAL_SCHEME", "NON_TYPICAL", "NOT_CHECKED"] as const;
    for (const s of statuses) {
      expect(COMPLIANCE_LABEL[s]).toBeTruthy();
      expect(COMPLIANCE_LABEL[s]).not.toBe(s);
    }
  });

  it("все статусы покрыты (exhaustive switch)", () => {
    const statuses = ["SUCCESS", "PARTIALLY_PLACED", "FAILED", "NEEDS_DATA", "NO_PLAN"] as const;
    for (const s of statuses) {
      expect(typeof chipClass(s)).toBe("string");
      expect(typeof STATUS_LABEL[s]).toBe("string");
    }
  });
});
describe("resultStatusText — статус плана словами (v81)", () => {
  it.each([
    ["SUCCESS", "План полностью размещён — весь груз вошёл"],
    ["PARTIALLY_PLACED", "Размещена часть груза — остальное не поместилось (причины — в списке «Не вошло»)"],
    ["FAILED", "Расчёт не удался — причины отказа в строке статуса ниже"],
    ["NEEDS_DATA", "Требуются дополнительные данные для расчёта — дополните заявку"],
    ["NO_PLAN", "План не построен"],
  ] as const)("статус %s объяснён без сырого кода", (status, text) => {
    expect(resultStatusText(status)).toBe(text);
    expect(resultStatusText(status)).not.toBe(status);
  });
});

describe("checkLabel — подпись проверки для экрана", () => {
  it("имя без значения и пустая строка дают подставляемый текст", () => {
    expect(checkLabel()).toBe("проверка правил перевозки");
    expect(checkLabel("")).toBe("проверка правил перевозки");
    expect(checkLabel(undefined, "проверка крепления")).toBe("проверка крепления");
  });

  it("глава ТУ — словами, машинный код — общим названием, имя без кода — как есть", () => {
    // известное имя проверки — человекочитаемым названием из словаря
    expect(checkLabel("ct_height_above_rail")).toContain("уровнем головки рельса");
    expect(checkLabel("ГЛАВА_11_УСТОЙЧИВОСТЬ")).toContain("глава 11");
    expect(checkLabel("НОВАЯ_ПРОВЕРКА_СЕРВЕРА")).toBe("проверка правил перевозки");
    expect(checkLabel("Опора подушки")).toBe("Опора подушки");
  });

  it("норма опрокидывания названа словом, а не сырым кодом в сверке §11", () => {
    // приёмка зоны «думпкар», шестой круг: штабелируемый груз в думпкаре даёт
    // проверку ТРЕБУЕТСЯ_ЗАКРЕПЛЕНИЕ_ОТ_ОПРОКИДЫВАНИЯ в norms.checks — список
    // затронутых проверок пакета §11 печатал её сырым кодом
    expect(checkLabel("ТРЕБУЕТСЯ_ЗАКРЕПЛЕНИЕ_ОТ_ОПРОКИДЫВАНИЯ")).toMatch(/опрокидыван/i);
    expect(checkLabel("ТРЕБУЕТСЯ_ЗАКРЕПЛЕНИЕ_ОТ_ОПРОКИДЫВАНИЯ")).not.toBe("проверка правил перевозки");
  });

  it("коды правил применимости и нарушений открытого ПС — словами (v85)", () => {
    // сервер присылает эти коды как имена проверок гейта — на экране они
    // выглядели сырыми («GAP», «УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8»)
    // у открытого ПС груз ограничивают борта, у крытого — стенки: подпись общая
    expect(checkLabel("GAP")).toMatch(/зазоры между грузом и бортами \(стенками\)/);
    expect(checkLabel("CT_HEIGHT")).toMatch(/высота центра тяжести/);
    expect(checkLabel("BOGIE_DIFF")).toMatch(/разность нагрузок на тележки/);
    expect(checkLabel("УСТОЙЧИВОСТЬ_МЕНЕЕ_0_8")).toMatch(/запас поперечной устойчивости/);
    expect(checkLabel("МАССА_НА_ПЛАТФОРМЕ_ПРЕВЫШЕНА")).toMatch(/масса груза на платформе/);
  });

  it("норма наполнения цистерны названа своей нормой, а не общей фразой", () => {
    // v498 сервера: заметка о непроверенной степени наполнения приходит на КАЖДЫЙ
    // план цистерны — строка выходила «проверка правил перевозки» без имени нормы,
    // и оператор не понимал, какую норму сервер не смог применить
    expect(checkLabel("НАПОЛНЕНИЕ_ЦИСТЕРНЫ_НЕ_ПРОВЕРЕНО")).toMatch(/наполнени/i);
    expect(checkLabel("НАПОЛНЕНИЕ_ЦИСТЕРНЫ_НЕ_ПРОВЕРЕНО")).not.toBe("проверка правил перевозки");
  });
});
describe("status.ts — гейты и проверки словами (v76)", () => {
  it("GATE_STATUS_LABEL покрывает все статусы гейта и не равен сырому коду", () => {
    const statuses = ["PASSED", "FAILED", "NOT_CHECKED", "NOT_APPLICABLE"] as const;
    for (const s of statuses) {
      expect(GATE_STATUS_LABEL[s]).toBeTruthy();
      expect(GATE_STATUS_LABEL[s]).not.toBe(s);
    }
    expect(GATE_STATUS_LABEL.PASSED).toBe("пройдена");
    expect(GATE_STATUS_LABEL.FAILED).toBe("не пройдена");
  });

  it("CHECK_STATUS_LABEL: PASSED и OK — «пройдена», FAILED — «не пройдена»", () => {
    expect(CHECK_STATUS_LABEL.PASSED).toBe("пройдена");
    expect(CHECK_STATUS_LABEL.OK).toBe("пройдена");
    expect(CHECK_STATUS_LABEL.FAILED).toBe("не пройдена");
  });

  it("NORMS_STATUS_LABEL не содержит слова «гейт»", () => {
    for (const v of Object.values(NORMS_STATUS_LABEL)) {
      expect(v.toLowerCase()).not.toContain("гейт");
    }
  });
});

describe("словари гейтов (v74)", () => {
  it("названия гейтов — бытовым языком, без слов «гейт»", () => {
    for (const name of Object.values(GATE_NAME)) {
      expect(name).not.toMatch(/гейт/i);
      expect(name.length).toBeGreaterThan(5);
    }
  });

  it("состояния гейтов не повторяют коды сервера", () => {
    for (const [code, label] of Object.entries(GATE_STATUS_LABEL)) {
      expect(label).not.toBe(code);
      expect(label).toBeTruthy();
    }
  });
});

describe("человекочитаемые подписи вместо кодов сервера (v74)", () => {
  it("planSourceLabel: коды источника читаемы, неизвестный код — фразой", () => {
    expect(planSourceLabel("CATALOG")).toBe("типовая схема из каталога");
    expect(planSourceLabel("L1+L2")).toBe("рассчитано решателем с дорешиванием");
    // код вне контракта не показываем сырым: называем состояние,
    // точное значение остаётся в подсказке (planSourceHint)
    expect(planSourceLabel("L9")).toBe("источник не расшифрован");
    expect(planSourceHint("L9")).toContain("код сервера: L9");
    // источник не передан — подсказки нет, чип остаётся без title
    expect(planSourceHint(undefined)).toBeUndefined();
    expect(planSourceHint("")).toBeUndefined();
    expect(planSourceLabel()).toBe("источник не указан");
  });

  it("checkNameText: известная проверка человекочитаема, новая — как есть, пустая — заглушка", () => {
    expect(checkNameText("ct_height_above_rail")).toContain("уровнем головки рельса");
    expect(checkNameText("НОВАЯ_ПРОВЕРКА")).toBe("НОВАЯ_ПРОВЕРКА");
    expect(checkNameText()).toBe("проверка без названия");
  });

  it("v82: статус проверки словом — коды контракта, русский текст сервера и пометки", () => {
    // коды контракта — из словаря
    expect(checkStatusText("PASSED")).toBe("пройдена");
    expect(checkStatusText("NOT_CHECKED")).toBe("не проводилась");
    // русский текст сервера с сокращениями и пометками — человекочитаемой фразой
    expect(checkStatusText("ПРОВЕРЕНО")).toBe("проверена");
    expect(checkStatusText("НЕ ПРИМЕНИМО (ЦМ-943 гл. 11, ADR-018)")).toBe("не применялась");
    expect(checkStatusText("ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА")).toContain("не проведена");
    // статус норм устойчивости (norms/stability.py): условие отчёта ТУ — нужен
    // расчёт устройств с доп. нагрузками. Словарь человеческих подписей покрывает
    // «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА», а этот статус уходил на экран капсом сырым
    expect(checkStatusText("ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ")).toMatch(/расчёт устройств/i);
    expect(checkStatusText("ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ")).not.toBe("ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ");
    // статус вне контракта: машинный код не показываем сырым, русский текст
    // без пометок остаётся как пришёл — факт не выдумываем
    expect(checkStatusText("НОВЫЙ_СТАТУС")).toBe("статус не расшифрован");
    expect(checkStatusText("проверено вручную")).toBe("проверено вручную");
    expect(checkStatusText(undefined)).toBe("статус не передан");
  });

  it("v82: подсказка статуса — только для значений вне словаря", () => {
    // коды контракта словами видны в тексте — в разметку их не дублируем
    expect(checkStatusHint("PASSED")).toBeUndefined();
    expect(checkStatusHint(undefined)).toBeUndefined();
    // точное значение prose-статуса остаётся в подсказке для сверки с сервером
    expect(checkStatusHint("НЕ ПРИМЕНИМО (ЦМ-943 гл. 11, ADR-018)")).toContain("ADR-018");
  });

  it("подписи норм называют причину словами, а не кодом сервера", () => {
    for (const s of ["PASSED", "VIOLATION", "INSUFFICIENT_DATA", "NOT_CHECKED", "ERROR"] as const) {
      expect(NORMS_STATUS_LABEL[s]).not.toBe(s);
      // итог или причина названы словом
      expect(NORMS_STATUS_LABEL[s]).toMatch(
        /пройдена|нарушения|не хватает|не проводилась|ошибка/,
      );
    }
    // нарушение объяснено причиной, а не голым кодом VIOLATION
    expect(NORMS_STATUS_LABEL.VIOLATION).toContain("есть нарушения правил");
  });
});
