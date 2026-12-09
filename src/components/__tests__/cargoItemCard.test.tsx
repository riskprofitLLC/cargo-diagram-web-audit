import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CargoItemCard } from "../CargoItemCard";
import { RequestForm } from "../RequestForm";
import { WAGONS } from "../../api/client";
import type { CargoItem } from "../../api/types";
import type { FieldError } from "../../validation";

const ITEM: CargoItem = {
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
};

const ERRORS: FieldError[] = [
  { item: 0, field: "length", message: "длина должна быть ≤ длины вагона" },
  { item: 1, field: "type_id", message: "type_id не может быть пустым" },
];

describe("CargoItemCard: формы груза — только контракт сервера (v137)", () => {
  it("в селекторе формы нет наливного варианта — это категория, не форма", () => {
    // контракт сервера (schemas/models.py): налив (liquid) формы не имеет — его
    // выбирают полем «категория груза», вариант kind="liquid" уходил в 422.
    // Насыпь (bulk) снова форма контракта (v369) — она есть в списке
    render(<CargoItemCard item={ITEM} index={0} errors={[]} onChange={vi.fn()} onRemove={vi.fn()} />);
    const sel = document.querySelector("#cargo-0-kind") as HTMLSelectElement;
    const values = [...sel.options].map((o) => o.value);
    expect(values).not.toContain("liquid");
    expect(values).toContain("bulk");
  });

  it("смена формы на metal одним патчем не обнуляет габариты — они обязательны по контракту", () => {
    const patches: Partial<CargoItem>[] = [];
    const onChange = vi.fn();
    render(<CargoItemCard item={ITEM} index={0} errors={[]} onChange={onChange} onPatch={(p) => patches.push(p)} onRemove={vi.fn()} />);
    const sel = document.querySelector("#cargo-0-kind") as HTMLSelectElement;
    const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!;
    proto.set!.call(sel, "metal");
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    expect(patches[0]).toMatchObject({ kind: "metal", category: "metal" });
    // габариты и масса остались: сервер требует их больше нуля у каждого места
    expect(patches[0]).not.toMatchObject({ length: 0, width: 0, height: 0, mass: 0 });
  });
});

describe("CargoItemCard: kind-поля wheeled (v137 покрытие 402-429)", () => {
  const WHEELED: CargoItem = { ...ITEM, kind: "wheeled", wheel_type: "rubber" };

  it("wheeled: тип колёс, тормоза, диаметр и нагрузка на колесо вызывают onChange", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    render(<CargoItemCard item={WHEELED} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText(/тип колёс/), "steel");
    expect(onChange).toHaveBeenCalledWith("wheel_type", "steel");
    await userEvent.click(screen.getByLabelText(/есть тормоза/));
    expect(onChange).toHaveBeenCalledWith("has_brakes", true);
    const diam = screen.getByLabelText(/диаметр колеса/) as HTMLInputElement;
    await userEvent.clear(diam);
    await userEvent.type(diam, "500");
    expect(onChange).toHaveBeenCalledWith("wheel_diameter_mm", expect.any(Number));
    const load = screen.getByLabelText(/нагрузка на колесо/) as HTMLInputElement;
    await userEvent.clear(load);
    await userEvent.type(load, "2.5");
    expect(onChange).toHaveBeenCalledWith("wheel_load_t", expect.any(Number));
  });

  it("wheeled со стальными колёсами: чекбокс гребней на ободе", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    render(<CargoItemCard item={{ ...WHEELED, wheel_type: "steel", has_ridges: true }} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    await userEvent.click(screen.getByLabelText(/гребни на ободе/));
    expect(onChange).toHaveBeenCalledWith("has_ridges", false);
  });
});

