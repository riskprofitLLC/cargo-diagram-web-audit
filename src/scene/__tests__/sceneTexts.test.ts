// Дружелюбные тексты сцены (v75): легенда цветов словами, названия вместо
// кодов, aria-подпись канваса и оповещение о выбранном месте.
import { describe, it, expect } from "vitest";
import {
  wagonGeom, sceneHint, planHint, kindLabel, typeLabel,
  LEGEND_NOTE, sceneAriaLabel, sceneControlsHelp, highlightAnnouncement,
} from "../geometry";
import type { WagonInfo } from "../../api/types";

const WAGON: WagonInfo = {
  wagon_id: "11-217", name: "Крытый вагон модели 11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68,
};

describe("kindLabel: внутренние коды формы — человеческие названия", () => {
  it("все известные коды имеют названия", () => {
    expect(kindLabel("box")).toBe("ящик");
    expect(kindLabel("container")).toBe("контейнер");
    expect(kindLabel("timber")).toBe("лесоматериалы");
    expect(kindLabel("coil")).toBe("рулон стали");
    expect(kindLabel("wheeled")).toBe("техника на колёсах");
    expect(kindLabel("rc")).toBe("железобетонное изделие");
    expect(kindLabel("sleeper")).toBe("шпалы");
  });

  it("неизвестный код и null возвращаются как есть / null", () => {
    expect(kindLabel("что-то-новое")).toBe("что-то-новое");
    expect(kindLabel(null)).toBeNull();
    expect(kindLabel(undefined)).toBeNull();
  });
});

describe("typeLabel: подпись типоразмера легенды без жаргона", () => {
  it("контейнер подписан словом «контейнер», а не кодом", () => {
    expect(typeLabel({ type_id: "cont-1", kind: "container", length: 6058, width: 2438, height: 2591 }))
      .toBe("контейнер, 6058×2438×2591 мм");
    // код типа с cont тоже распознаётся как контейнер
    expect(typeLabel({ type_id: "cont-20ft" })).toBe("контейнер");
  });

  it("ящик с габаритами из плана — «ящик, Д×Ш×В мм»", () => {
    expect(typeLabel({ type_id: "box-600x400x400", kind: "box", length: 600, width: 400, height: 400 }))
      .toBe("ящик, 600×400×400 мм");
  });

  it("контейнер без словаря кодов узнаётся по признаку контейнера", () => {
    // код вне словаря («container-x»), но место — контейнер: род называем по
    // признаку, а не оставляем подпись пустой
    expect(typeLabel({ type_id: "container-x", kind: null, length: 6058, width: 2438, height: 2591 }))
      .toBe("контейнер, 6058×2438×2591 мм");
  });

  it("груз думкара назван родом из кода типа, а не «ящиком» формы", () => {
    // приёмка зоны «думпкар», третий круг: контракт сервера отдаёт объёмным
    // грузам kind="box", и сцена с легендой называли камень думкара «ящиком» —
    // на одном экране последовательность говорила «груз думпкара, камень…»
    const label = typeLabel({
      type_id: "dump-rock-chunks",
      kind: "box",
      length: 3000,
      width: 3000,
      height: 1300,
    });
    expect(label).toContain("груз думпкара");
    expect(label).toContain("3000×3000×1300 мм");
    expect(label).not.toContain("ящик");
    // насыпной груз хоппера — тем же правилом
    expect(typeLabel({ type_id: "bulk-coal", kind: "bulk", length: 1000, width: 1000, height: 1000 }))
      .toContain("насыпной груз");
  });

  it("код контейнера без формы назван контейнером", () => {
    // род берём из самого кода: «контейнер-1» без kind — форма контракта не
    // передана, но слово о грузе сказать нужно, и оно есть в самом коде
    expect(typeLabel({ type_id: "контейнер-1" })).toBe("контейнер");
  });

  it("без kind и габаритов — исходный type_id (данные не выдумываем)", () => {
    expect(typeLabel({ type_id: "pallet-eur" })).toBe("pallet-eur");
    expect(typeLabel({ type_id: "box-x", kind: "box" })).toBe("ящик");
    // неполные габариты не печатаем
    expect(typeLabel({ type_id: "box-x", kind: "box", length: 600 })).toBe("ящик");
  });
});

describe("sceneControlsHelp — управление сценой и слово об опоре", () => {
  it("у цистерны нижний ярус стоит на дне котла, а не на полу", () => {
    // подсказка под 3D-видом звала опору полом, а характеристики той же модели —
    // котлом и «пола нет»: два блока одного экрана спорили о части вагона
    const help = sceneControlsHelp("tank");
    expect(help).toContain("на дне котла");
    expect(help).not.toContain("на полу");
  });

  it("хоппер и думпкар — дно кузова, крытый и открытый ПС — пол", () => {
    expect(sceneControlsHelp("hopper")).toContain("на дне кузова");
    expect(sceneControlsHelp("open", "dumpcar")).toContain("на дне кузова");
    expect(sceneControlsHelp("covered")).toContain("на полу");
    expect(sceneControlsHelp("open", "platform")).toContain("на полу");
    // неизвестный тип ничего не утверждает
    expect(sceneControlsHelp()).toContain("на полу");
  });

  it("остальной текст подсказки не меняется", () => {
    const help = sceneControlsHelp("tank");
    expect(help).toContain("поворот");
    expect(help).toContain("колесо мыши");
    expect(help).toContain("жёлтой рамкой");
  });
});

