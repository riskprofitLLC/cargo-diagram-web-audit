// RequestForm: интерактивные ветви формы (смена вагона, цели, лимита, seed,
// пресетов, сцепа, контейнера, карточки груза, мультирежима).
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { RequestForm } from "../RequestForm";
import { OTHER_WAGONS } from "../labels";
import type { CalcRequest, CargoItem, WagonInfo } from "../../api/types";
import { WAGONS } from "../../api/client";

const WAGON: WagonInfo = WAGONS["11-217"];

/** Цистерна: род груза выбирает пользователь, а матрица принимает только наливной. */
const TANK: WagonInfo = {
  wagon_id: "15-1755",
  name: "Цистерна модели 15-1755 (для светлых нефтепродуктов)",
  type: "tank",
  inner: { length: 11200, width: 3200, height: 3200 },
  payload_t: 68,
};

function req(over: Partial<CalcRequest> = {}): CalcRequest {
  return {
    wagon_id:
"11-217", goal:
"max_fit", time_limit_s:
30, seed:
1,
    items:
[{ type_id:
"box-600x400x400", length:
600, width:
400, height:
400, mass:
20, quantity:
10,
      stackable:
true, max_load_on_top:
200, kind:
"box", category:
"tarno-shtuchny",
      allowed_orientations:
["xyz",
"yxz"] }],
    ...over,
  };
}

afterEach(() => cleanup());

describe("RequestForm — значения событий читаются сразу, а не в отложенном апдейтере", () => {
  // контролируемое поле после события сбрасывается в значение пропса: чтение
  // e.target.value внутри апдейтера теряло правку — год постройки, сид, сцеп
  // и контейнер уходили в запрос прежними (regression: пачка правок применяется целиком)
  const LONG = {
    type_id: "rail", length: 20000, width: 1500, height: 1500, mass: 5000, quantity: 1,
    stackable: false, max_load_on_top: 0, kind: "long" as const, category: "long",
    allowed_orientations: ["xyz"],
  };

  it("пачка правемых полей применяется целиком", () => {
    const calls: ((p: CalcRequest) => CalcRequest)[] = [];
    const onChange = vi.fn((u: unknown) => {
      if (typeof u === "function") calls.push(u as (p: CalcRequest) => CalcRequest);
    });
    render(
      <RequestForm req={req({ items: [LONG] })} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0} onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()} />,
    );
    fireEvent.change(field("Год постройки вагона"), { target: { value: "1985" } });
    fireEvent.change(field("Повторяемость"), { target: { value: "42" } });
    fireEvent.change(field("Вагонов в сцепе"), { target: { value: "3" } });
    fireEvent.change(field("Турникет") as HTMLSelectElement, { target: { value: "movable" } });
    fireEvent.change(field("Контейнер") as HTMLSelectElement, { target: { value: "cont-20ft-iso" } });
    let next = req({ items: [LONG] });
    for (const u of calls) next = u(next);
    expect(next.wagon_build_year).toBe(1985);
    expect(next.seed).toBe(42);
    expect(next.coupling?.wagons).toBe(3);
    expect(next.coupling?.turntable).toBe("movable");
    expect(next.container_id).toBe("cont-20ft-iso");
  });
});

/** Монтирует форму с onChange, который применяет обновления к текущему запросу. */
function mount(over: Partial<CalcRequest> = {}, wagon: WagonInfo = WAGON) {
  const box: { current:
CalcRequest } = { current:
req(over) };
  const onChange = vi.fn((u:
unknown) => {
    box.current = typeof u === "function"
      ? (u as (p:
CalcRequest) =>
CalcRequest)(box.current)
      :
(u as CalcRequest);
  });
  const view = render(
    <RequestForm
      req={box.current} wagon={wagon} serverWagons={null}
      running={false} elapsedS={0}
      onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
      multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
    />,
  );
  const rerenderWith = (next: CalcRequest) => view.rerender(
    <RequestForm
      req={next} wagon={wagon} serverWagons={null}
      running={false} elapsedS={0}
      onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
      multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
    />,
  );
  return { box, onChange, rerenderWith };
}

/** Поле формы по подписи label (подписи не связаны через htmlFor). */
function field(prefix: string): HTMLElement {
  const labels = Array.from(document.querySelectorAll("label"));
  const label = labels.find((l) => l.textContent?.trim().startsWith(prefix));
  const control = label?.querySelector("input, select");
  if (!control) throw new Error(`поле «${prefix}» не найдено`);
  return control as HTMLElement;
}

function setup(over: Partial<CalcRequest> = {}, wagon: WagonInfo = WAGON) {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  const onMultiMode = vi.fn();
  const onSubmitMulti = vi.fn();
  render(
    <RequestForm
      req={req(over)} wagon={wagon} serverWagons={null}
      running={false} elapsedS={0}
      onChange={onChange} onSubmit={onSubmit} onCancel={onCancel}
      multiMode={false} onMultiMode={onMultiMode} onSubmitMulti={onSubmitMulti}
    />,
  );
  return { onChange, onSubmit, onCancel, onMultiMode,
onSubmitMulti };
}

