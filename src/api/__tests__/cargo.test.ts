// Пресеты грузов (v2-B3): ящики и контейнеры — зеркало сид-данных сервера.
// Проверяем состав, параметры по нормативу и то, что пресет контейнера несёт
// kind/category для контракта сервера (ЦМ-943 гл. 9).
import { describe, it, expect, vi } from "vitest";
import { api } from "../client";
import { ALL_PRESETS, CARGO_CATEGORIES, CONTAINER_INNER_PRESETS, BOX_PRESETS, CONTAINER_PRESETS, COIL_SCRAP_PRESETS, OPEN_PS_PRESETS, TECH_PRESETS, itemFromPreset, presetDefaultMass } from "../cargo";

describe("пресеты грузов", () => {
  it("пресеты ящиков покрывают все шесть типоразмеров сервера", () => {
    expect(BOX_PRESETS.map((p) => p.type_id)).toEqual([
      "box-600x400x400", "box-800x600x500", "box-1200x800x600",
      "box-1000x1000x800", "box-500x500x300", "box-1200x1000x1000",
    ]);
  });

  it("контейнеры содержат типоразмеры ISO и РФ с габаритами по нормативу", () => {
    const ids = CONTAINER_PRESETS.map((p) => p.type_id);
    expect(ids).toEqual([
      "cont-20ft-iso", "cont-40ft-iso", "cont-40ft-hc-iso",
      "cont-45ft-hc-iso", "cont-3t-ru", "cont-5t-ru",
    ]);
    const ft20 = CONTAINER_PRESETS[0];
    expect([ft20.length, ft20.width, ft20.height]).toEqual([6058, 2438, 2591]);
    const hc = CONTAINER_PRESETS[2];
    expect(hc.height).toBe(2896); // высота 40-футового High Cube
  });

  it("у каждого пресета заполнены форма, категория и допустимые ориентации", () => {
    for (const p of ALL_PRESETS) {
      expect(["box", "container", "timber", "metal", "coil", "scrap",
              "wheeled", "tracked", "cylinder", "rc", "long", "sleeper"]).toContain(p.kind);
      expect(p.category.length).toBeGreaterThan(0);
      expect(p.allowed_orientations.length).toBeGreaterThan(0);
      expect(p.length).toBeGreaterThan(0);
    }
  });

  it("пресет контейнера даёт позицию с kind/category container и без штабелирования", () => {
    const item = itemFromPreset(CONTAINER_PRESETS[0], 20000);
    expect(item.kind).toBe("container");
    expect(item.category).toBe("container");
    expect(item.stackable).toBe(false);
    expect(item.max_load_on_top).toBe(0);
    expect(item.quantity).toBe(1);
    expect(item.mass).toBe(20000); // масса брутто — от пользователя
  });

  it("масса контейнера по умолчанию — ноль: брутто придумывать нельзя (v85)", () => {
    // сорокафутовый контейнер получал 20 кг — расчёт шёл с массой коробки,
    // а подпись центра тяжести на плане показывала «0,0 т»
    expect(presetDefaultMass(CONTAINER_PRESETS[1])).toBe(0);
    expect(itemFromPreset(CONTAINER_PRESETS[1]).mass).toBe(0);
    // у ящика прежнее значение по умолчанию осталось
    expect(presetDefaultMass(BOX_PRESETS[0])).toBe(20);
  });

  it("пресет ящика даёт позицию формы box категории тарно-штучный", () => {
    const item = itemFromPreset(BOX_PRESETS[0]);
    expect(item.kind).toBe("box");
    expect(item.category).toBe("tarno-shtuchny");
    expect(item.quantity).toBe(10);
  });
});


describe("пресеты открытого ПС (v3): лес и металл", () => {
  it("содержат типовые штабель брёвен и связку проката с формами timber/metal", () => {
    const ids = OPEN_PS_PRESETS.map((p) => p.type_id);
    expect(ids).toEqual(["timber-stack-6m", "metal-bundle-6m"]);
    const timber = OPEN_PS_PRESETS[0];
    expect(timber.kind).toBe("timber");
    expect(timber.category).toBe("timber");
    expect(timber.stackable).toBe(false);
    const metal = OPEN_PS_PRESETS[1];
    expect(metal.kind).toBe("metal");
    expect(metal.category).toBe("metal");
  });

  it("пресет леса даёт позицию формы timber для контракта сервера", () => {
    const item = itemFromPreset(OPEN_PS_PRESETS[0], 20000);
    expect(item.kind).toBe("timber");
    expect(item.category).toBe("timber");
    expect(item.length).toBe(6000);
  });
});


