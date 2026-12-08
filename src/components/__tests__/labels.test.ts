// Общие словари панели (v78): одно и то же называем одинаково на всех экранах.
// Раньше chapterText и статус выпуска копировались по файлам и расходились.
import { describe, it, expect } from "vitest";
import { CALC_SYMBOL_LABEL, CARGO_CATEGORY_LABEL, MULTI_MODE_NOTE, NORMS_DOC_LABEL, OTHER_WAGONS, PRODUCTION_STATUS_LABEL, WAGON_TYPE_HINT, WAGON_TYPE_NAME, calcFormulaText, cargoCategoryLabel, chapterText, doorDimsText, doorPositionLabel, meansNameText, normRefText, normsDocLabel, productionStatusLabel, wagonGroupHint, wagonGroupOptionLabel, wagonKindLabel, wagonModelLabel, wagonRowLabel, wagonTypeHint } from "../labels";

describe("chapterText — общий для норм, статус-бара и карточки модели", () => {
  it("код проверки норм — словами, без аббревиатур", () => {
    expect(chapterText("ГЛАВА_11_ПРОВЕРКА_ГАБАРИТОВ")).toBe("глава 11 — проверка габаритов груза");
    expect(chapterText("ГЛАВА_11_ПРОВЕРКА_ЦТ")).toBe("глава 11 — проверка центра тяжести груза");
    expect(chapterText("ГЛАВА_11_ПРОВЕРКА_ЦТ")).not.toContain("ЦТ");
  });

  it("короткая глава без проверки — просто «глава N»", () => {
    expect(chapterText("ГЛАВА_11")).toBe("глава 11");
  });

  it("глава с пунктом — номер строчными, остаток как пришёл", () => {
    expect(chapterText("ГЛАВА_2 §3.1.1")).toBe("глава 2 §3.1.1");
  });

  it("готовый текст не трогаем", () => {
    expect(chapterText("гл. 11")).toBe("гл. 11");
    expect(chapterText("хопперы")).toBe("хопперы");
    expect(chapterText("§15.1")).toBe("§15.1");
  });
});

describe("статус выпуска модели — один словарь на все панели", () => {
  it("без сокращений: «в произв.» не осталось нигде", () => {
    expect(PRODUCTION_STATUS_LABEL.in_production).toBe("в производстве");
    expect(PRODUCTION_STATUS_LABEL.discontinued).toBe("снят с производства");
    expect(PRODUCTION_STATUS_LABEL.unknown).toBe("нет данных");
    for (const text of Object.values(PRODUCTION_STATUS_LABEL)) {
      expect(text).not.toMatch(/произв\./);
    }
  });

  it("с годом: «в производстве с 1984», «снят с производства в 1991 г.»", () => {
    expect(productionStatusLabel("in_production", 1984)).toBe("в производстве с 1984");
    // второй аргумент — год НАЧАЛА выпуска (production_since): годом снятия его
    // выдавать нельзя, года снятия (production_until) ответы рекомендации и
    // сравнения не несут — прежняя подпись «снят с производства в 1991 г.»
    // называла годом снятия год начала выпуска
    const disc = productionStatusLabel("discontinued", 1991);
    expect(disc).not.toBe("снят с производства в 1991 г.");
    expect(disc).toMatch(/начало выпуска — 1991/);
    expect(productionStatusLabel("in_production")).toBe("в производстве");
    expect(productionStatusLabel("discontinued")).toBe("снят с производства");
    expect(productionStatusLabel()).toBe("нет данных");
  });
});

describe("положение дверного проёма словами", () => {
  it("позиция из модели — фраза, код сервера не показываем", () => {
    expect(doorPositionLabel("center_side")).toBe("посередине длинного борта");
    // позиция вне словаря и отсутствующая — причина, а не сырой код и не молчание
    expect(doorPositionLabel("end_side")).toMatch(/уточните по паспорту/);
    expect(doorPositionLabel()).toMatch(/не опубликовано/);
    expect(doorPositionLabel(null)).toMatch(/не опубликовано/);
  });
});

