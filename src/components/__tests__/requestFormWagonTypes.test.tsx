// RequestForm: группировка моделей по типам ПС с сервера и категория груза для
// вагонов без отдельных мест (цистерна, хоппер, думпкар) — v70.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import "@testing-library/jest-dom";
import { RequestForm, wagonGroups, emptyItemFor } from "../RequestForm";
import type { CalcRequest, WagonInfo } from "../../api/types";
import { WAGONS } from "../../api/client";

const noop = () => {};

const SERVER_TYPES: Record<string, { type?: string; open_kind?: string }> = {
  "11-217": { type: "covered" },
  "15-1755": { type: "tank" },
  "19-752": { type: "hopper" },
  "31-673": { type: "open", open_kind: "dumpcar" },
  "12-132": { type: "open", open_kind: "gondola" },
};

afterEach(() => cleanup());

function req(over: Partial<CalcRequest> = {}): CalcRequest {
  return {
    wagon_id: "11-217",
    goal: "max_fit",
    time_limit_s: 30,
    seed: 1,
    items: [
      {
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
      },
    ],
    ...over,
  };
}

const DUMPCAR: WagonInfo = {
  wagon_id: "31-673",
  name: "Думпкар модели 31-673",
  type: "open",
  open_kind: "dumpcar",
  inner: { length: 12000, width: 3200 },
  floor_height_urg: 1400,
  payload_t: 180,
  tare_t: 60,
  bogie_wheelbase_mm: 8400,
};

function mount(wagonId: string) {
  const wagon = wagonId === "31-673" ? DUMPCAR : (WAGONS[wagonId] as WagonInfo);
  render(
    <RequestForm
      req={req({ wagon_id: wagonId })}
      wagon={wagon}
      serverWagons={Object.keys(SERVER_TYPES)}
      serverTypes={SERVER_TYPES}
      running={false}
      elapsedS={0}
      onChange={vi.fn()}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
      multiMode={false}
      onMultiMode={vi.fn()}
      onSubmitMulti={vi.fn()}
    />,
  );
}

describe("группы моделей в выборе вагона", () => {
  it("модели вне клиентского сида попадают в свою группу по каталогу сервера", () => {
    const groups = wagonGroups(["11-217", "15-1755", "19-752", "31-673"], SERVER_TYPES);
    const labels = groups.map(([label]) => label);
    expect(labels).toContain("Цистерны");
    expect(labels).toContain("Вагоны-хопперы");
    expect(labels).toContain("Думпкары");
    expect(labels).not.toContain("Другие (other)");
    // цистерна из каталога — в группе цистерн, а не в «прочих»
    const tanks = groups.find(([l]) => l === "Цистерны")?.[1] ?? [];
    expect(tanks).toEqual(["15-1755"]);
  });

  it("без каталога сервера группировка остаётся на сиде клиента", () => {
    const groups = wagonGroups(["11-217"], null);
    expect(groups.find(([l]) => l === "Крытые вагоны")?.[1]).toEqual(["11-217"]);
  });
});