describe("CargoItemCard: ветви onPatch и volumetric-скрытия (v137 покрытие)", () => {
  it("смена категории на liquid одним патчем задаёт форму box и не обнуляет габариты", async () => {
    // контракт сервера: форма места — box (kind liquid/bulk сервер не принимает),
    // габариты и масса обязаны остаться больше нуля — иначе заявка в 422
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onPatch = vi.fn();
    render(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={vi.fn()} onPatch={onPatch} onRemove={() => {}} categoryEditable />,
    );
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "liquid");
    expect(onPatch).toHaveBeenCalledWith(expect.objectContaining({ category: "liquid", kind: "box" }));
    const patch = onPatch.mock.calls[0][0] as Record<string, unknown>;
    expect(patch.length).toBeUndefined();
    expect(patch.mass).toBeUndefined();
  });

  it("смена категории на dumpcar — та же форма box (объёмная категория)", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onPatch = vi.fn();
    render(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={vi.fn()} onPatch={onPatch} onRemove={() => {}} categoryEditable />,
    );
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "dumpcar");
    expect(onPatch).toHaveBeenCalledWith(expect.objectContaining({ category: "dumpcar", kind: "box" }));
  });

  it("у объёмного груза поля LWH и масса на месте — их обязателен контракт сервера", () => {
    const liquid: CargoItem = { ...ITEM, type_id: "tank-diesel", category: "liquid" };
    const { container } = render(<CargoItemCard item={liquid} index={0} errors={[]} onChange={vi.fn()} onRemove={vi.fn()} categoryEditable />);
    for (const f of ["length", "width", "height", "mass"]) {
      expect(container.querySelector(`#cargo-0-${f}`), f).not.toBeNull();
      expect((container.querySelector(`#cargo-0-${f}`) as HTMLInputElement).value).not.toBe("");
      }
      // селектор формы у объёмного груза скрыт: род задаёт категория
      expect(container.querySelector("#cargo-0-kind")).toBeNull();
      expect(container.querySelector("#cargo-0-quantity")).not.toBeNull();
      // пояснение называет, чем считает предел сервер
      expect(container.textContent).toMatch(/объёмом котла|бункеров/);
      });
});

  it("колёсная техника: ширина обода уходит в запрос — норма считает по ней число подкладок", async () => {
    // контракт сервера (CargoItem.rim_width_mm) читает норма §1.4 гл.  7: число
    // продольных подкладок по ширине обода. Панель поля не собирала — норма брала
    // самый узкий обод и минимум подкладок, ведомость выходила заниженной
    const { render, screen } = await import("@testing-library/react");
    const onChange = vi.fn();
    render(
      <CargoItemCard
        item={{ ...ITEM, kind: "wheeled", category: "wheeled", rim_width_mm: 300 }}
        index={0} errors={[]} onChange={onChange} onRemove={vi.fn()}
      />,
    );
    const rim = screen.getByLabelText(/ширина обода/) as HTMLInputElement;
    // значение задаём нативным сеттером: контролируемое поле иначе возвращает
    // DOM к значению пропса и события не происходит
    const setNative = (el: HTMLInputElement, v: string) => {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
      proto.set!.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setNative(rim, "150");
    expect(onChange).toHaveBeenCalledWith("rim_width_mm", 150);
    // очищение поля — явный null («не размечено»), а не ноль и не молчание
    setNative(rim, "");
    expect(onChange).toHaveBeenCalledWith("rim_width_mm", null);
  });

  it("металл: толщина листа уходит в запрос — норма добавляет подкладки только для тонких", async () => {
    // контракт сервера (CargoItem.thickness_mm) читает норма §4.1.3 гл.  3:
    // подкладки под пачку нужны при толщине ≤  10 мм. Панель поля не собирала —
    // ноль всегда считался тонким листом, и подкладки добавлялись всегда
    const { render, screen } = await import("@testing-library/react");
    const onChange = vi.fn();
    render(
      <CargoItemCard
        item={{ ...ITEM, kind: "metal", category: "metal", thickness_mm: 20 }}
        index={0} errors={[]} onChange={onChange} onRemove={vi.fn()}
      />,
    );
    const th = screen.getByLabelText(/толщина листа/) as HTMLInputElement;
    const setNative = (el: HTMLInputElement, v: string) => {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
      proto.set!.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setNative(th, "12");
    expect(onChange).toHaveBeenCalledWith("thickness_mm", 12);
    setNative(th, "");
    expect(onChange).toHaveBeenCalledWith("thickness_mm", null);
  });

  it("колёсная техника: единица над сцеплением отмечается и уходит в запрос", async () => {
    // контракт сервера (schemas.CargoItem.over_coupling, v305) читает норма §1.2
    // гл. 7: у единицы над сцеплением предел зазора усиленный. Панель поля не
    // имела вовсе — норма молча считала по слабому пределу
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    render(
      <CargoItemCard
        item={{ ...ITEM, kind: "wheeled", category: "wheeled" }}
        index={0} errors={[]} onChange={onChange} onRemove={vi.fn()}
      />,
    );
    await userEvent.setup().click(screen.getByLabelText(/над сцеплением/i));
    expect(onChange).toHaveBeenCalledWith("over_coupling", true);
  });


  it("насыпной груз: поле плотности уходит в запрос (норма объёма кузова)", async () => {
    // v369: сервер снова допускает kind="bulk" — под него работает норма объёма
    // кузова по плотности. Панель обязана отдавать и форму, и плотность
    const { render, screen } = await import("@testing-library/react");
    const onChange = vi.fn();
    render(
      <CargoItemCard
        item={{ ...ITEM, kind: "bulk", category: "bulk", density_kg_m3:  1800 }}
        index={0} errors={[]} onChange={onChange} onRemove={vi.fn()}
      />,
    );
    const density = screen.getByLabelText(/плотность/) as HTMLInputElement;
    // значение задаём нативным сеттером: контролируемое поле иначе возвращает DOM
    // к значению пропса и события не происходит
    const setNative = (el: HTMLInputElement, v: string) => {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
      proto.set!.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setNative(density, "1500");
    expect(onChange).toHaveBeenCalledWith("density_kg_m3", 1500);
    // очищение поля — явный null («не размечено»), а не ноль и не молчание
    setNative(density, "");
    expect(onChange).toHaveBeenCalledWith("density_kg_m3", null);
    // поле не размечено — показываем пустым, а не нулём (ноль выглядел бы фактом)
    cleanup();
    render(
      <CargoItemCard
        item={{ ...ITEM, kind: "bulk", category: "bulk" }}
        index={0} errors={[]} onChange={vi.fn()} onRemove={vi.fn()}
      />,
    );
    expect((screen.getByLabelText(/плотность/) as HTMLInputElement).value).toBe("");
  });

describe("CargoItemCard: дополнительные атрибуты груза (для норм)", () => {
  // блок «Дополнительные атрибуты» свёрнут в <details>: пока его не раскрыть,
  // обработчики полей не вызываются и функции остаются непокрытыми
  const FILLED: CargoItem = {
    ...ITEM,
    diameter_mm: 500,
    ct_height_mm: 1500,
    unit_protrusion_mm: 50,
    support_longitudinal_mm: 4000,
    support_transverse_mm: 2000,
    cap_base_width_mm: 2400,
    cap_top_width_mm: 1800,
    cap_height_mm: 900,
    iced: false,
    fresh_bark: false,
  };

  // контролируемое поле: значение задаём нативным сеттером, иначе React
  // возвращает DOM к значению пропса и события не происходит
  const setValue = (el: HTMLInputElement, v: string) => {
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    proto.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  it("числовые атрибуты уходят в onChange числом, пустое поле — null", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    render(<CargoItemCard item={FILLED} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    await userEvent.setup().click(screen.getByText(/Дополнительно:/));
    for (const [label, field] of [
      [/Диаметр, мм/, "diameter_mm"],
      [/Высота центра тяжести, мм/, "ct_height_mm"],
      [/Выступ из связки, мм/, "unit_protrusion_mm"],
      [/Опора по длине, мм/, "support_longitudinal_mm"],
      [/Опора по ширине, мм/, "support_transverse_mm"],
      [/Ширина основания, мм/, "cap_base_width_mm"],
      [/Ширина вершины, мм/, "cap_top_width_mm"],
      [/Высота пачки, мм/, "cap_height_mm"],
    ] as const) {
      const input = screen.getByLabelText(label) as HTMLInputElement;
      // поле заполнено значением карточки — правка даёт число
      setValue(input, "120");
      expect(onChange, String(label)).toHaveBeenLastCalledWith(field, 120);
      // очищение поля — не ноль и не молчание, а явный null (данных нет)
      setValue(input, "");
      expect(onChange, String(label)).toHaveBeenLastCalledWith(field, null);
    }
  });

  it("признаки леса уходят булевыми значениями", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    render(<CargoItemCard item={FILLED} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByText(/Дополнительно:/));
    await user.click(screen.getByLabelText(/обледеневший лес/));
    expect(onChange).toHaveBeenCalledWith("iced", true);
    await user.click(screen.getByLabelText(/свежеокоренный лес/));
    expect(onChange).toHaveBeenCalledWith("fresh_bark", true);
  });
});

describe("CargoItemCard: объёмные грузы (v137)", () => {
  it("у наливного груза поля LWH и масса обязательны — контракт сервера требует их у каждого места", () => {
    const liquid: CargoItem = { ...ITEM, type_id: "tank-diesel", category: "liquid" };
    render(<CargoItemCard item={liquid} index={0} errors={[]} onChange={vi.fn()} onRemove={vi.fn()} categoryEditable />);
    for (const f of ["length", "width", "height", "mass"]) {
      const input = document.querySelector(`#cargo-0-${f}`) as HTMLInputElement | null;
      expect(input, f).not.toBeNull();
      expect(input!.value, f).not.toBe("");
    }
    // род задаёт категория — селектор формы скрыт
    expect(document.querySelector("#cargo-0-kind")).toBeNull();
    // пояснение называет, чем считает предел сервер
    expect(document.body.textContent).toMatch(/объёмом котла|бункеров/);
    expect(screen.getByRole("combobox", { name: /категория груза/ })).toBeInTheDocument();
    expect(document.querySelector("#cargo-0-quantity")).not.toBeNull();
  });

  it("у штучного груза пояснения про объём кузова нет", () => {
    render(<CargoItemCard item={ITEM} index={0} errors={[]} onChange={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getAllByLabelText(/Длина, мм/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/объёмом котла/)).toBeNull();
  });
});

describe("CargoItemCard", () => {
  it("рендерит все числовые поля с подписями и Hint", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Название");
    expect(html).toContain("Длина, мм");
    expect(html).toContain("Ширина, мм");
    expect(html).toContain("Высота, мм");
    expect(html).toContain("Масса, кг");
    expect(html).toContain("Кол-во, шт");
    expect(html).toContain("600");
    expect(html).toContain("400");
    expect(html).toContain("20");
    expect(html).toContain("10");
  });

  it("подсказки числовых полей называют допустимые значения и последствие превышения", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("в миллиметрах, больше нуля");
    expect(html).toContain("сервер откажет в расчёте");
    expect(html).toContain("в килограммах, больше нуля");
    expect(html).toContain("целое число больше нуля");
  });

  it("свёрнутая строка позиции называет габариты, количество и массу типа", () => {
    // список позиций компактный: название, размеры, число мест и масса штуки
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("600×400×400 · 20 кг × 10");
    expect(html).toContain('aria-expanded="true"');
  });

  it("пояснение формы груза уходит с уровня шага, а не дублируется в каждой карточке", () => {
    // абзац про правила погрузки живёт один раз на шаге «2. Груз»: при трёх
    // позициях он встречался трижды (аудит, P1-8)
    const req = {
      wagon_id: "11-217", goal: "max_fit" as const, time_limit_s: 30,
      items: [ITEM, { ...ITEM, type_id: "второй" }, { ...ITEM, type_id: "третий" }],
    };
    const html = renderToStaticMarkup(
      <RequestForm req={req} wagon={WAGONS["11-217"]} serverWagons={null}
        running={false} elapsedS={0}
        onChange={() => {}} onSubmit={() => {}} onCancel={() => {}}
        multiMode={false} onMultiMode={() => {}} onSubmitMulti={() => {}} />,
    );
    expect(html).toContain("Форма груза выбирает правила погрузки и крепления");
    expect(html).toContain("глава 9");
    // один раз на шаг, а не по копии на каждую позицию
    expect(html.match(/Форма груза выбирает правила/g)?.length).toBe(1);
  });

  it("чекбокс «можно ставить сверху» и поле «Нагрузка сверху»", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("можно ставить сверху");
    expect(html).toContain("checked");
    expect(html).toContain("Нагрузка сверху, кг");
    expect(html).toContain("200");
  });

  it("select формы груза со всеми вариантами", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("ящик (тарно-штучный)");
    expect(html).toContain("контейнер");
    expect(html).toContain("лесоматериалы");
    expect(html).toContain("металлопродукция");
    expect(html).toContain("рулоны стали");
    expect(html).toContain("лом чёрных металлов");
    expect(html).toContain("техника на колёсном ходу");
    expect(html).toContain("техника на гусеничном ходу");
    expect(html).toContain("груз цилиндрической формы");
    expect(html).toContain("железобетонные изделия");
    expect(html).not.toContain("ж/б");
    expect(html).toContain("длинномер");
  });

  it("варианты поворотов подписаны словами, а не голыми кодами", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    // оба поворота ядра подписаны словами; кодов в тексте вариантов нет
    expect(html).toContain("длина по ходу поезда");
    expect(html).toContain("ширина по ходу поезда");
    expect(html).not.toMatch(/<option[^>]*>\s*(xyz|yxz)\s*<\/option>/);
  });

  it("варианты поворотов — только повороты ядра сервера (xyz/yxz), подписи из словаря плана", async () => {
    const { ORIENTATION_LABEL } = await import("../reasons");
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    const selMatch = /<select id="cargo-0-allowed_orientations"[^>]*>([\s\S]*?)<\/select>/.exec(html);
    expect(selMatch, "селект поворотов отрисован").not.toBeNull();
    const labels = [...(selMatch?.[1] ?? "").matchAll(/<option value="([a-z]{3})"[^>]*>([^<]+)<\/option>/g)];
    const inForm = Object.fromEntries(labels.map((m) => [m[1], m[2]]));
    // ядро знает только xyz и yxz: заявка с остальными уходит в 422
    expect(Object.keys(inForm).sort()).toEqual(["xyz", "yxz"]);
    for (const [code, label] of Object.entries(inForm)) {
      expect(label, `вариант ${code}`).toBe(ORIENTATION_LABEL[code]);
    }
  });

  it("max_load_on_top: null показывается пустым полем", () => {
    const itemNull = { ...ITEM, max_load_on_top: null };
    const html = renderToStaticMarkup(
      <CargoItemCard item={itemNull} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Нагрузка сверху, кг");
    expect(html).toContain('value=""');
  });

  it("inline-ошибки под полями: type_id, length, width, height, mass, quantity", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={ERRORS} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("длина должна быть ≤ длины вагона");
    expect(html).not.toContain("type_id не может быть пустым");
    expect(html).toContain("invalid");
  });

  it("кнопка удаления называет груз и говорит, что произойдёт", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("✕");
    expect(html).toContain('aria-label="удалить груз «место 1»"');
    expect(html).toContain("убрать «место 1» из запроса");
    expect(html).not.toContain("box-600x400x400»");
    expect(html).toContain("другие типы груза не затрагиваются");
  });

  it("кнопки карточки называют своё название груза, а не пресетный код", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={{ ...ITEM, type_id: "ящик с инструментом" }} index={2} errors={[]}
        onChange={() => {}} onRemove={() => {}} onCopy={() => {}} />,
    );
    expect(html).toContain('aria-label="удалить груз «ящик с инструментом»"');
    expect(html).toContain('aria-label="копировать груз «ящик с инструментом»"');
  });

  it("кнопка копирования есть только когда передан onCopy", () => {
    const withoutCopy = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(withoutCopy).not.toContain("копировать груз");

    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} onCopy={() => {}} />,
    );
    expect(html).toContain('aria-label="копировать груз «место 1»"');
    expect(html).not.toContain('aria-label="копировать груз «box-600x400x400»"');
    expect(html).toContain("в комплекте появится карточка с теми же размерами и массой и именем на одно отличающимся");
  });

  it("без итога по типу, когда масса или количество не заданы", () => {
    const nan = renderToStaticMarkup(
      <CargoItemCard item={{ ...ITEM, mass: Number.NaN }} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(nan).not.toContain("Итого по типу");
    const zero = renderToStaticMarkup(
      <CargoItemCard item={{ ...ITEM, quantity: 0 }} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(zero).not.toContain("Итого по типу");
  });

  it("итог по типу: масса × количество словами с единицами", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Итого по типу: 10 шт × 20 кг = 200 кг");

    const heavy = renderToStaticMarkup(
      <CargoItemCard item={{ ...ITEM, mass: 1500, quantity: 4 }} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(heavy).toContain("Итого по типу: 4 шт × 1500 кг = 6.0 т");
  });

  it("select формы груза содержит sleeper (шпалы)", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("шпалы");
  });

  it("для kind=metal показывается select metal_form", () => {
    const metalItem: CargoItem = { ...ITEM, kind: "metal", category: "metal", metal_form: undefined };
    const html = renderToStaticMarkup(
      <CargoItemCard item={metalItem} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("форма металла");
    expect(html).toContain("связка или штабель");
    expect(html).toContain("пачка листов");
  });

  it("для kind!=metal select metal_form не показывается", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).not.toContain("форма металла");
  });

  it("select allowed_orientations с множественным выбором", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("разрешить повороты");
    expect(html).toContain("длина по ходу поезда");
    expect(html).toContain("ширина по ходу поезда");
    // только повороты ядра: сервер отвечает 422 на «высота по ходу поезда»
    expect(html).not.toContain("высота по ходу поезда");
    expect(html).not.toContain("обратный порядок сторон");
    expect(html).toContain("multiple");
  });

  it("валидация: отсутствие kind выдаёт ошибку", () => {
    const itemNoKind: CargoItem = { ...ITEM, kind: undefined as unknown as CargoItem["kind"] };
    const errors: FieldError[] = [{ item: 0, field: "kind", message: "Укажите форму груза" }];
    const html = renderToStaticMarkup(
      <CargoItemCard item={itemNoKind} index={0} errors={errors} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Укажите форму груза");
  });

  it("валидация: отсутствие category выдаёт ошибку", () => {
    const itemNoCat: CargoItem = { ...ITEM, category: "" };
    const errors: FieldError[] = [{ item: 0, field: "category", message: "Укажите категорию груза" }];
    const html = renderToStaticMarkup(
      <CargoItemCard item={itemNoCat} index={0} errors={errors} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Укажите категорию груза");
  });

  it("валидация: отсутствие allowed_orientations выдаёт ошибку", () => {
    const itemNoOrient: CargoItem = { ...ITEM, allowed_orientations: [] };
    const errors: FieldError[] = [
      { item: 0, field: "allowed_orientations", message: "Выберите хотя бы одну допустимую ориентацию" },
    ];
    const html = renderToStaticMarkup(
      <CargoItemCard item={itemNoOrient} index={0} errors={errors} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Выберите хотя бы одну допустимую ориентацию");
  });

  it("валидация: для metal без metal_form выдаёт ошибку", () => {
    const metalItem: CargoItem = { ...ITEM, kind: "metal", category: "metal", metal_form: undefined };
    const errors: FieldError[] = [
      { item: 0, field: "metal_form", message: "Для металлопродукции укажите форму: связка/штабель или пачка листов" },
    ];
    const html = renderToStaticMarkup(
      <CargoItemCard item={metalItem} index={0} errors={errors} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("Для металлопродукции укажите форму: связка/штабель или пачка листов");
  });
});

describe("CargoItemCard — категория груза (v70)", () => {
  it("без categoryEditable поля категории нет — её задаёт форма груза", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).not.toContain("cargo-0-category");
  });

  it("с categoryEditable категорию выбирает пользователь из списка сервера", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} categoryEditable />,
    );
    expect(html).toContain('id="cargo-0-category"');
    for (const cat of ["liquid", "bulk", "dumpcar"]) {
      expect(html).toContain(`value="${cat}"`);
    }
  });

  it("варианты категории сужаются до тех, что вагон принимает (v85)", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard
        item={{ ...ITEM, category: "liquid" }}
        index={0}
        errors={[]}
        onChange={() => {}}
        onRemove={() => {}}
        categoryEditable
        allowedCategories={["liquid"]}
      />,
    );
    const options = /<select id="cargo-0-category">([\s\S]*?)<\/select>/.exec(html)?.[1] ?? "";
    expect(options).toContain('value="liquid"');
    expect(options).not.toContain('value="container"');
    expect(options).not.toContain('value="bulk"');
  });

  it("без списка от каталога показываем все категории", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} categoryEditable />,
    );
    const options = /<select id="cargo-0-category">([\s\S]*?)<\/select>/.exec(html)?.[1] ?? "";
    expect(options).toContain('value="container"');
  });

  it("выбранная категория вне списка модели остаётся видимой", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard
        item={{ ...ITEM, category: "timber" }}
        index={0}
        errors={[]}
        onChange={() => {}}
        onRemove={() => {}}
        categoryEditable
        allowedCategories={["liquid"]}
      />,
    );
    expect(html).toContain('value="timber"');
  });

  it("категория вне списка без пояснения показывается своим значением", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard
        item={{ ...ITEM, category: "unknown-kind" }}
        index={0}
        errors={[]}
        onChange={() => {}}
        onRemove={() => {}}
        categoryEditable
        allowedCategories={["liquid"]}
      />,
    );
    const options = /<select id="cargo-0-category">([\s\S]*?)<\/select>/.exec(html)?.[1] ?? "";
    expect(options).toContain('value="unknown-kind"');
    expect(options).toContain("unknown-kind");
  });

  it("под select показано, что означает выбранная категория", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} categoryEditable />,
    );
    expect(html).toMatch(/Ящики, мешки, паллеты/);
    expect(html).toMatch(/крытых вагонов и полувагонов/);
  });

  it("для наливной категории пояснение называет цистерну и отсутствие мест", () => {
    const html = renderToStaticMarkup(
      <CargoItemCard item={{ ...ITEM, category: "liquid" }} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} categoryEditable />,
    );
    expect(html).toMatch(/цистерн/i);
    expect(html).toMatch(/мест нет/i);
  });

  it("ошибка категории подписывает select через aria-describedby", () => {
    const errors: FieldError[] = [{ item: 0, field: "category", message: "категория не допускается" }];
    const html = renderToStaticMarkup(
      <CargoItemCard item={ITEM} index={0} errors={errors} onChange={() => {}} onRemove={() => {}} categoryEditable />,
    );
    expect(html).toContain('aria-describedby="err-0-category"');
    expect(html).toContain("категория не допускается");
  });
});

