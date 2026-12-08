import { describe, it, expect } from "vitest";
import { validateRequest, validateWarnings, itemName, uniqueCopyName } from "../validation";
import type { CalcRequest, WagonInfo } from "../api/types";

const WAGON: WagonInfo = {
  wagon_id: "11-217",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68, tare_t: 24, bogie_wheelbase_mm: 10000,
};

const base = (items: CalcRequest["items"]): CalcRequest => ({
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 5, items,
});

const boxItem = (overrides: Partial<CalcRequest["items"][0]> = {}): CalcRequest["items"][0] => ({
  type_id: "a", length: 600, width: 400, height: 400, mass: 20, quantity: 1, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"],
  ...overrides,
});

describe("itemName — имя позиции в сообщениях", () => {
  it("незаданное имя и пустое поле — «без названия»", () => {
    expect(itemName(undefined, 0)).toBe("без названия");
    expect(itemName("   ", 2)).toBe("без названия");
  });

  it("пресетный идентификатор — номер места; своё название — как есть", () => {
    expect(itemName("box-600x400x400", 0)).toBe("место 1");
    expect(itemName("ящик с инструментом", 4)).toBe("ящик с инструментом");
  });
});

describe("uniqueCopyName — имя копии места без дубля", () => {
  it("свободное имя получает пометку «копия»", () => {
    expect(uniqueCopyName("ящик с инструментом", [])).toBe("ящик с инструментом (копия)");
  });

  it("занятое имя не повторяется: копии нумеруются", () => {
    expect(uniqueCopyName("a", ["a"])).toBe("a (копия)");
    expect(uniqueCopyName("a", ["a", "a (копия)"])).toBe("a (копия 2)");
    expect(uniqueCopyName("a", ["a", "a (копия)", "a (копия 2)"])).toBe("a (копия 3)");
  });

  it("пустое имя копируется как «груз», пробелы не считаются занятыми", () => {
    expect(uniqueCopyName("   ", [])).toBe("груз (копия)");
    expect(uniqueCopyName(" ящик ", ["ящик"])).toBe("ящик (копия)");
  });

  it("комплект с копией проходит валидацию без дубля типа", () => {
    const req = base([boxItem(), boxItem({ type_id: uniqueCopyName("a", ["a"]) })]);
    expect(validateRequest(req, WAGON)).toEqual([]);
  });
});

