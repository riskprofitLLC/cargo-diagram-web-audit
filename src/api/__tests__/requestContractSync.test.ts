// Контракт запроса панели ↔ контракт сервера (schemas/models.py): всё, что
// панель может отправить в /v1/calc, обязано проходить валидацию сервера.
// Иначе форма пропускает заявку, которую сервер отвечает 422, и пользователь
// получает отказ вместо плана. Пределы читаем из схемы сервера (serverSchema).
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { ALL_PRESETS, CARGO_CATEGORIES } from "../cargo";
import { CORE_ORIENTATIONS } from "../../components/reasons";
import { emptyItemFor } from "../../components/RequestForm";
import { validateRequest } from "../../validation";
import type { CalcRequest, CargoItem, WagonInfo } from "../types";
import { fieldBounds, serverKinds, serverOrientations } from "./serverSchema";
import { kindLabel } from "../../scene/geometry";

const COVERED: WagonInfo = {
  wagon_id: "11-217",
  name: "Крытый вагон модели 11-217",
  type: "covered",
  inner: { length: 13844, width: 2764, height: 2737 },
  door: { width: 3794, height: 2343, position: "center_side" },
  payload_t: 68,
};

// платформа сцепа: длинномер в её пределы влезает — проверяем только сцеп
const PLATFORM: WagonInfo = {
  wagon_id: "13-401",
  name: "Платформа модели 13-401",
  type: "open",
  open_kind: "platform",
  inner: { length: 20000, width: 3000 },
  payload_t: 70,
};

/** Категории груза из номенклатуры сервера (её же отдаёт /v1/catalog/cargo). */
function serverCategories(): string[] {
  const doc = JSON.parse(
    readFileSync(join(__dirname, "..", "..", "..", "..", "server", "data", "catalog", "cargo_nomenclature.json"), "utf-8"),
  ) as { categories: { id: string }[] };
  return doc.categories.map((c) => c.id);
}

function box(extra: Partial<CargoItem> = {}): CargoItem {
  return {
    type_id: "box-600x400x400",
    length: 600,
    width: 400,
    height: 400,
    mass: 20,
    quantity: 10,
    stackable: true,
    max_load_on_top: 200,
    kind: "box",
    category: "tarno-shtuchny",
    allowed_orientations: ["xyz", "yxz"],
    ...extra,
  };
}

function req(items: CargoItem[], extra: Partial<CalcRequest> = {}): CalcRequest {
  return { wagon_id: COVERED.wagon_id, goal: "max_fit", time_limit_s: 5, items, ...extra };
}

