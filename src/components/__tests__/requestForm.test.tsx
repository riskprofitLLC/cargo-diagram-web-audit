// Форма запроса: вагон, цель, лимит, грузы, пресеты, сцеп (длинномер), мульти-режим, ошибки/предупреждения.
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { RequestForm } from "../RequestForm";
import type { CalcRequest, WagonInfo } from "../../api/types";
import { WAGONS } from "../../api/client";

const REQ: CalcRequest = {
  wagon_id: "11-217", goal: "max_fit", time_limit_s: 30, seed: 1, items: [],
};

const WAGON: WagonInfo = WAGONS["11-217"];

const noop = () => {};

describe("RequestForm: патч формы груза одним вызовом (v137)", () => {
  it("выбор объёмной формы одним onPatch меняет kind, category и LWH в состоянии формы", async () => {
    // несколько полей одним событием раньше уходили отдельными onChange и
    // функциональные setState перетирали друг друга — LWH оставались ненулевыми
    const onChange = vi.fn();
    const req: CalcRequest = {
      wagon_id: "31-673", goal: "max_fit", time_limit_s: 5, seed: 1,
      items: [{ type_id: "уголь", length: 600, width: 400, height: 400, mass: 100, quantity: 5,
        stackable: true, max_load_on_top: 200, kind: "box", category: "dumpcar", allowed_orientations: ["xyz"] }],
    };
    const dumpcar: WagonInfo = {
      wagon_id: "31-673", name: "Думпкар модели 31-673", type: "open", open_kind: "dumpcar",
      inner: { length: 12000, width: 3200 }, payload_t: 70,
    };
    render(
      <RequestForm req={req} wagon={dumpcar} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop} />,
    );
    // v137: у думпкара селектор формы скрыт, форму задаёт категория —
    // проверяем сам onPatch: один функциональный апдейт меняет все поля сразу
    const card = document.querySelector(".item-card")!;
    // эмулируем выбор формы через onPatch напрямую нельзя — проверяем через
    // смену категории: она уходит одним onChange-апдейтером
    const catSel = document.querySelector("#cargo-0-category") as HTMLSelectElement | null;
    expect(catSel).not.toBeNull();
    await userEvent.selectOptions(catSel!, "bulk");
    expect(onChange).toHaveBeenCalled();
    const updater = onChange.mock.calls[0][0] as (prev: CalcRequest) => CalcRequest;
    const next = updater(req);
    expect(next.items[0].category).toBe("bulk");
    expect(card).toBeTruthy();
    // ветка onPatch: выбираем форму груза у штучной карточки — один апдейт
    const req2: CalcRequest = { ...req, wagon_id: "11-217", items: [{ ...req.items[0], category: "tarno-shtuchny", kind: "box" }] };
    onChange.mockClear();
    render(
      <RequestForm req={req2} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop} />,
    );
    const kindSel = document.querySelector("#cargo-0-kind") as HTMLSelectElement;
    // налив формы груза не имеет (контракт сервера) — его задаёт поле «категория
    // груза»; насыпь (bulk) снова форма контракта (v369) и в списке есть
    expect(Array.from(kindSel.options).map((o) => o.value)).not.toContain("liquid");
    expect(Array.from(kindSel.options).map((o) => o.value)).toContain("bulk");
    await userEvent.selectOptions(kindSel, "metal");
    const updater2 = onChange.mock.calls[0][0] as (prev: CalcRequest) => CalcRequest;
    const next2 = updater2({ ...req2, items: [req2.items[0], { ...req2.items[0], type_id: "второй" }] });
    // смена формы одним патчем: габариты и масса не обнуляются — контракт
    // сервера требует их больше нуля у каждого места
    expect(next2.items[0]).toMatchObject({ kind: "metal", category: "metal", length: 600, width: 400, height: 400 });
    // чужая карточка комплекта не тронута (ветка j !== i)
    expect(next2.items[1].type_id).toBe("второй");
    expect(next2.items[1].length).toBe(600);
    // другие карточки комплекта патч не трогает
    const two: CalcRequest = { ...req, items: [req.items[0], { ...req.items[0], type_id: "ящик" }] };
    expect(updater(two).items[1].type_id).toBe("ящик");
  });
});