describe("валидация запроса (аудит, пункт 12)", () => {
  it("сообщения о размерах называют поле, причину и что сделать", () => {
    const r = base([boxItem({ length: 0, width: -5, height: 0, mass: 0, quantity: 0, max_load_on_top: 0 })]);
    const errs = validateRequest(r, WAGON);
    const msg = (f: string) => errs.find((e) => e.field === f)?.message ?? "";
    expect(msg("length")).toBe("Длина места должна быть больше нуля — укажите размер в миллиметрах");
    expect(msg("width")).toBe("Ширина места должна быть больше нуля — укажите размер в миллиметрах");
    expect(msg("height")).toBe("Высота места должна быть больше нуля — укажите размер в миллиметрах");
    expect(msg("mass")).toBe("Масса одной штуки должна быть больше нуля — укажите массу в килограммах");
    // количество — целое по контракту сервера (int gt=0): дробное он не примет
    expect(msg("quantity")).toBe("Количество мест должно быть целым числом больше нуля — укажите, сколько штук грузить");
  });

  it("пустой запрос объясняет, что добавить груз", () => {
    const errs = validateRequest(base([]), WAGON);
    expect(errs[0].message).toMatch(/нет ни одного груза/);
    expect(errs[0].message).toMatch(/добавьте/i);
  });

  it("груз крупнее вагона: сообщение называет поворот, габариты кузова и действие", () => {
    const r = base([boxItem({ length: 20000, width: 400, height: 400, mass: 20, max_load_on_top: 0 })]);
    const msg = validateRequest(r, WAGON).find((e) => e.message.includes("не влезает"))?.message ?? "";
    expect(msg).toContain("не влезает в вагон");
    expect(msg).toMatch(/поворот/);
    expect(msg).toMatch(/13844×2764/); // габариты кузова выбранного вагона
    expect(msg).toMatch(/уменьшите габариты или выберите модель/i);
  });

  it("валидный запрос проходит", () => {
    const r = base([boxItem({ type_id: "a", quantity: 10 })]);
    expect(validateRequest(r, WAGON)).toEqual([]);
  });

  it("Number('')===0 больше не проходит: нулевая длина → ошибка", () => {
    const r = base([boxItem({ length: 0, quantity: 10, max_load_on_top: null })]);
    const errs = validateRequest(r, WAGON);
    expect(errs.some((e) => e.field === "length")).toBe(true);
  });

  it("пустой type_id → ошибка", () => {
    const r = base([boxItem({ type_id: "  ", max_load_on_top: 0 })]);
    expect(validateRequest(r, WAGON).some((e) => e.field === "type_id")).toBe(true);
  });

  it("время на расчёт вне 1..600 → ошибка человеческим текстом", () => {
    const r = base([boxItem({ max_load_on_top: 0 })]);
    const errs = validateRequest({ ...r, time_limit_s: 0 }, WAGON);
    const msg = errs.find((e) => e.field === "time_limit_s")?.message ?? "";
    expect(msg).toContain("время на расчёт");
    expect(msg).not.toContain("time_limit_s");
  });

  it("дубль type_id → ошибка (один тип = один цвет)", () => {
    const r = base([boxItem({ max_load_on_top: 0 }), boxItem({ type_id: "a", max_load_on_top: 0 })]);
    expect(validateRequest(r, WAGON).some((e) => e.message.includes("Дубль"))).toBe(true);
  });

  it("дубль пресетных идентификаторов → позиции названы номерами, без кодов", () => {
    const r = base([
      boxItem({ type_id: "box-600x400x400", max_load_on_top: 0 }),
      boxItem({ type_id: "box-600x400x400", max_load_on_top: 0 }),
    ]);
    const msg = validateRequest(r, WAGON).find((e) => e.message.includes("Дубль"))?.message ?? "";
    // названа дублирующая карточка — ту и нужно объединить
    expect(msg).toContain("«место 2»");
    expect(msg).not.toContain("box-600x400x400");
  });

  it("суммарная масса > грузоподъёмности → ошибка формы", () => {
    const r = base([boxItem({ length: 600, width: 400, height: 400, mass: 1000, quantity: 100, max_load_on_top: 0 })]);
    expect(validateRequest(r, WAGON).some((e) => e.message.includes("грузоподъёмность"))).toBe(true);
  });

  it("груз больше вагона во всех ориентациях → ошибка", () => {
    const r = base([boxItem({ length: 20000, width: 400, height: 400, mass: 20, max_load_on_top: 0 })]);
    expect(validateRequest(r, WAGON).some((e) => e.message.includes("не влезает"))).toBe(true);
  });

  it("поворотом влезает (20000 по высоте вагона 2737? нет) — а 3000×400×400 влезает повернув", () => {
    const r = base([boxItem({ length: 3000, width: 400, height: 400, mass: 20, max_load_on_top: 0 })]);
    expect(validateRequest(r, WAGON).filter((e) => e.message.includes("не влезает"))).toEqual([]);
  });

  it("год постройки вне 1900..2100 → ошибка поля (контракт сервера)", () => {
    const errs = validateRequest(base([boxItem()]), WAGON);
    expect(errs).toEqual([]);
    for (const year of [1899, 2101, 1980.5, Number.NaN]) {
      const bad = validateRequest({ ...base([boxItem()]), wagon_build_year: year }, WAGON);
      expect(bad.some((e) => e.field === "wagon_build_year")).toBe(true);
      expect(bad.find((e) => e.field === "wagon_build_year")?.message).toContain("от 1900 до 2100");
    }
    // год в контракте проходит: он включает проверку срока службы модели
    expect(validateRequest({ ...base([boxItem()]), wagon_build_year: 1985 }, WAGON)).toEqual([]);
  });

  it("год постройки вне опубликованного диапазона выпуска — предупреждение с диапазоном", () => {
    // правило живёт на production_since/until модели: пока normalizeServerModel их
    // не переносил, предупреждение не срабатывало никогда (мёртвый код)
    const wagonWithYears = { ...WAGON, production_since: 1978, production_until: 1985 };
    const warn = validateWarnings({ ...base([boxItem()]), wagon_build_year: 1970 }, wagonWithYears);
    expect(warn.some((w) => w.includes("1970") && w.includes("1978–1985"))).toBe(true);
    // год внутри диапазона предупреждения не даёт
    expect(validateWarnings({ ...base([boxItem()]), wagon_build_year: 1980 }, wagonWithYears)).toEqual([]);
  });

  it("max_load_on_top: null — предупреждение (сервер отдаст NEEDS_DATA), но не ошибка", () => {
    const r = base([boxItem({ max_load_on_top: null })]);
    expect(validateWarnings(r)).toHaveLength(1);
    expect(validateWarnings(r)[0]).toContain("нагрузка сверху");
  });


  it("насыпь без плотности — предупреждение (норма объёма кузова не применится)", () => {
    // v369: оркестратор сервера пропускает место kind=bulk без density_kg_m3 —
    // норма объёма кузова молча не проверяется. Панель обязана назвать это
    const bulk = boxItem({ kind: "bulk", category: "bulk", density_kg_m3: null });
    const warn = validateWarnings(base([bulk]), WAGON);
    expect(warn.some((w) => w.includes("плотность"))).toBe(true);
    // плотность указана — предупреждения нет
    expect(validateWarnings(base([boxItem({ kind: "bulk", category: "bulk", density_kg_m3:  1800 })]), WAGON)).toEqual([]);
  });
  it("цистерна без опубликованного объёма котла — предупреждение до отправки", () => {
    // сервер не считает налив без объёма котла и отказывает уже после расчёта
    // («объём котла цистерны не размечен»): панель называет причину заранее
    const tank: WagonInfo = {
      wagon_id: "13-1163",
      name: "Цистерна модели 13-1163",
      type: "tank",
      inner: { length: 25000, width: 3000, height: 3200 },
      payload_t: 63,
    };
    const liquid = boxItem({ category: "liquid", kind: "box", stackable: false, max_load_on_top:  0 });
    const warn = validateWarnings(base([liquid]), tank);
    expect(warn.some((w) => /объём котла/i.test(w) && /опубликован/.test(w))).toBe(true);
    // модель с опубликованным объёмом предупреждения не даёт
    const withVolume: WagonInfo = { ...tank, tank_volume_m3:  79 };
    expect(validateWarnings(base([liquid]), withVolume)).toEqual([]);
    // груз не наливной к цистерне матрицей не допускается — предупреждения нет
    expect(validateWarnings(base([boxItem()]), tank)).toEqual([]);
    // модель без названия в справочнике называется номером
    const noName: WagonInfo = { ...tank, name: undefined };
    expect(validateWarnings(base([liquid]), noName)[0]).toContain("13-1163 (нефтепродукты, химия)");
  });

  it("указанная нагрузка сверху — предупреждений нет", () => {
    const r = base([boxItem({ max_load_on_top: 200 })]);
    expect(validateWarnings(r)).toEqual([]);
  });
});