describe("запрос панели ↔ schemas/models.py", () => {
  const kinds = serverKinds();
  const orientations = serverOrientations();

  it("схема сервера найдена и разобрана", () => {
    expect(kinds.length).toBeGreaterThan(5);
    expect(orientations).toEqual(["xyz", "yxz"]);
    expect(fieldBounds("CargoItem", "length").gt).toBe(0);
    expect(fieldBounds("CargoItem", "quantity").gt).toBe(0);
    expect(fieldBounds("CouplingParams", "wagons")).toEqual({ ge: 1, le: 4 });
    expect(fieldBounds("CouplingParams", "cover_platforms")).toEqual({ ge: 0, le: 4 });
    expect(fieldBounds("CalcRequest", "time_limit_s")).toEqual({ ge: 1, le: 600 });
    expect(fieldBounds("CalcRequest", "wagon_build_year")).toEqual({ ge: 1900, le: 2100 });
  });

  it("формы груза панели — подмножество форм сервера", () => {
    const emitted = new Set<string>();
    for (const p of ALL_PRESETS) emitted.add(p.kind);
    for (const cat of ["tarno-shtuchny", "container", "metal", "liquid", "bulk", "dumpcar"]) {
      emitted.add(emptyItemFor([cat]).kind ?? "");
    }
    emitted.add(emptyItemFor().kind ?? "");
    const foreign = [...emitted].filter((k) => !kinds.includes(k));
    expect(foreign).toEqual([]);
  });

  it("форма предлагает ровно те повороты, которые знает ядро сервера", () => {
    // селектор ориентаций берёт CORE_ORIENTATIONS: список вынесен из формы одним
    // именем, и этот сторож ловит и расширение ядра (поворот не предложен), и
    // молчаливое сужение (панель отсекает поворот, который сервер уже принимает)
    expect([...CORE_ORIENTATIONS]).toEqual(orientations);
  });

  it("категории панели — категории каталога сервера", () => {
    // сырой id категории в выпадающем списке пользователю ничего не говорит
    const serverCats = new Set(serverCategories());
    const missing = CARGO_CATEGORIES.map((c) => c.id).filter((id) => !serverCats.has(id));
    expect(missing, `нет на сервере: ${missing.join(", ")}`).toEqual([]);
  });

  it("каждая форма груза сервера подписана в панели словом", () => {
    // новая форма груза на сервере иначе уходила бы на экран сырым кодом в
    // легенде и подписях мест — тот же класс, что сторож статусов закрывает
    const unlabeled = kinds.filter((k) => kindLabel(k) === k);
    expect(unlabeled).toEqual([]);
  });

  it("пресеты панели разрешают только повороты ядра сервера", () => {
    const bad = ALL_PRESETS.flatMap((p) => p.allowed_orientations.filter((o) => !orientations.includes(o)));
    expect(bad).toEqual([]);
  });

  it("заготовка карточки под любую категорию модели проходит предпроверку и контракт", () => {
    for (const cat of ["tarno-shtuchny", "container", "metal", "coil", "liquid", "bulk", "dumpcar"]) {
      const item = { ...emptyItemFor([cat]), type_id: `груз-${cat}` };
      // форма груза из контракта сервера — иначе /v1/calc ответит 422
      expect(kinds, cat).toContain(item.kind);
      // габариты и масса положительны (Field(gt=0)) — иначе заявка не дойдёт до расчёта
      for (const f of ["length", "width", "height", "mass"] as const) {
        expect(item[f], `${cat}.${f}`).toBeGreaterThan(0);
      }
      // своя же предпроверка такую заявку не блокирует
      const errs = validateRequest(req([item]), COVERED, [cat]);
      expect(errs, cat).toEqual([]);
      // повороты заготовки знает ядро
      for (const o of item.allowed_orientations ?? []) expect(orientations, `${cat}.${o}`).toContain(o);
    }
  });

  it("объёмный груз с нулевыми габаритами не уходит молча: поля названы ошибками", () => {
    // налив/насыпь из живого каталога приходят без LWH и массы — но контракт
    // сервера требует их больше нуля у КАЖДОГО места; молчаливый пропуск давал
    // заявку, которую /v1/calc отвечает пятью ошибками валидации (422)
    for (const cat of ["liquid", "bulk", "dumpcar"]) {
      const item = box({ category: cat, length: 0, width: 0, height: 0, mass: 0 });
      const errs = validateRequest(req([item]), COVERED);
      for (const f of ["length", "width", "height", "mass"]) {
        expect(errs.some((e) => e.field === f), `${cat}.${f}`).toBe(true);
      }
      // причина называет поле и что сделать — не «исправьте ошибки в форме»
      const msg = errs.find((e) => e.field === "length")?.message ?? "";
      expect(msg).toMatch(/больше нуля/);
    }
  });

  it("объёмный груз с положительными габаритами проходит предпроверку целиком", () => {
    for (const cat of ["liquid", "bulk", "dumpcar"]) {
      const item = box({ category: cat });
      const errs = validateRequest(req([item]), COVERED);
      // проверка «влезает в кузов» к объёмному грузу не применяется — предел
      // считает сервер по объёму котла/бункеров; остального нет
      expect(errs.filter((e) => /не влезает/.test(e.message)), cat).toEqual([]);
      expect(errs.filter((e) => e.field && ["length","width","height","mass"].includes(e.field)), cat).toEqual([]);
    }
  });

  it("количество мест — целое число контракта (int gt=0)", () => {
    for (const q of [2.5, -1]) {
      const errs = validateRequest(req([box({ quantity: q })]), COVERED);
      expect(errs.some((e) => e.field === "quantity"), String(q)).toBe(true);
    }
    const noQty = box();
    delete (noQty as { quantity?: number }).quantity;
    expect(validateRequest(req([noQty]), COVERED).some((e) => e.field === "quantity")).toBe(true);
  });

  it("повороты вне xyz/yxz панель отвергает — ядро их не знает (422)", () => {
    for (const o of ["zxy", "yzx", "xzy", "zyx"]) {
      const errs = validateRequest(req([box({ allowed_orientations: [o] })]), COVERED);
      expect(errs.some((e) => e.field === "allowed_orientations"), o).toBe(true);
      const msg = errs.find((e) => e.field === "allowed_orientations")?.message ?? "";
      // сообщение называет и поле, и что оставить
      expect(msg).toMatch(/xyz/);
      expect(msg).toMatch(/yxz/);
    }
    // поддерживаемые повороты предпроверку проходят
    expect(validateRequest(req([box({ allowed_orientations: ["xyz", "yxz"] })]), COVERED)).toEqual([]);
  });

  it("сцеп: число вагонов и платформ прикрытия в пределах контракта", () => {
    const wagons = fieldBounds("CouplingParams", "wagons");
    const cover = fieldBounds("CouplingParams", "cover_platforms");
    const long = box({ kind: "long", category: "long" });
    long.length = PLATFORM.inner.length;
    long.width = PLATFORM.inner.width;
    for (const bad of [wagons.ge! - 1, wagons.le! + 1, 2.5]) {
      const errs = validateRequest(req([long], { coupling: { wagons: bad, support: "two", cover_platforms: 2 } }), PLATFORM);
      expect(errs.some((e) => e.field === "coupling.wagons"), String(bad)).toBe(true);
      const msg = errs.find((e) => e.field === "coupling.wagons")?.message ?? "";
      expect(msg).toMatch(/от 1 до 4/);
    }
    for (const bad of [cover.ge! - 1, cover.le! + 1, 1.5]) {
      const errs = validateRequest(req([long], { coupling: { wagons: 2, support: "two", cover_platforms: bad } }), PLATFORM);
      expect(errs.some((e) => e.field === "coupling.cover_platforms"), String(bad)).toBe(true);
    }
    // контрактные значения предпроверку проходят
    expect(validateRequest(req([long], { coupling: { wagons: 2, support: "two", cover_platforms: 2 } }), PLATFORM)).toEqual([]);
    // сцепа в запросе нет — проверка не применяется
    expect(validateRequest(req([box()]), COVERED).some((e) => e.field?.startsWith("coupling."))).toBe(false);
  });

  it("зазор между вагонами сцепа — целый не меньше нуля (v281)", () => {
    // сервер принимает inter_wagon_gap_mm, панель его молча не отправляла: место
    // над зазором пола не имеет, и норма размещения считает по этому числу
    const gap = fieldBounds("CouplingParams", "inter_wagon_gap_mm");
    expect(gap.ge).toBe(0);
    const long = box({ kind: "long", category: "long" });
    long.length = PLATFORM.inner.length;
    long.width = PLATFORM.inner.width;
    for (const bad of [gap.ge! - 1, 1.5]) {
      const errs = validateRequest(
        req([long], { coupling: { wagons: 2, support: "two", cover_platforms: 2, inter_wagon_gap_mm: bad } }),
        PLATFORM,
      );
      expect(errs.some((e) => e.field === "coupling.inter_wagon_gap_mm"), String(bad)).toBe(true);
      const msg = errs.find((e) => e.field === "coupling.inter_wagon_gap_mm")?.message ?? "";
      expect(msg).toMatch(/не меньше нуля/);
    }
    // ноль — стык в стык, допустим; поле не задано — значение контракта
    expect(
      validateRequest(
        req([long], { coupling: { wagons: 2, support: "two", cover_platforms: 2, inter_wagon_gap_mm: 0 } }),
        PLATFORM,
      ),
    ).toEqual([]);
  });

  it("seed — целое число контракта (int): дробное панель не отправляет", () => {
    for (const seed of [1.5, -0.5]) {
      const errs = validateRequest(req([box()], { seed }), COVERED);
      expect(errs.some((e) => e.field === "seed"), String(seed)).toBe(true);
    }
    expect(validateRequest(req([box()], { seed: 7 }), COVERED).some((e) => e.field === "seed")).toBe(false);
    // поле не задано — значение по умолчанию сервера, ошибки нет
    expect(validateRequest(req([box()]), COVERED).some((e) => e.field === "seed")).toBe(false);
  });
});
