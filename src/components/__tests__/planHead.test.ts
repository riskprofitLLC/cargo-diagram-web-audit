// Слово о габаритах в подписях видов: у цистерны котло, у хоппера и думпкара кузов.
import { describe, it, expect } from "vitest";
import { floorNoun, hintWithSizeNoun, hintWithoutZeroBoard, sizeNoun, supportPrepositional, unitsHint } from "../planHead";

describe("sizeNoun — слово о габаритах по устройству вагона", () => {
  it("цистерна — котёл: пола в ней нет", () => {
    // подпись стоит на месте слова «пол» («пол 10774×3000 мм»), поэтому слово о
    // котле нужно в именительном падеже: «котло 10774×3000 мм» — не грамотность,
    // а видимая пользователю ошибка в подписи вида
    expect(sizeNoun("tank")).toBe("котёл");
  });

  it("хоппер и думпкар — кузов", () => {
    expect(sizeNoun("hopper")).toBe("кузов");
    expect(sizeNoun("open", "dumpcar")).toBe("кузов");
  });

  it("крытый вагон и открытый ПС с местами остаются с полом", () => {
    expect(sizeNoun("covered")).toBeNull();
    expect(sizeNoun("open", "platform")).toBeNull();
    expect(sizeNoun("open", "gondola")).toBeNull();
    // неизвестный тип ничего не утверждает
    expect(sizeNoun()).toBeNull();
  });
});

describe("floorNoun — слово об опоре в родительном падеже", () => {
  it("цистерна — дно котла: пола в ней нет", () => {
    // колонка последовательности и подпись на бумаге звали опору полом, а панель
    // сама называет её котлом и «пола нет» — блоки одного экрана спорили
    expect(floorNoun("tank")).toBe("дна котла");
  });

  it("хоппер и думпкар — дно кузова", () => {
    expect(floorNoun("hopper")).toBe("дна кузова");
    expect(floorNoun("open", "dumpcar")).toBe("дна кузова");
  });

  it("крытый вагон и открытый ПС с местами остаются с полом", () => {
    expect(floorNoun("covered")).toBe("пола");
    expect(floorNoun("open", "platform")).toBe("пола");
    expect(floorNoun("open", "gondola")).toBe("пола");
    // неизвестный тип ничего не утверждаем
    expect(floorNoun()).toBe("пола");
  });
});

describe("supportPrepositional — слово об опоре в предложном падеже", () => {
  it("цистерна — дне котла, хоппер и думпкар — дне кузова", () => {
    expect(supportPrepositional("tank")).toBe("дне котла");
    expect(supportPrepositional("hopper")).toBe("дне кузова");
    expect(supportPrepositional("open", "dumpcar")).toBe("дне кузова");
  });

  it("крытый вагон и открытый ПС с местами остаются на полу", () => {
    expect(supportPrepositional("covered")).toBe("полу");
    expect(supportPrepositional("open", "platform")).toBe("полу");
    expect(supportPrepositional()).toBe("полу");
  });
});

describe("unitsHint — пояснение единиц с словом о габаритах", () => {
  it("у цистерны полезные длина и ширина принадлежат котлу, не полу", () => {
    // подпись вида называет «котёл 11200×3200 мм», а пояснение единиц тут же
    // звало их полом — два блока одного экрана спорили о части вагона
    const hint = unitsHint("tank");
    expect(hint).toContain("котёл — полезные длина и ширина");
    expect(hint).not.toContain("пол —");
    expect(hint).toContain("миллиметрах");
    expect(hint).toContain("База");
  });

  it("хоппер и думпкар — кузов, крытый и открытый ПС — пол", () => {
    expect(unitsHint("hopper")).toContain("кузов — полезные");
    expect(unitsHint("open", "dumpcar")).toContain("кузов — полезные");
    expect(unitsHint("covered")).toContain("пол — полезные");
    expect(unitsHint("open", "platform")).toContain("пол — полезные");
    // неизвестный тип ничего не утверждает
    expect(unitsHint()).toContain("пол — полезные");
  });
});

describe("hintWithoutZeroBoard — высота борта не опубликована", () => {
  it("«борт 0 мм» заменяется причиной, как в характеристиках модели", () => {
    expect(hintWithoutZeroBoard("пол 21176×2550 мм (длина × ширина) · борт  0 мм · дверного проёма нет")).toBe(
      "пол 21176×2550 мм (длина × ширина) · высота борта не опубликована · дверного проёма нет",
    );
    // подпись 3D-вида та же правка
    expect(hintWithoutZeroBoard("открытая платформа, борт  0 мм — крыши нет")).toBe(
      "открытая платформа, высота борта не опубликована — крыши нет",
    );
  });

  it("опубликованная высота борта остаётся числом", () => {
    const hint = "пол 13300×2770 мм (длина × ширина) · борт  500 мм · дверного проёма нет";
    expect(hintWithoutZeroBoard(hint)).toBe(hint);
  });

  it("подписи без борта не трогаются", () => {
    const hint = "котло 11200×3200 мм (длина × ширина) · дверного проёма нет";
    expect(hintWithoutZeroBoard(hint)).toBe(hint);
  });
});

describe("hintWithSizeNoun — подпись вида с правильным словом", () => {
  it("цистерна: «пол» становится «котёл», остальной текст не тронут", () => {
    expect(hintWithSizeNoun("пол 11200×3200 мм (длина × ширина) · дверного проёма нет", "tank")).toBe(
      "котёл 11200×3200 мм (длина × ширина) · дверного проёма нет",
    );
  });

  it("хоппер и думпкар называют кузов", () => {
    expect(hintWithSizeNoun("пол 10700×3240 мм (длина × ширина)", "hopper")).toMatch(/^кузов /);
    expect(hintWithSizeNoun("пол 12000×3200 мм (длина × ширина)", "open", "dumpcar")).toMatch(/^кузов /);
  });

  it("платформа и полувагон остаются с полом", () => {
    const hint = "пол 13300×2770 мм (длина × ширина) · борт  500 мм";
    expect(hintWithSizeNoun(hint, "open", "platform")).toBe(hint);
    expect(hintWithSizeNoun(hint, "open", "gondola")).toBe(hint);
  });

  it("без типа вагона подпись не меняется", () => {
    const hint = "пол 13844×2764 мм (длина × ширина) · дверь  3794×2343 мм";
    expect(hintWithSizeNoun(hint)).toBe(hint);
  });
});