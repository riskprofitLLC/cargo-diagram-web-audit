import { describe, it, expect } from "vitest";
import {
  FAILURE_ACTION,
  FAILURE_TEXT,
  cargoItemLabel,
  UNPLACED_ACTION,
  UNPLACED_TEXT,
  cargoTitle,
  failureAction,
  failureReasonNote,
  failureText,
  failureTextFor,
  loadingReasonText,
  orientationText,
  presetTitlesInText,
  unplacedAction,
  unplacedChip,
  unplacedText,
} from "../reasons";

describe("словарь причин (аудит, пункт 13)", () => {
  it("известный код → человекочитаемый текст", () => {
    expect(failureText("OVERLOAD")).toContain("грузоподъёмность");
    expect(unplacedText("does_not_fit")).toBe("не влезает по габаритам");
  });
  it("неизвестный код отказа — человеческой фразой, не сырым кодом", () => {
    // фолбэк словаря тоже не выводит код: сырой код утекает только через подсказку
    expect(failureText("SOME_NEW_CODE")).not.toContain("SOME_NEW_CODE");
    expect(failureText("OVERLOAD")).toContain("грузоподъёмность");
  });

  it("неизвестный код причины «не вошло» — человеческой фразой, не сырым кодом", () => {
    // сервер присылает и короткие коды, и готовые фразы — оба случая читаемы
    expect(unplacedText("does_not_fit")).toBe("не влезает по габаритам");
    // фраза сервера проходит как есть: «не вместилось» — это уже человеческий текст
    expect(unplacedText("не вместилось")).toBe("не вместилось");
    expect(unplacedChip("не вместилось").title).toBe("не вместилось");
    // незнакомый код — честная фраза, код в подсказке
    const chip = unplacedChip("???");
    expect(chip.text).not.toContain("???");
    expect(chip.title).toBe("???");
  });

  it("служебная пометка «(ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА)» вырезается из фразы (v107)", () => {
    // сервер обогащает человеческую причину пометкой происхождения значения.
    // На экране она — служебный шум: смок терминологии ловит «ТРЕБУЕТСЯ» как
    // утечку. В подсказке сырая фраза остаётся для сверки с сервером
    const reason = "геометрия кузова не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА): размещение отдельных мест в хоппере неприменимо";
    const chip = unplacedChip(reason);
    expect(chip.text).toBe("геометрия кузова не размечена: размещение отдельных мест в хоппере неприменимо");
    expect(chip.text).not.toContain("ТРЕБУЕТСЯ");
    expect(chip.title).toBe(reason);
  });
});

describe("коды ведомости крепления словами (приёмка блока ввода)", () => {
  // приёмный прогон: типовой комплект «Рулоны стали — полувагон» отказывает
  // кодом КРЕПЁЖ_ИЗДЕЛИЯ, а панель показывала «отказ без расшифровки»
  it("КРЕПЁЖ_ИЗДЕЛИЯ назван причиной крепежа, а не отсылкой к разработчикам", () => {
    const text = failureText("КРЕПЁЖ_ИЗДЕЛИЯ");
    expect(text).toContain("крепёжного изделия");
    expect(text).not.toContain("без расшифровки");
    expect(failureAction("КРЕПЁЖ_ИЗДЕЛИЯ")).toContain("таблице 7 главы 1");
  });

  it("остальные коды ведомости из norms/securing.py читаемы", () => {
    expect(failureText("КРЕПЕЖ_НЕДОСТАТОЧНО")).toContain("Крепежа не хватает");
    expect(failureText("КРЕПЕЖ_НЕ_ПОМЕЩАЕТСЯ")).toContain("Упорные бруски");
    expect(failureText("БРУСКОВ_НА_СЕКЦИЮ_БОРТА")).toContain("секцию борта");
    expect(failureText("КУЗОВ_НЕ_ВЫДЕРЖИТ")).toContain("торцевой порожек");
    for (const code of [
      "КРЕПЁЖ_ИЗДЕЛИЯ",
      "КРЕПЕЖ_НЕДОСТАТОЧНО",
      "КРЕПЕЖ_НЕ_ПОМЕЩАЕТСЯ",
      "БРУСКОВ_НА_СЕКЦИЮ_БОРТА",
      "КУЗОВ_НЕ_ВЫДЕРЖИТ",
    ]) {
      expect(failureAction(code).length).toBeGreaterThan(0);
      expect(failureAction(code)).not.toBe(
        "измените комплект груза или параметры расчёта и повторите",
      );
    }
  });
});