describe("RequestForm — типовые комплекты", () => {
  // типовые комплекты живут в меню «+ Груз» → «Типовой комплект»
  async function openTemplates() {
    await userEvent.click(screen.getByRole("button", { name: "Добавить груз" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Типовой комплект/ }));
  }

  it("выбор комплекта заполняет форму его местами и вагоном", async () => {
    const { onChange } = setup();
    await openTemplates();
    await userEvent.click(screen.getByRole("button", { name: /Рулоны стали — полувагон/ }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        wagon_id: "12-132",
        items: [expect.objectContaining({ type_id: "coil-2t", mass:  2000,
quantity:
10 })],
      }),
    );
  });

  it("после выбора комплекта строка статуса показывает заполненный комплект", async () => {
    // обратная связь о заполнении — строка статуса над списком позиций:
    // число типов, мест и масса комплекта видны сразу после выбора
    const { box, rerenderWith } = mount();
    await openTemplates();
    await userEvent.click(screen.getByRole("button", { name: /Ящики на паллетах — крытый вагон/ }));
    rerenderWith(box.current);
    // boxes-covered: 2 типа, 20 + 40 = 60 мест, 20×80 + 40×20 = 2400 кг = 2.4 т
    expect(await screen.findByText(/2 типа · 60 мест/)).toBeInTheDocument();
  });

  it("закрытие меню без выбора форму не трогает", async () => {
    const { onChange } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Добавить груз" }));
    await userEvent.keyboard("{Escape}");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("список комплектов описан словами, без кодов", async () => {
    setup();
    await openTemplates();
    const items = document.querySelectorAll(".add-cargo-preset");
    expect(items.length).toBeGreaterThanOrEqual(3);
    for (const b of items) expect(b.textContent ?? "").toMatch(/[А-Яа-я]/);
  });
});

describe("RequestForm — выбор вагона, цель, лимит, seed", () => {
  it("смена модели вагона отдаёт новый wagon_id", async () => {
    const { onChange } = setup();
    const select = field("Вагон");
    await userEvent.selectOptions(select, "13-401");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ wagon_id:
"13-401" }));
  });

  it("пустой выбор модели не стирает wagon_id (v98)", async () => {
    // пока список моделей догружается с сервера, браузер сбрасывает контролируемый
    // select в пустую строку: панель уходила в «Модель вагона «» недоступна» и
    // теряла форму — выбранную модель не подменяем
    const { onChange } = setup();
    onChange.mockClear();
    // браузер сам сбрасывает контролируемый select в пустую строку, когда значение
    // не нашлось среди опций: изменение приходит уже с пустым target.value
    fireEvent.change(field("Вагон"), { target: { value: "" } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("цель: переключение на fit_all", async () => {
    const { onChange } = setup();
    await userEvent.selectOptions(field("Цель"), "fit_all");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ goal:
"fit_all" }));
  });

  it("время на расчёт: пустое поле → 0 (сервер ответит 422)", async () => {
    const { onChange } = setup();
    const input = field("Время на расчёт");
    await userEvent.clear(input);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ time_limit_s:
0 }));
  });

  it("повторяемость: очистка → undefined (случайный каждый раз)", () => {
    let current = req();
    const onChange = vi.fn((u:
unknown) => {
      current = typeof u === "function"
        ? (u as (p:
CalcRequest) =>
CalcRequest)(current)
        :
(u as CalcRequest);
    });
    render(
      <RequestForm
        req={current} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    fireEvent.change(field("Повторяемость"), { target:
{ value:
"" } });
    expect(current.seed).toBeUndefined();
  });

  it("повторяемость: ввод числа → число", () => {
    let current = req();
    const onChange = vi.fn((u:
unknown) => {
      current = typeof u === "function"
        ? (u as (p:
CalcRequest) =>
CalcRequest)(current)
        :
(u as CalcRequest);
    });
    render(
      <RequestForm
        req={current} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    fireEvent.change(field("Повторяемость"), { target:
{ value:
"42" } });
    expect(current.seed).toBe(42);
  });
});