describe("матрица «груз→вагон» до запроса (v80)", () => {
  it("род груза вне списка модели — ошибка словами, без кодов категорий и типов", () => {
    // цистерна принимает только наливные: сервер на такую заявку отвечает
    // текстом с внутренними кодами («категория 'tarno-shtuchny' … ['tank']»)
    const r = base([boxItem({ category: "tarno-shtuchny" })]);
    const errs = validateRequest(r, { ...WAGON, name: "Цистерна 15-1755" }, ["liquid"]);
    const msg = errs.find((e) => e.field === "category")?.message ?? "";
    // согласование по числу: грузы не «допускается», а вагон их не принимает
    expect(msg).toContain("вагон «Цистерна 15-1755» не принимает тарно-штучные грузы");
    expect(msg).toContain("матрице «груз → вагон»");
    expect(msg).not.toContain("tarno-shtuchny");
    expect(msg).not.toContain("tank");
  });

  it("допустимый род груза ошибки не даёт", () => {
    const r = base([boxItem({ category: "tarno-shtuchny" })]);
    expect(validateRequest(r, WAGON, ["tarno-shtuchny", "rc"])).toEqual([]);
  });

  it("без списка родов (модель вне каталога) расчёт не блокируем", () => {
    const r = base([boxItem({ category: "tarno-shtuchny" })]);
    expect(validateRequest(r, WAGON)).toEqual([]);
    expect(validateRequest(r, WAGON, [])).toEqual([]);
  });
});
