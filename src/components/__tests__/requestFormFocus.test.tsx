// Фокус на действии формы: кнопка «Рассчитать» при запуске расчёта заменяется
// заблокированной, и без удержания фокуса клавиатурный пользователь оказывается
// в начале документа — проверяем переход фокуса на «Отменить» и обратно.
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { RequestForm } from "../RequestForm";
import type { CalcRequest, WagonInfo } from "../../api/types";
import { WAGONS } from "../../api/client";

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 5,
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
};

const WAGON: WagonInfo = WAGONS["11-217"];
const noop = () => {};

function form(running: boolean) {
  return (
    <RequestForm
      req={REQ}
      wagon={WAGON}
      serverWagons={null}
      running={running}
      elapsedS={running ? 3 : 0}
      onChange={noop}
      onSubmit={noop}
      onCancel={noop}
      multiMode={false}
      onMultiMode={noop}
      onSubmitMulti={noop}
    />
  );
}

describe("RequestForm — фокус на действии при расчёте", () => {
  it("старт расчёта переносит фокус на «Отменить», а не теряет его", () => {
    const view = render(form(false));
    view.rerender(form(true));
    expect(document.activeElement).toHaveTextContent("Отменить");
    expect(document.activeElement).not.toBe(document.body);
  });

  it("конец расчёта возвращает фокус на основное действие", () => {
    const view = render(form(true));
    view.rerender(form(false));
    expect(document.activeElement).toHaveTextContent("Рассчитать");
    expect(document.activeElement).not.toBe(document.body);
  });

  it("без смены running фокус не трогается", () => {
    const view = render(form(false));
    (document.activeElement as HTMLElement | null)?.blur();
    view.rerender(form(false));
    expect(document.activeElement).toBe(document.body);
  });

  it("мультивагонный режим тоже получает фокус после расчёта", () => {
    const view = render(
      <RequestForm
        req={REQ}
        wagon={WAGON}
        serverWagons={null}
        running
        elapsedS={2}
        onChange={noop}
        onSubmit={noop}
        onCancel={noop}
        multiMode
        onMultiMode={noop}
        onSubmitMulti={noop}
      />,
    );
    view.rerender(
      <RequestForm
        req={REQ}
        wagon={WAGON}
        serverWagons={null}
        running={false}
        elapsedS={0}
        onChange={noop}
        onSubmit={noop}
        onCancel={noop}
        multiMode
        onMultiMode={noop}
        onSubmitMulti={noop}
      />,
    );
    expect(document.activeElement).toHaveTextContent("Рассчитать (мин. вагонов)");
  });
});