describe("RequestForm — грузы, пресеты, сцеп, контейнер, мультирежим", () => {
  // справочник живёт в меню «+ Груз» → «Из справочника»: поиск + чипы категорий
  async function openCatalog() {
    await userEvent.click(screen.getByRole("button", { name: "Добавить груз" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Из справочника/ }));
  }

  it("готовый груз из справочника добавляется в комплект", async () => {
    const { onChange } = setup({ items: [] });
    await openCatalog();
    await userEvent.click(screen.getByRole("option", { name: /Ящик 600×400×400/ }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      items: [expect.objectContaining({ type_id: "box-600x400x400" })],
    }));
  });

  it("добавленный пресет сопровождается описанием словами", async () => {
    setup({ items: [] });
    await openCatalog();
    // описание пресета — словами, без кодов: что это и куда везти
    const preset = screen.getByRole("option", { name: /Ящик 600×400×400/ });
    expect(preset.getAttribute("title")).toMatch(/крытом вагоне или полувагоне/);
  });

  it("варианты справочника несут описание во всплывающей подсказке", async () => {
    setup();
    await openCatalog();
    const option = screen.getByRole("option", { name: /Контейнер 20 футов/ });
    expect(option.getAttribute("title")).toMatch(/платформе/);
    expect(option.textContent).toContain("Контейнер 20 футов");
  });


  it("копирование карточки дублирует размеры и массу, имя отличается", async () => {
    const { box } = mount();
    const src = box.current.items[0];
    await userEvent.click(screen.getByRole("button", { name: /копировать груз/ }));
    // те же размеры, масса и количество; имя на одно отличающееся — дубль
    // имён валидация зовёт ошибкой и блокирует расчёт
    expect(box.current.items).toEqual([src, { ...src, type_id: `${src.type_id} (копия)` }]);
  });

  it("вторая копия не повторяет имя первой", async () => {
    const { box } = mount();
    await userEvent.click(screen.getByRole("button", { name: /копировать груз/ }));
    await userEvent.click(screen.getAllByRole("button", { name: /копировать груз/ })[0]);
    const names = box.current.items.map((i) => i.type_id);
    expect(new Set(names).size).toBe(names.length);
  });

  it("«+ Груз» подписан, что произойдёт при нажатии", () => {
    setup({ items: [] });
    const addBtn = screen.getByRole("button", { name: "Добавить груз" });
    expect(addBtn.getAttribute("title")).toContain("добавить в комплект ещё один тип груза");
  });

  it("показан вес комплекта и грузоподъёмность вагона", async () => {
    // комплект 200 кг из 68 т — строка статуса над списком позиций
    setup();
    expect(await screen.findByText(/0\.2 \/ 68 т/)).toBeInTheDocument();
  });

  it("нечисловая масса не ломает подсчёт веса комплекта", async () => {
    // NaN массы трактуем как ноль: подсказка показывает вес только от числовых позиций
    setup({ items: [{ type_id: "a", length: 600, width: 400, height: 400, mass: Number.NaN, quantity: 10, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }] });
    // вес нулевой — подсказки об остатке нет вовсе
    expect(screen.queryByText(/Вес комплекта|Перегруз/)).not.toBeInTheDocument();

    // нечисловое количество тоже не ломает подсчёт
    setup({ items: [{ type_id: "a", length: 600, width: 400, height: 400, mass: 20, quantity: Number.NaN, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }] });
    expect(screen.queryByText(/Вес комплекта|Перегруз/)).not.toBeInTheDocument();
  });

  it("перегруз назван причиной и последствием для сервера", async () => {
    // 100 шт × 1000 кг = 100 т при грузоподъёмности 68 т
    setup({ items: [{ type_id: "a", length: 600, width: 400, height: 400, mass: 1000, quantity: 100, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }] });
    const warn = await screen.findByText(/Перегруз 32\.0 т/);
    expect(warn.textContent).toMatch(/уменьшите массу или число мест/);
    expect(warn.textContent).toMatch(/сервер откажет в расчёте/);
    // предупреждение выделено чипом warn, а не тихим hint
    expect(warn.closest(".warn-chip")).not.toBeNull();
  });

  it("«+ Груз» → «Пустая позиция» добавляет пустую карточку", async () => {
    const { onChange } = setup({ items: [] });
    await userEvent.click(screen.getByRole("button", { name: "Добавить груз" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Пустая позиция/ }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      items: [expect.objectContaining({ type_id: "" })],
    }));
  });

  it("«+ Груз» на цистерне сразу ставит принимаемую категорию (приёмка блока ввода)", async () => {
    // приёмка: новая карточка на цистерне получала тарно-штучный груз — матрица
    // «груз → вагон» его отвергает, и пользователь видел блокирующую ошибку,
    // не введя ни одного поля. Категория по умолчанию берётся из списка модели
    const onChange = vi.fn();
    render(
      <RequestForm
        req={req({ items: [] })} wagon={TANK} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
        allowedCategories={["liquid"]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Добавить груз" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Пустая позиция/ }));
    const call = onChange.mock.calls.at(-1)?.[0] as CalcRequest | undefined;
    const added = call?.items?.at(-1);
    expect(added?.category, "категория новой карточки").toBe("liquid");
  });

  it("«+ Груз» без сужения списка оставляет категорию по умолчанию", async () => {
    // крытый вагон принимает тарно-штучный груз — значение по умолчанию верно
    const { onChange } = setup({ items: [] });
    await userEvent.click(screen.getByRole("button", { name: "Добавить груз" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Пустая позиция/ }));
    const call = onChange.mock.calls.at(-1)?.[0] as CalcRequest | undefined;
    expect(call?.items?.at(-1)?.category).toBe("tarno-shtuchny");
  });

  it("удаление карточки груза", async () => {
    const { onChange } = setup();
    await userEvent.click(screen.getByRole("button", { name:
/удалить/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ items:
[] }));
  });

  it("сцеп сбрасывается, когда длинномерный груз удалён (иначе расчёт уйдёт на сцеп)", async () => {
    // форма помнит coupling после удаления длинномера — запрос уходил бы на
    // сцеп из двух вагонов, хотя груз уже в пределах одного: план рисовался
    // вдвое ниже на бумаге, а расчёт считал лишний вагон
    const { box, onChange, rerenderWith } = mount({
      items: [
        { type_id: "rail", length: 20000, width: 1500, height: 1500, mass: 5000, quantity: 1,
          stackable: false, max_load_on_top: 0, kind: "long", category: "long",
          allowed_orientations: ["xyz"] },
      ],
      coupling: { wagons:  2, support: "two", cover_platforms:  2 },
    });
    expect(box.current.coupling?.wagons).toBe(2);
    // длинномер удалили — сцеп обязан уйти из запроса. Форма применяет onChange
    // через родителя, поэтому перемонтируем с результатом вызова
    await userEvent.click(screen.getByRole("button", { name: /удалить/i }));
    const call = onChange.mock.calls.at(-1)?.[0];
    const next = typeof call === "function" ? call(box.current) : call;
    box.current = next;
    // применяем результат onChange и перемонтируем форму с новым запросом
    rerenderWith(box.current);
    expect(box.current.items).toHaveLength(0);
    expect(box.current.coupling).toBeUndefined();
  });

  it("сцеп: поля длиномера меняют coupling", async () => {
    const { box } = mount({
      items:
[{ type_id:
"rail", length:
20000, width:
1500, height:
1500, mass:
5000, quantity:
1,
        stackable:
false, max_load_on_top:
0, kind:
"long", category:
"long",
        allowed_orientations:
["xyz"] }],
    });
    fireEvent.change(field("Вагонов в сцепе"), { target:
{ value:
"3" } });
    expect(box.current.coupling?.wagons).toBe(3);
  });

  it("сцеп: опора и турникет выбираются из списка", async () => {
    const { box } = mount({
      items:
[{ type_id:
"rail", length:
20000, width:
1500, height:
1500, mass:
5000, quantity:
1,
        stackable:
false, max_load_on_top:
0, kind:
"long", category:
"long",
        allowed_orientations:
["xyz"] }],
      coupling: undefined,
    });
    await userEvent.selectOptions(field("Опора") as
HTMLSelectElement, "one");
    expect(box.current.coupling?.support).toBe("one");
    await userEvent.selectOptions(field("Турникет") as
HTMLSelectElement, "movable");
    expect(box.current.coupling?.turntable).toBe("movable");
    fireEvent.change(field("Платформ прикрытия"), { target:
{ value:
"1" } });
    expect(box.current.coupling?.cover_platforms).toBe(1);
  });

  it("зазор между вагонами сцепа уходит в запрос (v143)", () => {
    // сервер принимает inter_wagon_gap_mm (v281), панель его не отправляла:
    // место над зазором пола не имеет — норма размещения считает по этому числу
    const { box } = mount({
      items: [{ type_id: "rail", length: 20000, width: 1500, height: 1500, mass: 5000, quantity: 1,
        stackable: false, max_load_on_top: 0, kind: "long", category: "long",
        allowed_orientations: ["xyz"] }],
      coupling: undefined,
    });
    fireEvent.change(field("Зазор между вагонами"), { target: { value: "300" } });
    expect(box.current.coupling?.inter_wagon_gap_mm).toBe(300);
    // пустое поле — ноль (вагоны сцепа стык в стык), а не undefined и не NaN
    fireEvent.change(field("Зазор между вагонами"), { target: { value: "" } });
    expect(box.current.coupling?.inter_wagon_gap_mm).toBe(0);
  });

  it("контейнер: выбор и сброс значения", async () => {
    const { box } = mount();
    const sel = field("Контейнер") as
HTMLSelectElement;
    await userEvent.selectOptions(sel,
"cont-20ft-iso");
expect(box.current.container_id).toBe("cont-20ft-iso");
await userEvent.selectOptions(sel,
"");
expect(box.current.container_id).toBeUndefined();
});

it(
"кнопка рассчёта заблокирована при ошибках формы",
() => {
setup({ time_limit_s:0 });
const btn = screen.getByRole("button", { name:/Рассчитать/ });
expect(btn).toBeDisabled();
});

it(
"режим работы: «Считаем…» и «Отменить»",
async () => {
const onCancel = vi.fn();
render(
<RequestForm req={req()} wagon={WAGON} serverWagons={null}
running={true} elapsedS={7}
onChange={vi.fn()} onSubmit={vi.fn()} onCancel={onCancel}
multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()} />
);
expect(screen.getByText(/Считаем… 7 с/)).toBeInTheDocument();
await userEvent.click(screen.getByRole("button", { name:/Отменить/ }));
expect(onCancel).toHaveBeenCalled();
});
});