describe("дверной проём подписью (v141)", () => {
  it("опубликованная высота — парой размеров", () => {
    expect(doorDimsText(3794, 2343)).toBe("3794×2343 мм");
  });

  it("высота не опубликована — причиной, а не «null» или «×0»", () => {
    // паспорт части моделей высоту проёма не публикует (11-287): ноль выглядел
    // бы фактом, null — поломкой
    expect(doorDimsText(2400, null)).toBe("2400 мм, высота не опубликована");
    expect(doorDimsText(2400, undefined)).toBe("2400 мм, высота не опубликована");
  });

  it("проёма нет — так и говорим (открытый ПС, цистерна, хоппер)", () => {
    expect(doorDimsText(0, 2343)).toBe("проёма нет");
    expect(doorDimsText(null, null)).toBe("проёма нет");
  });
});

describe("вид вагона — общий словарь вместо копий по панелям", () => {
  it("тип и уточнение открытого вагона — словами", () => {
    expect(wagonKindLabel("covered")).toBe("крытый");
    expect(wagonKindLabel("tank")).toBe("цистерна");
    expect(wagonKindLabel("open", "platform")).toBe("платформа");
    expect(wagonKindLabel("open", "gondola")).toBe("полувагон");
    expect(wagonKindLabel("open", "dumpcar")).toBe("думпкар");
  });

  it("открытый вагон без уточнения и неизвестный тип — без голых кодов", () => {
    expect(wagonKindLabel("open")).toBe("открытый");
    expect(wagonKindLabel("refrigerated")).toBe("");
    expect(wagonKindLabel()).toBe("");
  });
});

describe("пояснение типа вагона — помощь при выборе", () => {
  it("у каждого типа есть пояснение: чем отличается и для каких грузов", () => {
    for (const key of ["covered", "platform", "gondola", "dumpcar", "tank", "hopper"]) {
      expect(WAGON_TYPE_HINT[key]).toMatch(/[А-Яа-я]{4,}/);
      expect(WAGON_TYPE_HINT[key].length).toBeGreaterThan(30);
    }
    // цистерна и хоппер названы своими словами — без кодов типов
    expect(WAGON_TYPE_HINT.tank).toMatch(/цистерна/i);
    expect(WAGON_TYPE_HINT.hopper).toMatch(/хоппер/i);
  });

  it("у открытого ПС различаем платформу и полувагон", () => {
    expect(wagonTypeHint("open", "platform")).toContain("Платформа");
    expect(wagonTypeHint("open", "gondola")).toContain("Полувагон");
    // без уточнения открытый ПС в форме — платформа
    expect(wagonTypeHint("open")).toContain("Платформа");
  });

  it("неизвестный тип пояснения не выдумывает", () => {
    expect(wagonTypeHint(undefined)).toBeNull();
    expect(wagonTypeHint("other")).toBeNull();
    expect(wagonGroupHint("other")).toBeNull();
  });

  it("группа фильтра «открытый подвижной состав» поясняется как платформы", () => {
    expect(wagonGroupHint("open")).toContain("Платформа");
    expect(wagonGroupHint("covered")).toContain("Крытый вагон");
  });

  it("у каждого типа с пояснением есть название словами", () => {
    // легенда каталога берёт название и пояснение по одному ключу — без расхождения
    expect(Object.keys(WAGON_TYPE_NAME).sort()).toEqual(Object.keys(WAGON_TYPE_HINT).sort());
    for (const [key, name] of Object.entries(WAGON_TYPE_NAME)) {
      expect(name).toMatch(/^[а-яё]+$/);
      expect(WAGON_TYPE_HINT[key]).toBeTruthy();
    }
  });
});

describe("род груза названием, а не кодом категории (v80)", () => {
  it("коды родов груза сервера подписаны словами", () => {
    expect(cargoCategoryLabel("tarno-shtuchny")).toBe("Тарно-штучные грузы");
    expect(cargoCategoryLabel("container_inner")).toBe("Грузы внутри контейнера");
    expect(cargoCategoryLabel("dumpcar")).toBe("Кусковые и сыпучие грузы думпкара");
  });

  it("неизвестный род показываем как пришёл, а не выдумываем название", () => {
    expect(cargoCategoryLabel("novyj-rod")).toBe("novyj-rod");
    expect(cargoCategoryLabel(undefined)).toBe("");
  });

  it("подписи родов не содержат сам код и не пустые", () => {
    for (const [code, text] of Object.entries(CARGO_CATEGORY_LABEL)) {
      expect(text.trim(), code).not.toBe("");
      expect(text.includes(code), code).toBe(false);
    }
  });
});