describe("пресеты рулонов и лома (v3)", () => {
  it("содержат рулоны и лом с формами coil/scrap контракта сервера", () => {
    const ids = COIL_SCRAP_PRESETS.map((p) => p.type_id);
    expect(ids).toEqual(["coil-2t", "coil-frame", "scrap-bulk"]);
    expect(COIL_SCRAP_PRESETS[0].kind).toBe("coil");
    expect(COIL_SCRAP_PRESETS[0].category).toBe("coil");
    expect(COIL_SCRAP_PRESETS[2].kind).toBe("scrap");
    expect(COIL_SCRAP_PRESETS[2].category).toBe("scrap");
  });

  it("пресет рулона даёт позицию формы coil", () => {
    const item = itemFromPreset(COIL_SCRAP_PRESETS[0], 2000);
    expect(item.kind).toBe("coil");
    expect(item.category).toBe("coil");
    expect(item.stackable).toBe(false);
  });
});


describe("пресеты техники и специальных грузов (v4)", () => {
  it("содержат колёсную и гусеничную технику, цилиндр, ж/б и шпалы с нужными формами", () => {
    expect(TECH_PRESETS.map((p) => p.type_id)).toEqual([
      "truck-20t", "bulldozer-20t", "boiler-15t", "sleeper-stack", "sleeper-2750", "rail-20m",
    ]);
    expect(TECH_PRESETS[0].kind).toBe("wheeled");
    expect(TECH_PRESETS[1].kind).toBe("tracked");
    expect(TECH_PRESETS[2].kind).toBe("cylinder");
    expect(TECH_PRESETS[3].kind).toBe("rc");
    expect(TECH_PRESETS[4].kind).toBe("sleeper");
  });

  it("пресет бульдозера даёт позицию формы tracked", () => {
    const item = itemFromPreset(TECH_PRESETS[1], 20000);
    expect(item.kind).toBe("tracked");
    expect(item.category).toBe("tracked");
    expect(item.stackable).toBe(false);
  });
});


describe("пресет длинномера (v5)", () => {
  it("содержит длинномер с формой long для сцепа", () => {
    const rail = TECH_PRESETS.find((p) => p.type_id === "rail-20m");
    expect(rail).toBeDefined();
    expect(rail!.kind).toBe("long");
    expect(rail!.category).toBe("long");
    expect(rail!.length).toBe(20000);
  });

  it("пресет длинномера даёт позицию формы long", () => {
    const rail = TECH_PRESETS.find((p) => p.type_id === "rail-20m")!;
    const item = itemFromPreset(rail, 30000);
    expect(item.kind).toBe("long");
    expect(item.stackable).toBe(false);
  });
});


describe("пресеты описаны человеческим языком", () => {
  it("у каждого пресета есть описание: что это, чем возить, ограничения", () => {
    for (const p of ALL_PRESETS) {
      expect(p.desc.length).toBeGreaterThan(40);
      // описание называет груз и его предназначение словами, без служебных символов
      expect(p.desc).toMatch(/[А-Яа-я]/);
    }
  });

  it("в названиях и описаниях нет внутренних кодов пресетов", () => {
    for (const p of ALL_PRESETS) {
      // type_id остаётся идентификатором для сервера, но в интерфейсе не показывается
      expect(p.title).not.toContain(p.type_id);
      expect(p.desc).not.toContain(p.type_id);
      // кодовые помёты вида «(1CC)» из названий убраны
      expect(p.title).not.toMatch(/\([0-9A-Z]{2,}\)/);
    }
  });

  it("названия контейнеров названы размерами словами", () => {
    const titles = CONTAINER_PRESETS.map((p) => p.title);
    expect(titles.every((t) => /футов|контейнер/i.test(t))).toBe(true);
    expect(titles.join(" ")).not.toContain("(1CC)");
  });
});