describe("категория груза у вагонов без отдельных мест", () => {
  it("у крытого вагона категория выбирается формой груза — отдельного поля нет", () => {
    mount("11-217");
    expect(screen.queryByRole("combobox", { name: /категория груза/ })).toBeNull();
  });

  it("думпкар: объём кузова из паспорта назван, а не «не опубликован производителем»", () => {
    // приёмка зоны «думпкар», второй круг: думпкар публикует объём кузова полем
    // body_volume_m3 (все 25 моделей), а форма читала только hopper_volume_m3 —
    // и на каждый думпкар отвечала «массу груза задайте вручную», хотя сервер
    // объём только что отдал
    const dumpcar: WagonInfo = { ...DUMPCAR, body_volume_m3: 44 };
    const html = renderToStaticMarkup(
      <RequestForm
        req={req({ wagon_id: "31-673" })} wagon={dumpcar} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />,
    );
    expect(html).toContain("Объём кузова");
    expect(html).toContain("44 м³");
    expect(html).not.toContain("Объём кузова не опубликован производителем");
  });

  it("v135: полувагон с open_kind «gondola» из живого сервера — габариты кузова со стенками", () => {
    // api.wagon() нормализует model сервера: open_kind приходит полем open_kind,
    // без него ветка полувагона не срабатывала и показывались габариты платформы
    const gondola: WagonInfo = {
      wagon_id: "12-132",
      name: "Полувагон модели 12-132 (универсальный)",
      type: "open",
      open_kind: "gondola",
      inner: { length: 12750, width: 2911, height: 2365 },
      wall_height_mm: 2365,
      payload_t: 71,
    };
    const html = renderToStaticMarkup(
      <RequestForm
        req={req({ wagon_id: "12-132" })} wagon={gondola} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />,
    );
    expect(html).toContain("габариты кузова полувагона");
    expect(html).toContain("12750 × 2911 × 2365 мм");
    expect(html).toContain("высота стенок");
    // категория у полувагона не выбирается пользователем — как у платформы
    expect(html).not.toContain("категория груза");
  });

  it("v137: новая карточка под думпкар/цистерну сразу объёмная — по контракту сервера", () => {
    // живой каталог: у думпкара принимаемые категории — bulk/dumpcar, и груз
    // у них без отдельных мест. Но контракт /v1/calc требует габариты и массу
    // больше нуля у каждого места, а форма места — box (сервер сам отдаёт
    // kind liquid/bulk как box): нули и kind="liquid" уводили заявку в 422
    const dump = emptyItemFor(["bulk", "dumpcar"]);
    const dumpcarCat = emptyItemFor(["dumpcar"]);
    expect(dump.category).toBe("bulk");
    for (const f of ["length", "width", "height", "mass"] as const) {
      expect(dump[f], f).toBeGreaterThan(0);
      expect(dumpcarCat[f], f).toBeGreaterThan(0);
    }
    // v369: у насыпного груза форма bulk — под неё работает норма объёма кузова,
    // и заготовка создаёт ту форму, под которую груз едет (хоппер, думпкар)
    expect(dump.kind).toBe("bulk");
    const tank = emptyItemFor(["liquid"]);
    expect(tank.category).toBe("liquid");
    expect(tank.kind).toBe("box");
    expect(tank.length).toBeGreaterThan(0);
    expect(dumpcarCat.category).toBe("dumpcar");
    expect(dumpcarCat.mass).toBeGreaterThan(0);
    expect(dumpcarCat.kind).toBe("box");
    // под крытый — обычная штучная заготовка
    const covered = emptyItemFor(["tarno-shtuchny"]);
    expect(covered.length).toBe(600);
    expect(covered.kind).toBe("box");
    // первая принимаемая категория не объёмная — заготовка штучная (ветка не-volumetric)
    const def = emptyItemFor(["metal", "coil"]);
    expect(def.category).toBe("metal");
    expect(def.length).toBe(600);
    expect(def.kind).toBe("box");
    // без списка категорий — заготовка по умолчанию
    expect(emptyItemFor().length).toBe(600);
    expect(emptyItemFor([]).kind).toBe("box");
  });

  it("у цистерны, хоппера и думпкара категорию задаёт пользователь", () => {
    for (const id of ["15-1755", "19-752", "31-673"]) {
      cleanup();
      mount(id);
      const sel = screen.getByRole("combobox", { name: /категория груза/ }) as HTMLSelectElement;
      expect(sel, id).toBeInTheDocument();
      // в списке есть наливные, насыпные и кусковые категории
      const values = Array.from(sel.options).map((o) => o.value);
      expect(values).toContain("liquid");
      expect(values).toContain("bulk");
      expect(values).toContain("dumpcar");
    }
  });
});

// платформа каталога без опубликованной высоты борта (13-935, 23-925, 13-470 и ещё три модели):
// панель не имеет права выдавать ноль за паспортное значение
const PLATFORM_NO_BOARD: WagonInfo = {
  wagon_id: "13-935",
  name: "Платформа модели 13-935",
  type: "open",
  open_kind: "platform",
  inner: { length: 18300, width: 2870 },
  floor_height_urg: 1310,
  payload_t: 73,
  tare_t: 21,
  bogie_wheelbase_mm: 9720,
};