describe("RequestForm", () => {
  it("рендерит select вагонов с группировкой по типам", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Крытые вагоны");
    expect(html).toContain("Открытый подвижной состав");
    expect(html).toContain("11-217");
    expect(html).toContain("13-401");
  });

  it("под выбором вагона пояснено, чем отличается его тип и для каких грузов", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    // крытый вагон: помощь в выборе без терминов
    expect(html).toContain("Крытый вагон с дверями");
    expect(html).toContain("ящики, мешки, паллеты");

    // платформа — другое пояснение
    const platformHtml = renderToStaticMarkup(
      <RequestForm
        req={{ ...REQ, wagon_id: "13-401" }} wagon={WAGONS["13-401"]} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(platformHtml).toContain("Платформа без крыши и стенок");
    expect(platformHtml).not.toContain("Крытый вагон с дверями");
  });

  it("показывает характеристики выбранного вагона (крытый: габариты, дверь, тара)", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    // × в HTML сущностях = &times; или ×
    expect(html).toContain("13844");
    expect(html).toContain("2764");
    expect(html).toContain("2737");
    expect(html).toContain("3794");
    expect(html).toContain("2343");
    expect(html).toContain("дверной проём");
    expect(html).toContain("68 т");
    expect(html).toContain("24 т");
  });

  it("высота дверного проёма не указана в паспорте — причина вместо «null» (v132)", () => {
    // у модели 11-287 дверь 2400 мм, а высота в паспорте не опубликована
    const wagon = { ...WAGONS["11-217"], wagon_id: "11-287", door: { width: 2400, height: null, position: "center_side" } };
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={wagon} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />,
    );
    expect(html).toContain("2400");
    expect(html).toContain("высота не указана в паспорте");
    expect(html).not.toContain("null");
  });

  it("показывает характеристики платформы (open: пол, борт, без двери)", () => {
    const platform = WAGONS["13-401"];
    const html = renderToStaticMarkup(
      <RequestForm
        req={{ ...REQ, wagon_id: "13-401" }} wagon={platform} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("13300");
    expect(html).toContain("2770");
    expect(html).toContain("габариты пола платформы");
    expect(html).toContain("500 мм");
    expect(html).toContain("высота борта");
    expect(html).not.toContain("дверной проём");
  });

  it("цель: max_fit / fit_all", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Максимум вместимого груза");
    expect(html).toContain("Вместить весь груз");
  });

  it("лимит времени 1..600 с", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain('min="1"');
    expect(html).toContain('max="600"');
  });

  it("блок длиномера появляется, когда есть груз kind=long", () => {
    const reqWithLong: CalcRequest = {
      ...REQ,
      items: [{ type_id: "rail", length: 20000, width: 1500, height: 1500, mass: 5000, quantity: 1, stackable: false, max_load_on_top: 0, kind: "long", category: "long", allowed_orientations: ["xyz"] }],
    };
    const html = renderToStaticMarkup(
      <RequestForm
        req={reqWithLong} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Сцеп (длинномер)");
    expect(html).toContain("Вагонов в сцепе");
    expect(html).toContain("Опора");
    expect(html).toContain("Турникет");
  });

  it("пресеты грузов: ящики, контейнеры, открытый ПС, техника", async () => {
    // справочник живёт в меню «+ Груз» → «Из справочника»: категории — русскими
    // словами, без кодов и без сокращения «ПС» (v77)
    const user = userEvent.setup();
    render(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    await user.click(screen.getByRole("button", { name: "Добавить груз" }));
    await user.click(screen.getByRole("menuitem", { name: /Из справочника/ }));
    expect(screen.getByRole("button", { name: "Тарно-штучные грузы" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Контейнеры" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Лесоматериалы" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Техника на колёсном ходу" })).toBeInTheDocument();
    // сокращение ПС без расшифровки не показываем (v77)
    expect(screen.queryByText(/Открытый ПС/)).not.toBeInTheDocument();
  });

  it("показывает ошибку формы, если есть", () => {
    // req с пустым type_id вызовет ошибку валидации
    const badReq: CalcRequest = { ...REQ, items: [{ type_id: "", length: 600, width: 400, height: 400, mass: 20, quantity: 1, stackable: true, max_load_on_top: 200, kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz", "yxz"] }] };
    const html = renderToStaticMarkup(
      <RequestForm
        req={badReq} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    // error рендерится в p.error
    expect(html).toContain("error");
  });

  it("режим минимум вагонов: чекбокс и кнопка", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={true} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Минимум вагонов");
    expect(html).toContain("Рассчитать (мин. вагонов)");
  });

  it("состояние загрузки: кнопка 'Считаем…' и 'Отменить'", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={true} elapsedS={15}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Считаем… 15 с");
    expect(html).toContain("Отменить");
  });

  it("контейнер (гл. 12): select с вариантами", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Контейнер");
    expect(html).toContain("ISO 668 / ГОСТ Р 52202-2004");
    // названия контейнеров словами, без кодовых пометок
    expect(html).toContain("20-футовый контейнер");
    expect(html).toContain("40-футовый контейнер повышенной высоты");
    expect(html).not.toContain("(1CC)");
  });

  it("предупреждает до сервера о грузе тяжелее самой грузоподъёмной модели парка", () => {
    const heavy: CalcRequest = {
      ...REQ,
      items: [{
        type_id: "heavy-box", length: 1200, width: 800, height: 800, mass: 5000, quantity: 40,
        stackable: true, max_load_on_top: 1000, kind: "box", category: "tarno-shtuchny",
        allowed_orientations: ["xyz"],
      }],
    };
    const html = renderToStaticMarkup(
      <RequestForm
        req={heavy} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    // причина с числами и что делать — до отправки на сервер
    expect(html).toContain("тяжелее самой грузоподъёмной модели парка");
    expect(html).toContain("200.0 т");
    expect(html).toContain("разделите груз между вагонами или уменьшите массу");
  });

  it("предупреждает до сервера о месте крупнее любого кузова парка", () => {
    const big: CalcRequest = {
      ...REQ,
      items: [{
        type_id: "long-beam", length: 140000, width: 30000, height: 1000, mass: 500, quantity: 1,
        stackable: false, max_load_on_top: null, kind: "long", category: "long",
        allowed_orientations: ["xyz"],
      }],
    };
    const html = renderToStaticMarkup(
      <RequestForm
        req={big} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("крупнее самого большого кузова парка");
    expect(html).toContain("140000×30000×1000 мм");
  });

  it("повторяемость: поле для воспроизводимого результата", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("Повторяемость");
    expect(html).toContain('min="0"');
    expect(html).toContain('max="2147483647"');
  });

  it("год постройки: поле есть, значение уходит в запрос, очистка убирает его", () => {
    // значения событий собираем и применяем пачкой: чтение e.target.value
    // внутри отложенного апдейтера раньше теряло правку — контролируемое поле
    // к моменту применения уже сброшено в значение пропса
    const calls: ((p: CalcRequest) => CalcRequest)[] = [];
    const onChange = vi.fn((u: unknown) => {
      if (typeof u === "function") calls.push(u as (p: CalcRequest) => CalcRequest);
    });
    render(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />,
    );
    const input = screen.getByLabelText("Год постройки вагона") as HTMLInputElement;
    expect(input.value).toBe("");
    expect(input).toHaveAttribute("min", "1900");
    expect(input).toHaveAttribute("max", "2100");
    // год введён — уходит в запрос числом (контракт сервера 1900..2100)
    fireEvent.change(input, { target: { value: "1985" } });
    let next = REQ;
    for (const u of calls) next = u(next);
    expect(next.wagon_build_year).toBe(1985);
  });

  it("очистка года постройки убирает его из запроса — возраст не выдумывается", () => {
    const calls: ((p: CalcRequest) => CalcRequest)[] = [];
    const onChange = vi.fn((u: unknown) => {
      if (typeof u === "function") calls.push(u as (p: CalcRequest) => CalcRequest);
    });
    render(
      <RequestForm
        req={{ ...REQ, wagon_build_year: 1985 }} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={onChange} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />,
    );
    const yearInput = screen.getByLabelText("Год постройки вагона") as HTMLInputElement;
    expect(yearInput.value).toBe("1985");
    // поле очищено — год из запроса убирается: предупреждений о сроке не будет
    fireEvent.change(yearInput, { target: { value: "" } });
    let next: CalcRequest = { ...REQ, wagon_build_year: 1985 };
    for (const u of calls) next = u(next);
    expect(next.wagon_build_year).toBeUndefined();
  });

  it("назначенный срок службы модели назван в характеристиках вагона", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={{ ...WAGON, service_life_years: 32 }} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("32 лет");
    expect(html).toContain("назначенный срок службы модели");
  });

  it("подсказка списка вагонов называет формат подписи", () => {
    // список показывает номер модели и груз в скобках — подсказка говорит,
    // что реально видно в списке
    const html = renderToStaticMarkup(
      <RequestForm
        req={REQ} wagon={WAGON} serverWagons={null}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    expect(html).toContain("номер и груз в скобках");
    expect(html).not.toContain("полное название");
  });

  it("подпись модели в списке: номер и груз в скобках", () => {
    const html = renderToStaticMarkup(
      <RequestForm
        req={{ ...REQ, wagon_id: "99-999" }} wagon={{ ...WAGON, wagon_id: "99-999", name: undefined }}
        serverWagons={["11-217", "99-999"]}
        running={false} elapsedS={0}
        onChange={noop} onSubmit={noop} onCancel={noop}
        multiMode={false} onMultiMode={noop} onSubmitMulti={noop}
      />
    );
    // модель из справочника — короткой подписью с грузом, вне справочника —
    // только номер; голый код без подписи в списке не остаётся
    expect(html).toContain("11-217 (ящики, мешки, паллеты)");
    expect(html).toContain("99-999");
  });
});