describe("LEGEND_NOTE: цвета и управление объяснены словами", () => {
  it("легенда объясняет цвета: один тип — один цвет, контейнер коричневый, рамка — выбор", () => {
    expect(LEGEND_NOTE).toContain("Один тип груза — один цвет");
    expect(LEGEND_NOTE).toContain("коричневые");
    expect(LEGEND_NOTE).toContain("Жёлтая рамка");
  });

  it("подсказка объясняет поворот, приближение, выбор места и ярусы", () => {
    // без рода вагона — общий текст с полом: крытый вагон и платформа
    const help = sceneControlsHelp();
    expect(help).toContain("поворот");
    expect(help).toContain("колесо мыши");
    expect(help).toContain("жёлтой рамкой");
    expect(help).toContain("ярус");
  });
});

describe("sceneAriaLabel: подпись канваса с моделью, габаритами и числом мест", () => {
  const g = wagonGeom(WAGON);

  it("полная подпись: модель, длина × ширина с пояснениями, подсказка, число мест", () => {
    expect(sceneAriaLabel(WAGON, g, 2)).toBe(
      "Объёмная схема: 11-217 (ящики, мешки, паллеты). " +
      "Пол вагона: длина 13844 мм, ширина 2764 мм. " +
      "Дверь посередине длинного борта. Размещено мест: 2.");
  });

  it("без названия модели — её идентификатор; подсказка с заглавной", () => {
    const noName = { ...WAGON, name: undefined };
    expect(sceneAriaLabel(noName, g, 0)).toMatch(/^Объёмная схема: 11-217 \(ящики, мешки, паллеты\)\. /);
    expect(sceneAriaLabel(noName, g, 0)).toContain("Размещено мест: 0.");
  });

  it("цистерна: подпись называет котёл, а не «пол» — пола в цистерне нет", () => {
    // подпись канваса для скринридера повторяла «Пол вагона» у цистерны и хоппера,
    // хотя пола там нет: та же ошибка, что чинили в подписях видов (котло/кузов)
    const tank: WagonInfo = {
      wagon_id: "15-1755", name: "Цистерна модели 15-1755", type: "tank",
      inner: { length: 10774, width: 3000, height: 3000 }, payload_t: 68,
    };
    const label = sceneAriaLabel(tank, wagonGeom(tank), 3);
    expect(label).toContain("Котёл");
    expect(label).not.toContain("Пол вагона");
    const hopper: WagonInfo = {
      wagon_id: "19-752", name: "Вагон-хоппер модели 19-752", type: "hopper",
      inner: { length: 11920, width: 3278 }, payload_t: 71,
    };
    const hLabel = sceneAriaLabel(hopper, wagonGeom(hopper), 2);
    expect(hLabel).toContain("Кузов");
    expect(hLabel).not.toContain("Пол вагона");
  });

  it("открытый ПС: в подписи объясняется борт и отсутствие крыши", () => {
    const platform: WagonInfo = {
      wagon_id: "13-401", name: "Платформа модели 13-401", type: "open",
      inner: { length: 13300, width: 2770 }, board_height_mm: 500, payload_t: 70,
    };
    const label = sceneAriaLabel(platform, wagonGeom(platform), 5);
    expect(label).toContain("Открытая платформа, борт 500 мм — крыши нет");
    expect(label).toContain("Размещено мест: 5.");
  });
});

describe("highlightAnnouncement: озвучка выбранного места", () => {
  const items = [
    { type_id: "box-600x400x400", kind: "box", index: 1, x: 0, y: 0, z: 0, length: 600, width: 400, height: 400 },
    { type_id: "cont-1", kind: "container", index: 2, x: 1000, y: 0, z: 0, length: 6058, width: 2438, height: 2591 },
  ];

  it("выбранное место: номер из общего числа и человеческое название", () => {
    expect(highlightAnnouncement(1, items)).toBe("Выбрано место 1 из 2: ящик, 600×400×400 мм");
    expect(highlightAnnouncement(2, items)).toBe("Выбрано место 2 из 2: контейнер, 6058×2438×2591 мм");
  });

  it("без выбора или чужой номер — пусто, aria-live молчит", () => {
    expect(highlightAnnouncement(null, items)).toBe("");
    expect(highlightAnnouncement(undefined, items)).toBe("");
    expect(highlightAnnouncement(999, items)).toBe("");
  });
});

describe("подсказки шапок (v75): без жаргона и с пояснениями", () => {
  it("sceneHint для крытого вагона говорит о двери словами", () => {
    expect(sceneHint(wagonGeom(WAGON))).toBe("дверь посередине длинного борта");
  });

  it("planHint объясняет, что есть длина и ширина пола", () => {
    expect(planHint(wagonGeom(WAGON))).toContain("пол 13844×2764 мм (длина × ширина)");
  });
});