describe("характеристики платформы без опубликованной высоты борта", () => {
  it("причина названа словами, а ноль не подан как размер борта", () => {
    render(
      <RequestForm
        req={req({ wagon_id: "13-935" })}
        wagon={PLATFORM_NO_BOARD}
        serverWagons={["11-217", "13-935"]}
        serverTypes={{ "11-217": { type: "covered" }, "13-935": { type: "open", open_kind: "platform" } }}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    const info = document.querySelector(".wagon-info")!;
    const text = (info.textContent ?? "").replace(/\s+/g, " ");
    expect(text).toContain("высота борта не опубликована производителем");
    expect(text).not.toMatch(/\b0\s*мм\b/);
    // пол платформы по-прежнему описан, дверного проёма нет
    expect(text).toContain("габариты пола платформы");
    expect(text).toContain("дверного проёма нет");
  });

  it("у платформы с опубликованной высотой борта она осталась числом", () => {
    cleanup();
    mount("13-401");
    const text = (document.querySelector(".wagon-info")?.textContent ?? "").replace(/\s+/g, " ");
    expect(text).toContain("500 мм — высота борта");
    expect(text).not.toContain("не опубликована");
  });
});

describe("характеристики платформы: длина по раме (v73)", () => {
  it("опубликованная длина по раме названа — по ней проверяют выход груза за торец", () => {
    render(
      <RequestForm
        req={req({ wagon_id: "13-401" })}
        wagon={{ ...WAGONS["13-401"], frame_length_mm: 17400 }}
        serverWagons={["13-401"]}
        serverTypes={{ "13-401": { type: "open", open_kind: "platform" } }}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    const text = (document.querySelector(".wagon-info")?.textContent ?? "").replace(/\s+/g, " ");
    expect(text).toContain("17400 мм — длина по раме");
  });

  it("без опубликованной длины строки нет — замена не выдумывается", () => {
    cleanup();
    mount("13-401");
    const text = (document.querySelector(".wagon-info")?.textContent ?? "").replace(/\s+/g, " ");
    expect(text).not.toContain("длина по раме");
  });
});

describe("подпись характеристик полувагона", () => {
  it("грузоподъёмность и тара указаны один раз", () => {
    mount("12-132");
    const info = document.querySelector(".wagon-info")!;
    const text = info.textContent ?? "";
    expect(text.match(/грузоподъёмность/g)?.length).toBe(1);
    expect(text).toContain("стенок");
  });
});

describe("сцеп и длинномер (v70)", () => {
  const LONG_ITEM = {
    type_id: "rail-20m",
    length: 20000,
    width: 1500,
    height: 1500,
    mass: 10000,
    quantity: 1,
    stackable: false,
    max_load_on_top: 0,
    kind: "long" as const,
    category: "long",
    allowed_orientations: ["xyz" as const],
  };

  it("длинномер без заданного сцепа получает значения по умолчанию и подсказку (v85)", async () => {
    // блок сцепа показывает  2 вагона, но запрос без coupling молчал: панель
    // уходила к серверу и получала отказ вместо пояснения
    const onChange = vi.fn();
    render(
      <RequestForm
        req={{ wagon_id: "13-401", goal: "max_fit", time_limit_s:  30, items: [LONG_ITEM] }}
        wagon={WAGONS["13-401"]}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={onChange}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    // запрос получил значения сцепа по умолчанию — как в блоке на экране
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const next = onChange.mock.calls[0][0]({ wagon_id: "13-401", goal: "max_fit", time_limit_s:  30, items: [LONG_ITEM] });
    expect(next.coupling).toEqual({ wagons:  2, support: "two", cover_platforms:  2 });
  });

  it("место крупнее одного вагона в сцепе — причина названа, а не молчание", () => {
    render(
      <RequestForm
        req={{
          wagon_id: "13-401",
          goal: "max_fit",
          time_limit_s: 30,
          coupling: { wagons: 2, support: "two", cover_platforms: 2 },
          items: [LONG_ITEM],
        }}
        wagon={WAGONS["13-401"]}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    // на форме несколько статусных строк (вес комплекта, сцеп) — берём подсказку сцепа по тексту
    const warn = screen.getAllByRole("status").find((el) => /Сцеп из 2 вагонов/.test(el.textContent ?? ""));
    expect(warn).toBeDefined();
    expect(warn!.textContent).toContain("Сцеп из 2 вагонов не поможет");
    expect(warn!.textContent).toContain("даже для сцепа");
    // форма не блокируется: отказ с причиной приходит от сервера и показывается
    expect(screen.getByRole("button", { name: /Рассчитать/ })).toBeEnabled();
  });

  it("без сцепа подсказки нет — обычная ошибка габарита", () => {
    render(
      <RequestForm
        req={{ wagon_id: "13-401", goal: "max_fit", time_limit_s: 30, items: [LONG_ITEM] }}
        wagon={WAGONS["13-401"]}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Сцеп из/)).toBeNull();
  });

  it("место без названия в сцепе — подсказка называет его «без названия»", () => {
    render(
      <RequestForm
        req={{
          wagon_id: "13-401",
          goal: "max_fit",
          time_limit_s: 30,
          coupling: { wagons: 2, support: "two", cover_platforms: 2 },
          items: [{ ...LONG_ITEM, type_id: "" }],
        }}
        wagon={WAGONS["13-401"]}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    // подсказка сцепа среди статусных строк формы — по её тексту
    const statuses = screen.getAllByRole("status").map((el) => el.textContent ?? "");
    expect(statuses.some((t) => /Сцеп из 2 вагонов/.test(t) && t.includes("без названия"))).toBe(true);
  });

  it("пресетный идентификатор в подсказке сцепа заменяется номером места", () => {
    render(
      <RequestForm
        req={{
          wagon_id: "13-401",
          goal: "max_fit",
          time_limit_s: 30,
          coupling: { wagons: 2, support: "two", cover_platforms: 2 },
          items: [{ ...LONG_ITEM, type_id: "timber-stack-6m" }],
        }}
        wagon={WAGONS["13-401"]}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    const statuses = screen.getAllByRole("status").map((el) => el.textContent ?? "");
    const hint = statuses.find((t) => /Сцеп из 2 вагонов/.test(t)) ?? "";
    expect(hint).toContain("«место 1»");
    expect(hint).not.toContain("timber-stack-6m");
  });

  it("место в пределах одного вагона подсказку не вызывает", () => {
    render(
      <RequestForm
        req={{
          wagon_id: "13-401",
          goal: "max_fit",
          time_limit_s: 30,
          coupling: { wagons: 2, support: "two", cover_platforms: 2 },
          items: [{ ...LONG_ITEM, type_id: "box-1m", length: 1200, width: 800 }],
        }}
        wagon={WAGONS["13-401"]}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        multiMode={false}
        onMultiMode={vi.fn()}
        onSubmitMulti={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Сцеп из/)).toBeNull();
    expect(screen.getByRole("button", { name: /Рассчитать/ })).toBeEnabled();
  });
});