describe("CargoItemCard — смена категории (v70)", () => {
  it("выбор категории отдаёт значение наружу", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    render(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={onChange} onRemove={() => {}} categoryEditable />,
    );
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "metal");
    expect(onChange).toHaveBeenCalledWith("category", "metal");
  });

  it("v137: выбор объёмной категории одним патчем задаёт форму box и сохраняет габариты", async () => {
    // контракт сервера: kind liquid/bulk не принимается (форма — box), габариты
    // и масса обязаны остаться больше нуля — иначе заявка уходит в 422
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onPatch = vi.fn();
    render(
      <CargoItemCard item={ITEM} index={0} errors={[]} onChange={vi.fn()} onPatch={onPatch} onRemove={() => {}} categoryEditable />,
      );
      await userEvent.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "bulk");
      expect(onPatch).toHaveBeenCalledWith({ category: "bulk", kind: "box", stackable: false, max_load_on_top: 0 });
      onPatch.mockClear();
      await userEvent.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "liquid");
      expect(onPatch).toHaveBeenCalledWith({ category: "liquid", kind: "box", stackable: false, max_load_on_top: 0 });
      });
});

describe("CargoItemCard — ветви kind-блоков (покрытие 393, 405, 417, 421, 425, 436, 445)", () => {
  it("kind !== metal: блок metal_form/profile_mm/oiled не рендерится", () => {
    render(<CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />);
    expect(screen.queryByText(/форма металла/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/профиль, мм/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/промасленные листы/)).not.toBeInTheDocument();
  });

  it("kind = metal: profile_mm и oiled рендерятся и отдают значения в onChange", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    const metalItem: CargoItem = { ...ITEM, kind: "metal", category: "metal", profile_mm: 5.5, oiled: true };
    render(<CargoItemCard item={metalItem} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    const profile = screen.getByLabelText(/профиль, мм/) as HTMLInputElement;
    expect(profile.value).toBe("5.5");
    expect(screen.getByLabelText(/промасленные листы/)).toBeChecked();
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    proto.set!.call(profile, "10");
    profile.dispatchEvent(new Event("input", { bubbles: true }));
    profile.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("profile_mm", 10);
    await userEvent.click(screen.getByLabelText(/промасленные листы/));
    expect(onChange).toHaveBeenCalledWith("oiled", false);
  });

  it("kind !== wheeled: блок колёсной техники не рендерится", () => {
    render(<CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />);
    expect(screen.queryByLabelText(/тип колёс/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/есть тормоза/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/диаметр колеса/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/нагрузка на колесо/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/гребни на ободе/)).not.toBeInTheDocument();
  });

  it("kind = wheeled, wheel_type !== steel: чекбокс гребней не рендерится", () => {
    const wheeledRubber: CargoItem = { ...ITEM, kind: "wheeled", wheel_type: "rubber" };
    render(<CargoItemCard item={wheeledRubber} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />);
    expect(screen.queryByLabelText(/гребни на ободе/)).not.toBeInTheDocument();
  });

  it("kind = wheeled: все поля колёсной техники рендерятся и отдают значения в onChange", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    const wheeledItem: CargoItem = {
      ...ITEM,
      kind: "wheeled",
      wheel_type: "steel",
      has_brakes: true,
      wheel_diameter_mm: 1000,
      wheel_load_t: 10.5,
      has_ridges: false,
    };
    render(<CargoItemCard item={wheeledItem} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    expect(screen.getByLabelText(/тип колёс/)).toHaveValue("steel");
    expect(screen.getByLabelText(/есть тормоза/)).toBeChecked();
    expect(screen.getByLabelText(/диаметр колеса, мм/)).toHaveValue(1000);
    expect(screen.getByLabelText(/нагрузка на колесо, т/)).toHaveValue(10.5);
    expect(screen.getByLabelText(/гребни на ободе/)).not.toBeChecked();
    await userEvent.selectOptions(screen.getByLabelText(/тип колёс/), "rubber");
    expect(onChange).toHaveBeenCalledWith("wheel_type", "rubber");
    await userEvent.click(screen.getByLabelText(/есть тормоза/));
    expect(onChange).toHaveBeenCalledWith("has_brakes", false);
    const diam = screen.getByLabelText(/диаметр колеса, мм/) as HTMLInputElement;
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    proto.set!.call(diam, "800");
    diam.dispatchEvent(new Event("input", { bubbles: true }));
    diam.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("wheel_diameter_mm", 800);
    const load = screen.getByLabelText(/нагрузка на колесо, т/) as HTMLInputElement;
    proto.set!.call(load, "5.2");
    load.dispatchEvent(new Event("input", { bubbles: true }));
    load.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("wheel_load_t", 5.2);
    await userEvent.click(screen.getByLabelText(/гребни на ободе/));
    expect(onChange).toHaveBeenCalledWith("has_ridges", true);
  });

  it("kind !== tracked: блок гусеничной техники не рендерится", () => {
    render(<CargoItemCard item={ITEM} index={0} errors={[]} onChange={() => {}} onRemove={() => {}} />);
    expect(screen.queryByLabelText(/тип машины/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/ширина гусеницы/)).not.toBeInTheDocument();
  });

  it("kind = tracked: machine_type и track_width_mm рендерятся и отдают значения в onChange", async () => {
    const { render, screen } = await import("@testing-library/react");
    const userEvent = (await import("@testing-library/user-event")).default;
    const onChange = vi.fn();
    const trackedItem: CargoItem = {
      ...ITEM,
      kind: "tracked",
      machine_type: "excavator",
      track_width_mm: 600,
    };
    render(<CargoItemCard item={trackedItem} index={0} errors={[]} onChange={onChange} onRemove={vi.fn()} />);
    expect(screen.getByLabelText(/тип машины/)).toHaveValue("excavator");
    expect(screen.getByLabelText(/ширина гусеницы/)).toHaveValue(600);
    await userEvent.selectOptions(screen.getByLabelText(/тип машины/), "bulldozer");
    expect(onChange).toHaveBeenCalledWith("machine_type", "bulldozer");
    const track = screen.getByLabelText(/ширина гусеницы/) as HTMLInputElement;
    // прямое изменение значения через native setter + event — userEvent.clear/type в jsdom могут не сработать
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    proto.set!.call(track, "500");
    track.dispatchEvent(new Event("input", { bubbles: true }));
    track.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("track_width_mm", 500);
    proto.set!.call(track, "");
    track.dispatchEvent(new Event("input", { bubbles: true }));
    track.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("track_width_mm", undefined);
  });
});