describe("отказ по проёму с учётом устройства вагона (v70)", () => {
  it("у крытого вагона совет прежний — уменьшить габарит или повернуть груз", () => {
    expect(failureTextFor("МЕСТО_ЗАБЛОКИРОВАНО", true)).toBe(
      "Место не проходит через дверной проём — уменьшите габарит или поверните груз",
    );
  });

  it("у цистерны и хоппера проёма нет — причина названа честно", () => {
    const text = failureTextFor("МЕСТО_ЗАБЛОКИРОВАНО", false);
    expect(text).toContain("Проёма для грузовых мест у этой модели нет");
    expect(text).not.toContain("уменьшите габарит");
  });

  it("прочие коды от устройства вагона не зависят", () => {
    expect(failureTextFor("OVERLAP", false)).toBe(failureText("OVERLAP"));
  });
});

describe("формулировки без технического жаргона (v74)", () => {
  it("сокращение ЦТ не осталось ни в одной причине", () => {
    const withCt = Object.entries(FAILURE_TEXT)
      .filter(([, text]) => /ЦТ/.test(text))
      .map(([code]) => code);
    expect(withCt, `сокращение ЦТ осталось в: ${withCt.join(", ")}`).toEqual([]);
  });

  it("термины либо заменены бытовым словом, либо пояснены в скобках", () => {
    // распорная рама — с пояснением «брус между бортами»
    const frames = Object.values(FAILURE_TEXT).filter((t) => t.includes("распорная рама"));
    expect(frames.length).toBeGreaterThan(0);
    for (const t of frames) expect(t).toContain("брус между бортами");
    // штабелирование — через «укладка ярусами»
    const stacks = Object.values(FAILURE_TEXT).filter((t) => t.includes("штабелирование"));
    for (const t of stacks) expect(t).toContain("укладка ярусами");
  });

  it("числа и единицы в причинах сохранены — точность не потеряна", () => {
    // зазор без крепления: порог 200 мм с сервера
    expect(FAILURE_TEXT["GAP_TOO_LARGE"]).toContain("200 мм");
    // устойчивость: коэффициент 0,8 из норм, но без слова «спецустройства»
    const stability = Object.values(FAILURE_TEXT).find((t) => t.includes("коэффициент устойчивости"));
    expect(stability).toContain("0,8");
    expect(stability).not.toContain("спецустройства");
  });
});

describe("название типа груза в панелях результатов (v77)", () => {
  it("код пресета из справочника → название, а не идентификатор", () => {
    expect(cargoTitle("box-600x400x400")).toBe("Ящик 600×400×400");
    expect(cargoTitle("cont-20ft-iso")).toBe("Контейнер 20 футов");
  });

  it("своё название груза остаётся как есть", () => {
    expect(cargoTitle("ящик с инструментом")).toBe("ящик с инструментом");
  });
});

describe("положение груза в последовательности погрузки (v77)", () => {
  it("код ориентации — словами, как в форме расчёта", () => {
    expect(orientationText("xyz")).toBe("длина по ходу поезда");
    expect(orientationText("zyx")).toBe("высота по ходу поезда, обратный порядок сторон");
  });

  it("код поворота из ответа сервера («Rotation.XYZ») читается как «xyz»", () => {
    // сервер сериализует Python-enum в строку — живой план присылает «Rotation.XYZ»
    expect(orientationText("Rotation.XYZ")).toBe("длина по ходу поезда");
    expect(orientationText("rotation.yxz")).toBe("ширина по ходу поезда");
  });

  it("неизвестный код ориентации называем состоянием, а не печатаем латиницей", () => {
    expect(orientationText("qwerty")).toBe("поворот не расшифрован");
    expect(orientationText("")).toBe("поворот не указан");
  });
});