describe("подпись режима «минимум вагонов» — одна на все экраны (v82)", () => {
  it("формулировка общая и без сокращений", () => {
    expect(MULTI_MODE_NOTE).toContain("минимальное число вагонов");
    expect(MULTI_MODE_NOTE).toContain("глава 10");
    expect(MULTI_MODE_NOTE).not.toMatch(/гл\./);
    expect(MULTI_MODE_NOTE).not.toMatch(/мультивагон/i);
  });
});

describe("подпись модели вагона в панелях: номер и груз в скобках", () => {
  it("подпись короче полного названия: номер и груз", () => {
    expect(wagonModelLabel("11-217", "Крытый вагон 11-217")).toBe("11-217 (ящики, мешки, паллеты)");
  });

  it("без номера подписи нет, неизвестный тип — только номер без скобок", () => {
    expect(wagonModelLabel(null)).toBe("модель не указана");
    expect(wagonModelLabel("99-x")).toBe("99-x");
  });

  it("без названия из ответа — название из справочника панели по ТОЧНОМУ номеру", () => {
    // вариант номера — ДРУГАЯ модель: «13-9004М» и «13-9004» разной
    // грузоподъёмности (40 т против 65 т по сид-файлам сервера), как и
    // «11-К-001»/«11-К001» (63 т против 68 т). Заимствованное имя соседа
    // выдавало одну модель за другую в списке, рекомендации и сравнении
    expect(wagonModelLabel("11-217")).toBe("11-217 (ящики, мешки, паллеты)");
    // модель вне справочника называется своим номером, а не именем соседа
    expect(wagonModelLabel("13-9004М")).toBe("13-9004М");
    expect(wagonRowLabel("13-9004М")).toBe("13-9004М");
  });

  it("modelLabelSameAsCompare: сид-название важнее названия сервера, иначе — как wagonModelLabel", async () => {
    const { modelLabelSameAsCompare } = await import("../labels");
    // сервер назвал «Платформа 13-9004М», а сид знает «13-9004»: это РАЗНЫЕ модели
    // (40 т против 65 т) — берём название сервера, а не имя соседа из сида
    expect(modelLabelSameAsCompare("13-9004М", "Платформа для контейнеров модели 13-9004М")).toBe(
      "13-9004М (контейнеры)",
    );
    // модель вне сида: название сервера, иначе «модель NNN"
    expect(modelLabelSameAsCompare("99-x9", "Вагон для угля модели 99-x9")).toBe("99-x9 (уголь)");
    expect(modelLabelSameAsCompare("99-x9")).toBe("99-x9");
    expect(modelLabelSameAsCompare(null)).toBe("модель не указана");
  });
});

describe("группа вагонов в списках выбора и фильтрах (v82)", () => {
  it("известный тип — из общего словаря групп", () => {
    expect(wagonGroupOptionLabel("covered")).toBe("Крытые вагоны");
    expect(wagonGroupOptionLabel("platform")).toBe("Платформы");
  });

  it("неизвестный код сервера — общим названием, без сырого значения", () => {
    expect(wagonGroupOptionLabel("other")).toBe(OTHER_WAGONS);
    expect(wagonGroupOptionLabel(undefined)).toBe(OTHER_WAGONS);
    expect(wagonGroupOptionLabel("other")).not.toContain("other");
  });
});