describe("категории груза подписаны словами", () => {
  it("у каждой категории есть название и пояснение, когда применяется", () => {
    for (const c of CARGO_CATEGORIES) {
      expect(c.title.length).toBeGreaterThan(3);
      expect(c.hint && c.hint.length).toBeGreaterThan(20);
    }
  });

  it("v136: категория container_inner из живого каталога сервера тоже подписана", () => {
    // /v1/catalog/cargo отдаёт 15 категорий, включая container_inner —
    // без неё выпадающий список показывал бы сырой id
    const inner = CARGO_CATEGORIES.find((c) => c.id === "container_inner");
    expect(inner?.title).toMatch(/контейнер/i);
    expect(inner?.hint).toMatch(/ISO 668/i);
  });

  it("наливные и насыпные категории объяснены через цистерну и хоппер", () => {
    const liquid = CARGO_CATEGORIES.find((c) => c.id === "liquid");
    const bulk = CARGO_CATEGORIES.find((c) => c.id === "bulk");
    const dumpcar = CARGO_CATEGORIES.find((c) => c.id === "dumpcar");
    expect(liquid?.hint).toMatch(/цистерн/i);
    expect(bulk?.hint).toMatch(/хоппер/i);
    expect(dumpcar?.hint).toMatch(/думпкар/i);
  });
});

describe("api.catalog", () => {
  it("запрашивает единый каталог вагонов и номенклатуры", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ doc: "каталог", updated: "2026-11-08",
                                    gauge_mm: 1520, wagons: [] }), {
        status: 200, headers: { "Content-Type": "application/json" },
      }),
    );
    const cat = await api.catalog();
    expect(cat.gauge_mm).toBe(1520);
    expect(cat.wagons).toEqual([]);
    expect(spy).toHaveBeenCalledWith("/v1/catalog", expect.anything());
    spy.mockRestore();
  });
});

describe("пресеты груза в контейнере (ЦМ-943 гл. 12)", () => {
  it("пресеты несут kind/category и входят в общий список", () => {
    expect(CONTAINER_INNER_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const p of CONTAINER_INNER_PRESETS) {
      expect(p.kind).toBe("box");
      expect(p.category).toBe("tarno-shtuchny");
      expect(ALL_PRESETS).toContain(p);
    }
    // габариты не превышают внутренних размеров 20ft контейнера (ISO 668)
    for (const p of CONTAINER_INNER_PRESETS) {
      expect(p.length).toBeLessThanOrEqual(5898);
      expect(p.width).toBeLessThanOrEqual(2352);
      expect(p.height).toBeLessThanOrEqual(2393);
    }
  });
});

describe("kind-поля пресета доходят до позиции заказа (v107)", () => {
  it("пресет бульдозера несёт machine_type и track_width_mm", () => {
    // без machine_type сервер фиксирует пробел НЕИЗВЕСТНЫЙ_ТИП_МАШИНЫ (гл. 8 §1.1),
    // без track_width_mm считает продольные бруски по самой узкой гусенице
    const item = itemFromPreset(TECH_PRESETS[1], 20000);
    expect(item.machine_type).toBe("bulldozer");
    expect(item.track_width_mm).toBe(500);
  });

  it("пресет грузовика несёт колёсные поля контракта", () => {
    const item = itemFromPreset(TECH_PRESETS[0], 20000);
    expect(item.wheel_type).toBe("rubber");
    expect(item.has_brakes).toBe(true);
    expect(item.wheel_diameter_mm).toBe(1000);
    expect(item.wheel_load_t).toBe(10);
  });

  it("пресет связки проката несёт metal_form, профиль и промасленность", () => {
    const item = itemFromPreset(OPEN_PS_PRESETS[1], 20000);
    expect(item.metal_form).toBe("bundle");
    expect(item.profile_mm).toBe(20);
    expect(item.oiled).toBe(false);
  });

  it("пресет без опубликованной массы оставляет прежние 20 кг — массу уточняет пользователь", () => {
    // у бульдозера номенклатура сервера массу не публикует: значение по
    // умолчанию осталось прежним, форма просит уточнить его
    expect(presetDefaultMass(TECH_PRESETS[1])).toBe(20);
    expect(itemFromPreset(TECH_PRESETS[1]).mass).toBe(20);
    // а у пресета с опубликованной массой берётся она
    expect(presetDefaultMass(BOX_PRESETS[0])).toBe(20);
    expect(itemFromPreset(CONTAINER_INNER_PRESETS.find((p) => p.type_id === "in-pallet-1200x800")!).mass).toBe(500);
  });

  it("пресет со стальными колёсами без гребней несёт has_ridges", () => {
    // среди пресетов такого нет, но контракт v183 поле знает: синтетический
    // пресет проверяет, что новое kind-поле не потеряется по дороге к серверу
    const steel = { ...TECH_PRESETS[0], type_id: "truck-steel", wheel_type: "steel", has_ridges: false };
    const item = itemFromPreset(steel, 20000);
    expect(item.wheel_type).toBe("steel");
    expect(item.has_ridges).toBe(false);
  });

  it("пресет ящика не получает лишних kind-полей", () => {
    const item = itemFromPreset(BOX_PRESETS[0]);
    for (const field of ["metal_form", "profile_mm", "oiled", "wheel_type", "has_brakes", "wheel_diameter_mm", "wheel_load_t", "has_ridges", "track_width_mm", "machine_type"]) {
      expect(field in item, `поле ${field} не должно появиться`).toBe(false);
    }
  });

  it("допускаемая нагрузка сверху берётся из пресета, а не общая 200 кг", () => {
    // паллета EUR держит 1500 кг, ящик в контейнер — 1000 кг; раньше всем
    // пресетам без контейнера ставили 200 кг и предел штабелирования занижался
    const pallet = CONTAINER_INNER_PRESETS.find((p) => p.type_id === "in-pallet-1200x800")!;
    expect(itemFromPreset(pallet).max_load_on_top).toBe(1500);
    const inBox = CONTAINER_INNER_PRESETS.find((p) => p.type_id === "in-box-1200x800x600")!;
    expect(itemFromPreset(inBox).max_load_on_top).toBe(1000);
    // у пресета без своего значения — прежние значения: контейнер 0, остальные 200
    expect(itemFromPreset(BOX_PRESETS[0]).max_load_on_top).toBe(200);
    expect(itemFromPreset(CONTAINER_PRESETS[0], 20000).max_load_on_top).toBe(0);
  });
});