describe("подсказки «что изменить» (v80)", () => {
  it("у каждого кода отказа есть непустое действие", () => {
    const missing = Object.keys(FAILURE_TEXT).filter((c) => !FAILURE_ACTION[c]?.trim());
    expect(missing, `без действия: ${missing.join(", ")}`).toEqual([]);
    const bad = Object.entries(FAILURE_ACTION)
      .filter(([, v]) => !v || v.trim() === "")
      .map(([k]) => k);
    expect(bad, `пустые действия: ${bad.join(", ")}`).toEqual([]);
  });

  it("у каждой причины «не вошло» есть непустое действие", () => {
    const missing = Object.keys(UNPLACED_TEXT).filter((r) => !UNPLACED_ACTION[r]?.trim());
    expect(missing, `без действия: ${missing.join(", ")}`).toEqual([]);
  });

  it("failureAction отдаёт действие известного кода", () => {
    expect(failureAction("ПЕРЕГРУЗ_МАССА")).toBe(
      "разделите груз на две партии или выберите вагон грузоподъёмнее",
    );
    expect(failureAction("НЕ_ВМЕЩАЕТСЯ")).toContain("разделите комплект на две партии");
    // дверной проём: повернуть или уменьшить габарит
    expect(failureAction("МЕСТО_ЗАБЛОКИРОВАНО")).toContain("поверните груз");
  });

  it("failureAction для неизвестного кода — честный общий совет без выдумки", () => {
    expect(failureAction("СОВЕРШЕННО_НОВЫЙ_КОД")).toBe(
      "измените комплект груза или параметры расчёта и повторите",
    );
    expect(failureAction("OVERLOAD")).toBe(
      "разделите груз на две партии или выберите вагон грузоподъёмнее",
    );
  });

  it("причина не названа сервером (мультивагон) — честный факт, не «неизвестный код»", () => {
    // /v1/calc/multi отдаёт unplaced без reason: врать про разработчиков и
    // «код в подсказке» нельзя — причины нет вовсе
    for (const r of [undefined, null, "", "   "]) {
      const chip = unplacedChip(r);
      expect(chip.text).toBe("причина не названа сервером");
      expect(chip.title).toBe("");
    }
    expect(unplacedText(undefined)).toBe("причина не названа сервером");
  });

  it("unplacedAction по фразе сервера называет то, что поправить", () => {
    // фразы orchestrator._reason: общий совет «измените комплект» рядом с ними
    // звучал издевательством — пользователь уже знает, что не влезло
    expect(unplacedAction("длинномер длиннее вагона — нужен сцеп (параметр coupling, гл. 10)")).toContain(
      "задайте сцеп",
    );
    expect(
      unplacedAction("контейнеры на полувагонах не поддерживаются (вне волны v2, ЦМ-943 гл. 9) — используйте платформу"),
    ).toContain("выберите платформу");
    expect(
      unplacedAction(
        "геометрия кузова не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА): размещение отдельных мест в хоппере неприменимо",
      ),
    ).toContain("выберите другую модель вагона");
  });

  it("unplacedAction: неразмеченный объём котла цистерны — совет про модель, а не про комплект", () => {
    // причина — пробел данных модели (объём котла не опубликован), а не свойства
    // комплекта: общий совет «измените комплект» уводил пользователя менять груз,
    // хотя помочь могла только другая модель цистерны
    expect(
      unplacedAction("объём котла цистерны не размечен (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА)"),
    ).toContain("выберите другую модель");
  });

  it("unplacedAction отдаёт действие известной причины и общий совет для новой", () => {
    expect(unplacedAction("does_not_fit")).toContain("уменьшите габарит места");
    expect(unplacedAction("door_blocked")).toContain("оставьте проход к двери");
    expect(unplacedAction("stack_limit")).toContain("уменьшите высоту штабеля");
    expect(unplacedAction("новая_причина")).toBe(
      "измените комплект груза или параметры расчёта и повторите",
    );
  });
});