describe("нормативная ссылка словами (v82)", () => {
  it("сокращения «гл.» и «п.» расшифровываются при каждом показе", () => {
    expect(normRefText("ЦМ-943 гл. 11 п. 2.8")).toBe("ЦМ-943 глава 11 пункт 2.8");
    expect(normRefText("гл. 11 / гл. 5")).toBe("глава 11 / глава 5");
    expect(normRefText("СМГС Прил. 3 п. 9.6")).toBe("СМГС приложение 3 пункт 9.6");
    expect(normRefText("гл. 5 (открытый ПС)")).toBe("глава 5 (открытый вагон)");
    expect(normRefText("ЦМ-943 гл. 11 пп. 2.1 (плотная укладка), табл. 6–11")).toBe(
      "ЦМ-943 глава 11 пункты 2.1 (плотная укладка), таблица 6–11",
    );
    expect(normRefText("высота ЦТ над УГР")).toBe(
      "высота центр тяжести над уровень головки рельса",
    );
  });

  it("пути модулей и адреса источников не доходят до экрана", () => {
    expect(normRefText('думпкары — нормы массы (norms/bulk.py); род не нормирован ЦМ-943 отдельно')).toBe(
      "думпкары — нормы массы; род не нормирован ЦМ-943 отдельно",
    );
    expect(normRefText('конструкция думпкара (scbist.com, gtk-ltd.com.ua): кузов оборудован упорами')).toBe(
      "конструкция думпкара: кузов оборудован упорами",
    );
    expect(normRefText('ряды по диаметру — norms/coils.py')).toBe('ряды по диаметру');
    expect(normRefText('высота стоек над полом — norms/timber.py')).toBe('высота стоек над полом');
    // v96: путь модуля убран из середины строки — висячее тире перед точкой с
    // запятой не остаётся: «нормы массы —; крепление не требуется» читается
    // как обрыв предложения на экране основания типовой схемы
    // путь модуля внутри скобок: висячее тире перед закрывающей скобкой оставалось
    // на экране основания типовой схемы наливных грузов («степени наполнения — )»)
    expect(
      normRefText('Правила перевозки жидких грузов наливом, п. 3.2.11–3.2.13 (не ЦМ-943; степени наполнения — norms/tanks.py)'),
    ).toBe('Правила перевозки жидких грузов наливом, пункт 3.2.11–3.2.13 (не ЦМ-943; степени наполнения)');
    expect(normRefText('нормы массы — norms/bulk.py; крепление не требуется')).toBe(
      'нормы массы; крепление не требуется',
    );
  });

  it("метки происхождения значений и код «ТРЕБУЕТСЯ» не показываются как есть", () => {
    expect(normRefText('насыпные — только вагоны-хопперы; плотности — РЕШЕНИЕ ВЛАВЕЛЬЦА')).toContain(
      'не норматив',
    );
    expect(normRefText('насыпные — только вагоны-хопперы; плотности — РЕШЕНИЕ ВЛАВЕЛЬЦА')).not.toMatch(
      /РЕШЕНИЕ ВЛАВЕЛЬЦА/,
    );
    expect(normRefText('в открытых таблицах не нормирована — ТРЕБУЕТСЯ')).toBe(
      'в открытых таблицах не нормирована',
    );
    // неизвестный раздел правил — пусто, панель ставит прочерк
    expect(normRefText('ТРЕБУЕТСЯ')).toBe('');
    expect(normRefText(undefined)).toBe('');
  });

  it("коды глав ГЛАВА_* идут через chapterText", () => {
    expect(normRefText('ГЛАВА_11_ПРОВЕРКА_ЦТ')).toBe('глава 11 — проверка центра тяжести груза');
    expect(normRefText('ГЛАВА_2 §3.1.1')).toBe('глава 2 §3.1.1');
  });

  it("символ пункта §, «пп.» и «табл.» расшифровываются словом (v84)", () => {
    // сервер ссылается и сокращениями, и символом пункта — на экран они не попадают
    expect(normRefText('§15.1')).toBe('пункт 15.1');
    expect(normRefText('ЦМ-943 гл. 2 п. 3.1.1 (§3.1.1)')).toBe('ЦМ-943 глава 2 пункт 3.1.1 (пункт 3.1.1)');
    // множественное число не схлопывается в «пункт»
    expect(normRefText('ЦМ-943 гл. 11 пп. 2.1 (плотная укладка)')).toBe(
      'ЦМ-943 глава 11 пункты 2.1 (плотная укладка)',
    );
    expect(normRefText('гл. 1 табл. 5–11 (крепёж)')).toBe('глава 1 таблица 5–11 (крепёж)');
    for (const raw of ['§15.1', 'гл. 2 §3.1.1', 'ЦМ-943 гл. 5 пп. 11–12', 'гл. 1 табл. 5–11']) {
      const text = normRefText(raw);
      expect(text).not.toMatch(/§/);
      expect(text).not.toMatch(/гл\./);
      expect(text).not.toMatch(/\bпп?\./);
      expect(text).not.toMatch(/табл\./);
    }
  });
});