describe("RequestForm — карточка груза, полувагон, предупреждения, отправка", () => {
  it("правка поля карточки груза идёт через updateItem", async () => {
    const { box } = mount();
    const length = field("Длина");
    fireEvent.change(length, { target:
{ value:
"900" } });
    expect(box.current.items[0].length).toBe(900);
    // остальные поля карточки не затёрты
    expect(box.current.items[0].width).toBe(400);
  });

  it("полувагон: блок характеристик со стенками", () => {
    const gondola = WAGONS["12-132"];
    render(
      <RequestForm req={req()} wagon={gondola} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    expect(screen.getByText(/габариты кузова полувагона/)).toBeInTheDocument();
    expect(screen.getByText(/габариты кузова полувагона/).textContent).toContain("стенок");
  });

  it("платформа: блок характеристик пола и борта", () => {
    render(
      <RequestForm req={req()} wagon={WAGONS["13-401"]} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    expect(screen.getByText(/габариты пола платформы/)).toBeInTheDocument();
    expect(screen.getByText(/высота борта/)).toBeInTheDocument();
  });

  it("предупреждение о незаполненной нагрузке сверху выводится", () => {
    render(
      <RequestForm
        req={req({ items:
[{ type_id:
"box", length:
600, width:
400, height:
400, mass:
20, quantity:
1,
          stackable:
true, max_load_on_top:
null, kind:
"box", category:
"tarno-shtuchny",
          allowed_orientations:
["xyz"] }] })}
        wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    // текст встречается и в ошибке у поля, и в сводке в футере — обе показываем
    expect(screen.getAllByText(/не указана нагрузка сверху/).length).toBeGreaterThan(0);
  });

  it("отправка формы без ошибок вызывает onSubmit", async () => {
    const onSubmit = vi.fn();
render(
<RequestForm req=
{req()}
wagon=
{WAGON}
serverWagons=
{null}
running=
{false}
elapsedS=
{0}
onChange=
{vi.fn()}
onSubmit=
{onSubmit}
onCancel=
{vi.fn()}
multiMode=
{false}
onMultiMode=
{vi.fn()}
onSubmitMulti=
{vi.fn()}
/>,
);
await userEvent.click(
screen.getByRole(
"button",
{ name:/Рассчитать/
}));
expect(onSubmit).toHaveBeenCalled();
});

it(
"отправка формы с ошибками не вызывает onSubmit",
async () => {
const onSubmit = vi.fn();
render(
<RequestForm req=
{req({ time_limit_s:
0 })}
wagon=
{WAGON}
serverWagons=
{null}
running=
{false}
elapsedS=
{0}
onChange=
{vi.fn()}
onSubmit=
{onSubmit}
onCancel=
{vi.fn()}
multiMode=
{false}
onMultiMode=
{vi.fn()}
onSubmitMulti=
{vi.fn()}
/>,
);
await userEvent.click(
screen.getByRole(
"button",
{ name:/Рассчитать/
}));
expect(onSubmit).not.toHaveBeenCalled();
});
});

describe("RequestForm — справочник вагонов и подсказки формы", () => {
  it("неизвестная модель из /v1/wagons → группа «Другие»", () => {
    render(
      <RequestForm req={req()} wagon={WAGON} serverWagons={["11-217",
"99-999"]}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    const select = field("Вагон") as
HTMLSelectElement;
    const labels = Array.from(select.querySelectorAll("optgroup")).map((g) => g.label);
    expect(labels).toContain("Крытые вагоны");
    // неизвестный тип сервера — общим названием из словаря, без сырого кода
    expect(labels).toContain(OTHER_WAGONS);
    expect(labels.some((l) => l.includes("other"))).toBe(false);
    // модель без названия в справочнике — только её номер, как и в таблицах каталога
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options).toContain("99-999");
  });

  it("вагон без name в справочнике — подпись из модели", () => {
    const noName: WagonInfo = { ...WAGON, name:
undefined };
    render(
      <RequestForm req={req()} wagon={noName} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    expect(screen.getAllByText("11-217 (ящики, мешки, паллеты)").length).toBeGreaterThan(0);
  });

  it("повторяемость не задана — поле пустое", () => {
    render(
      <RequestForm req={{ ...req(), seed:
undefined }} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    expect((field("Повторяемость") as
HTMLInputElement).value).toBe("");
  });

  it("ошибка формы связывается с выбором контейнера (aria-describedby)", () => {
    render(
      <RequestForm req={{ ...req(), time_limit_s:
0 }} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={() => {}}
        multiMode onMultiMode={() => {}} onSubmitMulti={() => {}}
      />,
    );
    const select = field("Контейнер") as
HTMLSelectElement;
    expect(select.getAttribute("aria-describedby")).toBe("form-error");
  });

  it("чекбокс мультирежима переключается напрямую", () => {
    const onMultiMode = vi.fn();
render(
<RequestForm req=
{req()}
wagon=
{WAGON}
serverWagons=
{null}
running=
{false}
elapsedS=
{0}
onChange=
{vi.fn()}
onSubmit=
{vi.fn()}
onCancel=
{vi.fn()}
multiMode=
{false}
onMultiMode=
{onMultiMode}
onSubmitMulti=
{vi.fn()}
/>,
);
fireEvent.click(document.querySelector("#multi-mode") as HTMLElement);
expect(onMultiMode).toHaveBeenCalledWith(true);
});
});

describe("RequestForm — вагоны с неполными данными и сцеп", () => {
  const renderWith = (wagon: WagonInfo,
over: Partial<CalcRequest> =
{}) => {
    const onChange = vi.fn();
    render(
      <RequestForm req={req(over)} wagon={wagon} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    return { onChange };
  };

  it("крытый вагон без высоты кузова — прочерк в подсказке", () => {
    const noHeight: WagonInfo = { ...WAGON,
inner:
{ length:
13844, width:
2764 } };
    renderWith(noHeight);
    expect(document.body.textContent).toContain("×");
    expect(screen.getByText(/внутренние габариты/)).toBeInTheDocument();
  });

  it("полувагон без wall_height_mm — высота из inner.height", () => {
    const g: WagonInfo = { ...WAGONS["12-132"],
wall_height_mm:
undefined };
    renderWith(g);
    expect(screen.getByText(/габариты кузова полувагона/)).toBeInTheDocument();
  });

  it("платформа без высоты борта — ноль в подсказке", () => {
    const p: WagonInfo = { ...WAGONS["13-401"],
board_height_mm:
undefined };
    renderWith(p);
    expect(screen.getByText(/высота борта/)).toBeInTheDocument();
  });

  it("сцеп с частично заданными параметрами — значения из запроса", () => {
    const { onChange } = renderWith(WAGON,
{
      items:
[{ type_id:
"rail", length:
20000, width:
1500, height:
1500, mass:
5000, quantity:
1,
        stackable:
false, max_load_on_top:
0, kind:
"long", category:
"long",
        allowed_orientations:
["xyz"] }],
      coupling: { wagons:
3, support:
"one", cover_platforms:
1 },
    });
    expect((field("Вагонов в сцепе") as
HTMLInputElement).value).toBe("3");
    expect((field("Опора") as
HTMLSelectElement).value).toBe("one");
    expect((field("Платформ прикрытия") as
HTMLInputElement).value).toBe("1");
    // турникет не задан — значение по умолчанию
    expect((field("Турникет") as
HTMLSelectElement).value).toBe("fixed");
    void onChange;
});

it(
"правка поля во второй карточке не задевает первую",
() => {
const { box } = mount({
items:[
{ type_id:"a", length:600, width:400, height:400, mass:20,
quantity:1,
stackable:true,
max_load_on_top:200,
kind:"box",
category:"tarno-shtuchny",
allowed_orientations:["xyz"] },
{ type_id:"b", length:800, width:500, height:500, mass:30,
quantity:2,
stackable:true,
max_load_on_top:200,
kind:"box",
category:"tarno-shtuchny",
allowed_orientations:["xyz"] },
] });
// поля «Длина» обеих карточек груза
const lengthInputs = Array.from(document.querySelectorAll('input[type="number"]'))
  .filter((i) => i.closest("label")?.textContent?.includes("Длина"));
expect(lengthInputs).toHaveLength(2);
fireEvent.change(lengthInputs[1], { target:{ value:"700" } });
expect(box.current.items[1].length).toBe(700);
expect(box.current.items[0].length).toBe(600);
});

it(
"пустой комплект в мультирежиме — кнопка заблокирована",
() => {
render(
<RequestForm req=
{req({ items:[]
})}
wagon=
{WAGON}
serverWagons=
{null}
running=
{false}
elapsedS=
{0}
onChange=
{vi.fn()}
onSubmit=
{vi.fn()}
onCancel=
{vi.fn()}
multiMode
onMultiMode=
{vi.fn()}
onSubmitMulti=
{vi.fn()}
/>,
);
expect(screen.getByRole(
"button",
{ name:/мин\. вагонов/
})).toBeDisabled();
});
});

describe("RequestForm — числовые поля и сцеп: граничные значения", () => {
  // длинномер для блока сцепа: тип обязателен по контракту CargoItem
  const LONG_ITEM: CargoItem[] = [{
    type_id:
"rail", length:
20000, width:
1500, height:
1500, mass:
5000, quantity:
1,
    stackable:
false, max_load_on_top:
0, kind:
"long", category:
"long",
    allowed_orientations:
["xyz"],
  }];

  it("время на расчёт: ввод числа → число", async () => {
    const { box } = mount();
    fireEvent.change(field("Время на расчёт"), { target:
{ value:
"45" } });
    expect(box.current.time_limit_s).toBe(45);
  });

  it("сцеп без заданных параметров: пустое значение → минимум", () => {
    const { box } = mount({ items:
LONG_ITEM });
    fireEvent.change(field("Вагонов в сцепе"), { target:
{ value:
"" } });
    expect(box.current.coupling?.wagons).toBe(1);
    fireEvent.change(field("Платформ прикрытия"), { target:
{ value:
"" } });
    expect(box.current.coupling?.cover_platforms).toBe(0);
  });

  it("сцеп с заданными параметрами: турникет и платформы меняются", () => {
    const { box } = mount({
      items:
LONG_ITEM,
      coupling: { wagons:
2, support:
"two", cover_platforms:
2 },
    });
    fireEvent.change(field("Турникет"), { target:
{ value:
"movable" } });
    expect(box.current.coupling?.turntable).toBe("movable");
    fireEvent.change(field("Платформ прикрытия"), { target:
{ value:
"3" } });
    expect(box.current.coupling?.cover_platforms).toBe(3);
  });
});

describe("RequestForm — сцеп: все поля в обоих состояниях", () => {
  // длинномер для блока сцепа: тип обязателен по контракту CargoItem
  const LONG_ITEM: CargoItem[] = [{
    type_id:
"rail", length:
20000, width:
1500, height:
1500, mass:
5000, quantity:
1,
    stackable:
false, max_load_on_top:
0, kind:
"long", category:
"long",
    allowed_orientations:
["xyz"],
  }];

  it("без заданного сцепа: турникет и опора тоже создают объект", () => {
    const { box } = mount({ items:
LONG_ITEM });
    fireEvent.change(field("Турникет"), { target:
{ value:
"movable" } });
    expect(box.current.coupling?.turntable).toBe("movable");
    // прочие поля получены из значений по умолчанию
    expect(box.current.coupling?.wagons).toBe(2);
    expect(box.current.coupling?.support).toBe("two");
  });

  it("без сцепа: платформы прикрытия создают объект значениями по умолчанию", () => {
    const { box } = mount({ items:
LONG_ITEM });
    fireEvent.change(field("Платформ прикрытия"), { target:
{ value:
"3" } });
    expect(box.current.coupling?.cover_platforms).toBe(3);
    expect(box.current.coupling?.wagons).toBe(2);
    expect(box.current.coupling?.support).toBe("two");
  });

  it("с заданным сцепом: вагоны и опора меняются", () => {
    const { box } = mount({
      items:
LONG_ITEM,
      coupling: { wagons:
2, support:
"two", cover_platforms:
2 },
    });
    fireEvent.change(field("Вагонов в сцепе"), { target:
{ value:
"4" } });
    expect(box.current.coupling?.wagons).toBe(4);
    fireEvent.change(field("Опора"), { target:
{ value:
"one" } });
    expect(box.current.coupling?.support).toBe("one");
    fireEvent.change(field("Платформ прикрытия"), { target:
{ value:
"" } });
    expect(box.current.coupling?.cover_platforms).toBe(0);
    fireEvent.change(field("Платформ прикрытия"), { target:
{ value:
"4" } });
    expect(box.current.coupling?.cover_platforms).toBe(4);
  });
});

describe("RequestForm — заблокированная форма объясняется", () => {
  it("ошибка в карточке груза дублируется на уровне формы", () => {
    render(
      <RequestForm
        req={req({ items:
[{ type_id:
"huge", length:
25000, width:
2000, height:
2000, mass:
5000,
          quantity:
1, stackable:
false, max_load_on_top:
0, kind:
"box",
          category:
"tarno-shtuchny", allowed_orientations:
["xyz"] }] })}
        wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Исправьте ошибки в карточках груза (1)");
    expect(alert.textContent).toContain("не влезает в вагон");
    // кнопка расчёта выключена и подписана
    expect(screen.getByRole("button", { name:
/Рассчитать/ })).toBeDisabled();
  });

  it("предупреждения не показываются, пока есть blocking-ошибки", () => {
    render(
      <RequestForm
        req={req({ items:
[{ type_id:
"huge", length:
25000, width:
2000, height:
2000,
          mass:
5000, quantity:
1, stackable:
false, max_load_on_top:
null,
          kind:
"box", category:
"tarno-shtuchny", allowed_orientations:
["xyz"] }] })}
        wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
    // предупреждение про нагрузку сверху не должно конкурировать с ошибкой
    expect(screen.queryByText(/не указана нагрузка сверху/)).toBeNull();
  });
});

describe("RequestForm — специализированные вагоны", () => {
  const renderWith = (wagon: WagonInfo) => {
    render(
      <RequestForm req={req()} wagon={wagon} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
  };

  it("цистерна: подсказка про котёл и объём, без двери", () => {
    renderWith({
      wagon_id:
"15-1755", name:
"Цистерна 15-1755", type:
"tank", tank:
true,
      inner:
{ length:
11200, width:
3200, height:
3200 },
      payload_t:
68, tank_volume_m3:
125,
    });
    expect(screen.getByText(/габариты котла цистерны/)).toBeInTheDocument();
    expect(screen.getByText(/Объём котла/)).toBeInTheDocument();
    expect(screen.queryByText(/дверной проём/)).not.toBeInTheDocument();
  });

  it("хоппер: подсказка про бункеры и объём кузова", () => {
    renderWith({
      wagon_id:
"19-752", name:
"Хоппер 19-752", type:
"hopper", hopper:
true,
      inner:
{ length:
10700, width:
3240, height:
4565 },
      payload_t:
70, hopper_volume_m3:
94,
    });
    expect(screen.getByText(/габариты кузова хоппера/)).toBeInTheDocument();
    expect(screen.getByText(/Объём кузова/)).toBeInTheDocument();
  });

  it("думпкар: подсказка про сыпучий груз без отдельных мест", () => {
    renderWith({
      wagon_id: "31-673", name: "Думпкар 31-673", type: "open", open_kind: "dumpcar",
      inner: { length: 12000, width: 3200 },
      payload_t: 66, tare_t: 28,
    });
    expect(screen.getByText(/габариты кузова думпкара/)).toBeInTheDocument();
    expect(document.body.textContent).toContain("мест нет");
  });

  it("думпкар с объёмом кузова из паспорта — объём в подсказке", () => {
    renderWith({
      wagon_id: "32-6982", name: "Думпкар 32-6982", type: "open", open_kind: "dumpcar",
      inner: { length: 13500, width: 3200 },
      payload_t: 71, hopper_volume_m3: 42,
    });
    expect(screen.getByText(/Объём кузова/).textContent).toContain("42");
  });
});

describe("RequestForm — цистерна и хоппер без объёма в паспорте", () => {
  const renderWith = (wagon: WagonInfo) => {
    render(
      <RequestForm req={req()} wagon={wagon} serverWagons={null}
        running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()}
      />,
    );
  };

  it("цистерна без объёма котла — причина вместо прочерка (9 моделей на сервере)", () => {
    renderWith({
      wagon_id: "15-xxx", type: "tank",
      inner: { length: 11200, width: 3200 }, payload_t: 68,
    });
    // прочерк выглядел как «объём равен нулю» — теперь видно, что значение не опубликовано
    expect(screen.getByText(/Объём котла/).textContent).not.toContain("— м³");
    expect(screen.getByText(/Объём котла не опубликован/)).toBeInTheDocument();
    // высота кузова без паспортного значения — причина, а не ноль (v73)
    expect(screen.getByText(/габариты котла цистерны/).textContent).toContain("высота не опубликована");
    expect(screen.getByText(/габариты котла цистерны/).textContent).not.toContain("× 0 мм");
  });

  it("хоппер без объёма кузова — причина вместо прочерка", () => {
    renderWith({
      wagon_id: "19-xxx", type: "hopper",
      inner: { length: 10700, width: 3240 }, payload_t: 70,
    });
    expect(screen.getByText(/Объём кузова не опубликован/)).toBeInTheDocument();
    // высота кузова без паспортного значения — причина, а не ноль (v73)
    expect(screen.getByText(/габариты кузова хоппера/).textContent).toContain("высота не опубликована");
    expect(screen.getByText(/габариты кузова хоппера/).textContent).not.toContain("× 0 мм");
  });
});

describe("RequestForm — габариты модели без опубликованной высоты (v73)", () => {
  const renderWith = (wagon: WagonInfo) => {
    render(
      <RequestForm req={req()} wagon={wagon} serverWagons={null} running={false} elapsedS={0}
        onChange={vi.fn()} onSubmit={vi.fn()} onCancel={vi.fn()}
        multiMode={false} onMultiMode={vi.fn()} onSubmitMulti={vi.fn()} />,
    );
  };

  it("крытый вагон без высоты кузова — причина вместо нуля", () => {
    renderWith({ ...WAGON, inner: { length: 13844, width: 2764 } });
    expect(document.body.textContent).toContain("высота не опубликована");
    expect(document.body.textContent).not.toContain("× 0 мм");
  });

  it("цистерна без высоты котла — причина вместо нуля", () => {
    renderWith({ ...WAGONS["15-1755"], inner: { length: 11200, width: 3200 } });
    expect(screen.getByText(/габариты котла цистерны/)).toBeInTheDocument();
    expect(document.body.textContent).toContain("высота не опубликована");
    expect(document.body.textContent).not.toContain("× 0 мм");
  });

  it("хоппер без высоты кузова — причина вместо нуля", () => {
    renderWith({ ...WAGONS["19-752"], inner: { length: 10700, width: 3240 } });
    expect(screen.getByText(/габариты кузова хоппера/)).toBeInTheDocument();
    expect(document.body.textContent).toContain("высота не опубликована");
    expect(document.body.textContent).not.toContain("× 0 мм");
  });
});