describe("presetTitlesInText — идентификаторы в тексте сервера (v83)", () => {
  it("место из справочника названо названием, сырой код не остаётся", () => {
    const text = presetTitlesInText("места массой более 50 кг: box-600x400x400");
    expect(text).toBe("места массой более 50 кг: Ящик 600×400×400");
    expect(text).not.toContain("box-600x400x400");
  });

  it("место вне зерна клиента названо родом груза, габаритами и массой", () => {
    // сервер номенклатуры шире клиентского справочника — имён он не даёт
    const text = presetTitlesInText("места массой более 50 кг: box-1200x800x800", [
      { type_id: "box-1200x800x800", category: "tarno-shtuchny",
        length: 1200, width: 800, height: 800, mass: 350 },
    ]);
    expect(text).toBe("места массой более 50 кг: Тарно-штучные грузы, 1200×800×800 мм, 350 кг");
    expect(text).not.toContain("box-1200x800x800");
  });

  it("код груза думпкара назван родом из самого кода, а не сырым идентификатором", () => {
    // приёмка зоны «думпкар»: отказ по массе приходит текстом «количество места
    // dump-ore (2) превышает…» — номенклатура сервера шире справочника панели,
    // и род груза называется из префикса кода
    const text = presetTitlesInText("количество места dump-ore (2) превышает грузоподъёмность");
    expect(text).toContain("груз думпкара");
    expect(text).not.toContain("dump-ore");
  });

  it("код без родослова остаётся как пришёл — выдумывать название нельзя", () => {
    // префикс узнаваем («scrap»), а слов для рода в словаре нет — назвать не из
    // чего, сырой код честнее выдумки
    const text = presetTitlesInText("отказ по месту boiler-abc");
    expect(text).toBe("отказ по месту boiler-abc");
  });

  it("текст без идентификаторов не меняется", () => {
    expect(presetTitlesInText("механизированная загрузка не требуется")).toBe(
      "механизированная загрузка не требуется",
    );
  });
});

describe("cargoItemLabel — название типового места (v80)", () => {
  it("место из справочника — названием, без кода типа", () => {
    expect(cargoItemLabel({ type_id: "box-600x400x400" })).toBe("Ящик 600×400×400");
    expect(cargoItemLabel({ type_id: "cont-20ft-iso" })).toBe("Контейнер 20 футов");
  });

  it("место вне справочника — род груза, габариты и масса вместо кода", () => {
    // сервер номенклатуры шире клиентского зеркала: имён он не даёт
    const label = cargoItemLabel({
      type_id: "box-1200x800x800",
      category: "tarno-shtuchny",
      length: 1200,
      width: 800,
      height: 800,
      mass: 350,
    });
    expect(label).toBe("Тарно-штучные грузы, 1200×800×800 мм, 350 кг");
    expect(label).not.toContain("box-1200x800x800");
  });

  it("без габаритов и массы остаётся только род груза", () => {
    expect(cargoItemLabel({ type_id: "sheet-pack", category: "metal" })).toBe("Металлопродукция");
  });

  it("совсем без данных называем груз словом, а не печатаем код", () => {
    // «sheet-pack» вне справочника: род груза вывести не из чего, но и латиницы
    // в подписи не остаётся — точный код остаётся в подсказке строки
    expect(cargoItemLabel({ type_id: "sheet-pack" })).toBe("типовое место без названия");
  });

  it("род груза выводим из самого кода, когда сервер не дал ни имени, ни размеров", () => {
    // номенклатура сервера: наливные и насыпные грузы приходят без габаритов и массы
    expect(cargoItemLabel({ type_id: "tank-diesel" })).toContain("дизельное топливо");
    expect(cargoItemLabel({ type_id: "bulk-coal" })).toContain("уголь");
    expect(cargoItemLabel({ type_id: "dump-overburden" })).toContain("вскрыша");
  });

  it("массу 0 кг не показываем: у контейнера это заполнение, а не груз", () => {
    const label = cargoItemLabel({ type_id: "cont-20ft-tank-iso", length: 6058, width: 2438, height: 2591, mass: 0 });
    expect(label).not.toContain("0 кг");
  });
});