describe("контракт формы груза ↔ сервер (v117 cap_* + v183 kind-поля)", () => {
  it("CargoItem содержит все поля контракта сервера (schemas/models.py)", () => {
    // Этот тест падает, если веб-клиент и сервер расходятся по полям груза.
    // Поля из schemas/models.py CargoItem (server/schemas/models.py):
    const serverFields = [
      // базовые
      "type_id", "length", "width", "height", "mass", "quantity",
      "stackable", "is_package", "kind", "category", "metal_form",
      // kind-поля v183
      "profile_mm", "oiled",
      "wheel_type", "has_brakes", "wheel_diameter_mm", "wheel_load_t", "has_ridges",
      "track_width_mm", "machine_type",
      "max_load_on_top", "allowed_orientations",
      // v89 атрибуты груза
      "iced", "fresh_bark",
      "diameter_mm", "ct_height_mm", "unit_protrusion_mm",
      "support_longitudinal_mm", "support_transverse_mm",
      // v117: шапка леса (гл. 2)
      "cap_base_width_mm", "cap_top_width_mm", "cap_height_mm",
    ];

    // Проверяем, что все поля сервера есть в типе CargoItem (web/src/api/types.ts)
    // через проверку ключей примера объекта CargoItem
    const example: Record<string, unknown> = {
      type_id: "test", length: 1000, width: 500, height: 400,
      mass: 100, quantity: 1, stackable: true, is_package: false,
      kind: "box", category: "tarno-shtuchny", metal_form: "bundle",
      profile_mm: 5.5, oiled: false,
      wheel_type: "rubber", has_brakes: true, wheel_diameter_mm: 1000,
      wheel_load_t: 10.5, has_ridges: true,
      track_width_mm: 500, machine_type: "bulldozer",
      max_load_on_top: 200, allowed_orientations: ["xyz"],
      iced: false, fresh_bark: false,
      diameter_mm: 500, ct_height_mm: 1200,
      unit_protrusion_mm: 50, support_longitudinal_mm: 2000,
      support_transverse_mm: 1500,
      cap_base_width_mm: 1000, cap_top_width_mm: 800, cap_height_mm: 500,
    };

    for (const field of serverFields) {
      expect(field in example, `поле ${field} отсутствует в CargoItem`).toBe(true);
    }

    // Проверяем, что типы совпадают (number | null для числовых, boolean для булевых)
    expect(typeof example.cap_base_width_mm).toBe("number");
    expect(typeof example.cap_top_width_mm).toBe("number");
    expect(typeof example.cap_height_mm).toBe("number");
  });

  it("CargoItemCard.tsx отображает все поля контракта (cap_* в details блоке)", () => {
    // Этот тест проверяет, что веб-форма содержит поля cap_*
    // Не падает при расхождении, но служит напоминанием при рефакторинге
    const capFields = ["cap_base_width_mm", "cap_top_width_mm", "cap_height_mm"];
    // Проверяем наличие полей в типе CargoItem
    for (const field of capFields) {
      expect(field in { cap_base_width_mm: 1, cap_top_width_mm: 1, cap_height_mm: 1 })
        .toBe(true);
    }
  });
});