describe("формула следа расчёта словами (v84)", () => {
  it("обозначение величины раскрыто, сокращения ссылки тоже", () => {
    // сервер присылает «l_c = интерполяция табл. 10 (п. 6.3.4)» — символ и
    // сокращения на экран не попадают
    expect(calcFormulaText('l_c = интерполяция табл. 10 (п. 6.3.4)')).toBe(
      'допустимое продольное смещение центра тяжести: интерполяция таблица 10 (пункт 6.3.4)',
    );
    expect(calcFormulaText('b_c = интерполяция табл. 11 по массе и высоте ЦТ (п. 6.3.4)')).toBe(
      'допустимое поперечное смещение центра тяжести: интерполяция таблица 11 по массе и высоте центр тяжести (пункт 6.3.4)',
    );
    for (const raw of ['l_c = интерполяция табл. 10', 'b_c = ряд по диаметру']) {
      const text = calcFormulaText(raw);
      expect(text).not.toMatch(/\b[a-z][a-z0-9]*_[a-z0-9]+\b/);
      expect(text).not.toMatch(/табл\.|гл\.|\bп\./);
    }
  });

  it("неизвестное обозначение не показываем — описание говорит само", () => {
    expect(calcFormulaText('x_q = свой ряд сервера')).toBe('свой ряд сервера');
    // формула без обозначения величины остаётся как есть
    expect(calcFormulaText('интерполяция таблица 10')).toBe('интерполяция таблица 10');
    // пустая строка и отсутствие значения — пусто, панель ставит прочерк
    expect(calcFormulaText('')).toBe('');
    expect(calcFormulaText(undefined)).toBe('');
    // словарь обозначений не пустой и без сырых ключей на виду
    for (const [sym, text] of Object.entries(CALC_SYMBOL_LABEL)) {
      expect(sym).toMatch(/^[a-z]_[a-z]$/);
      expect(text.trim()).not.toBe('');
      expect(text).not.toContain(sym);
    }
  });
});

describe("название средства крепления словами (v84)", () => {
  it("имя с пометкой ссылки — сокращения расшифрованы", () => {
    // ведомость получает от сервера имена вида «схема шпал (гл. 2 §3.1.1)» —
    // раньше такая строка попадала на экран как есть
    expect(meansNameText('схема шпал (гл. 2 §3.1.1)')).toBe('схема шпал (глава 2 пункт 3.1.1)');
    expect(meansNameText('распорная рама')).toBe('распорная рама');
    for (const raw of ['схема шпал (гл. 2 §3.1.1)', 'упорные бруски']) {
      const text = meansNameText(raw);
      expect(text).not.toMatch(/§/);
      expect(text).not.toMatch(/гл\./);
    }
  });

  it("безымянное средство названо родом, а не пустой строкой", () => {
    // сервер мог прислать только служебную пометку — печатать её нельзя
    expect(meansNameText(undefined)).toBe('средство крепления');
    expect(meansNameText(null)).toBe('средство крепления');
    expect(meansNameText('')).toBe('средство крепления');
    expect(meansNameText('ТРЕБУЕТСЯ')).toBe('средство крепления');
  });
});

describe("названия нормативных документов вместо имён файлов (v82)", () => {
  it("файлы данных сервера подписаны документами", () => {
    expect(normsDocLabel('tu_cm943.json')).toContain('ТУ ЦМ-943');
    expect(normsDocLabel('open_ps_sources.json')).toContain('Реестр первоисточников');
    for (const [file, text] of Object.entries(NORMS_DOC_LABEL)) {
      expect(text.includes(file), file).toBe(false);
      expect(text.trim(), file).not.toBe('');
    }
  });

  it("файл вне словаря показываем как пришёл", () => {
    expect(normsDocLabel('novyj-dokument.json')).toBe('novyj-dokument.json');
  });
});