describe("причина погрузки с кодами типов груза", () => {
  it("код пресета — названием из справочника", () => {
    expect(loadingReasonText("места массой более 50 кг: box-600x400x400"))
      .toBe("места массой более 50 кг: Ящик 600×400×400");
  });

  it("код вне справочника — родом груза и габаритами из самого кода", () => {
    // живой ответ сервера: справочник панели мог не успеть за номенклатурой
    expect(loadingReasonText("места массой более 50 кг: box-1200x800x800"))
      .toBe("места массой более 50 кг: box 1200×800×800 мм");
    expect(loadingReasonText("насыпь: bulk-coal")).toContain("уголь");
  });

  it("код без рода и без размеров остаётся как пришёл — выдумывать нечего", () => {
    expect(loadingReasonText("грузы: zzz-qqq")).toBe("грузы: zzz-qqq");
  });
});


describe("причина отказа словами (v298): код говорит ЧТО, reason — ПОЧЕМУ", () => {
  it("фраза сервера проходит как есть, служебная пометка происхождения убрана", () => {
    // сервер назвал настоящую причину: высота проёма модели не размечена —
    // без этого поля оператор видел только «груз не проходит через проём»
    const note = failureReasonNote(
      "высота дверного проёма модели не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА)",
    );
    expect(note).toBe("высота дверного проёма модели не размечена");
    expect(note).not.toContain("ТРЕБУЕТСЯ");
  });

  it("пустое поле и пробелы — null: строку «Причина:» панель не рисует", () => {
    expect(failureReasonNote(undefined)).toBeNull();
    expect(failureReasonNote(null)).toBeNull();
    expect(failureReasonNote("")).toBeNull();
    expect(failureReasonNote("   ")).toBeNull();
  });

  it("обычная причина без пометки остаётся целой", () => {
    expect(failureReasonNote("груз тяжелее допуска платформы")).toBe("груз тяжелее допуска платформы");
  });
});

describe("пробел данных сервера назван причиной, а не молчаливым пропуском (v95)", () => {
  it("ЦТ_ЦИЛИНДРА_НЕ_ИЗМЕРЕН: высота центра тяжести не измерена — причина и что делать", () => {
    // сервер фиксирует неизмеренную высоту центра тяжести цилиндра вместо того,
    // чтобы молча выключить правило «центр тяжести не выше оси цилиндра»
    const text = failureText("ЦТ_ЦИЛИНДРА_НЕ_ИЗМЕРЕН");
    expect(text).toContain("не измерена");
    expect(text).not.toContain("ЦТ_ЦИЛИНДРА_НЕ_ИЗМЕРЕН");
    const action = failureAction("ЦТ_ЦИЛИНДРА_НЕ_ИЗМЕРЕН");
    expect(action).toContain("уточните высоту центра тяжести");
    expect(action).not.toBe(text);
  });

  it("ЦТ_МАШИНЫ_НЕ_ИЗМЕРЕН: неизмеренная высота центра тяжести техники — причина и что делать", () => {
    // тот же пробел данных по технике на колёсном и гусеничном ходу (главы 7 и 8)
    const text = failureText("ЦТ_МАШИНЫ_НЕ_ИЗМЕРЕН");
    expect(text).toContain("не измерена");
    expect(text).not.toContain("ЦТ_МАШИНЫ_НЕ_ИЗМЕРЕН");
    const action = failureAction("ЦТ_МАШИНЫ_НЕ_ИЗМЕРЕН");
    expect(action).toContain("уточните высоту центра тяжести");
    expect(action).not.toBe(text);
  });

  it("ЯРУСОВ_БОЛЕЕ_ДОПУЩЕНО: ярусов больше допуска вагона — причина и что делать", () => {
    // допуск числа ярусов берётся из модели вагона, а не из нормы вообще
    const text = failureText("ЯРУСОВ_БОЛЕЕ_ДОПУЩЕНО");
    expect(text).toContain("Ярусов штабелирования больше допуска");
    expect(text).not.toContain("ЯРУСОВ_БОЛЕЕ_ДОПУЩЕНО");
    const action = failureAction("ЯРУСОВ_БОЛЕЕ_ДОПУЩЕНО");
    expect(action).toContain("уменьшите число ярусов");
    expect(action).not.toBe(text);
  });
});
