// Карточка груза: интерактив — ввод значений, чекбокс, выбор формы, ориентации, удаление.
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { CargoItemCard } from "../CargoItemCard";
import type { CargoItem } from "../../api/types";
import type { FieldError } from "../../validation";

const ITEM: CargoItem = {
  type_id: "box-600x400x400",
  length: 600, width: 400, height: 400,
  mass: 20, quantity: 10, stackable: true, max_load_on_top: null,
  kind: "box", category: "tarno-shtuchny", allowed_orientations: [],
};

type Change = <K extends keyof CargoItem>(key: K, value: CargoItem[K]) => void;

function setup(overrides: Partial<CargoItem> = {}, errors: FieldError[] = []) {
  const onChange = vi.fn<Change>();
  const onPatch = vi.fn();
  const onRemove = vi.fn();
  render(
    <CargoItemCard item={{ ...ITEM, ...overrides }} index={2} errors={errors}
      onChange={onChange} onPatch={onPatch} onRemove={onRemove} />
  );
  return { onChange, onPatch, onRemove, user: userEvent.setup() };
}

// контролируемые поля восстанавливают значение пропса между нажатиями —
// поэтому величину задаём одним событием change
function setValue(el: HTMLElement, value: string) {
  fireEvent.change(el, { target: { value } });
}

describe("CargoItemCard: ввод названия и чисел", () => {
  it("ввод названия вызывает onChange(type_id) на каждое нажатие", async () => {
    const { onChange, user } = setup();
    await user.clear(screen.getByRole("textbox"));
    await user.type(screen.getByRole("textbox"), "ab");
    // контролируемое поле возвращает значение пропса, поэтому каждый вызов —
    // текущее значение плюс один новый символ
    const typed = onChange.mock.calls
      .filter((c) => c[0] === "type_id")
      .map((c) => String(c[1]).slice(-1))
      .join("");
    expect(typed).toBe("ab");
  });

  it("замена названия целиком отдаёт новую строку", () => {
    const { onChange } = setup();
    setValue(screen.getByRole("textbox"), "ящик А");
    expect(onChange).toHaveBeenCalledWith("type_id", "ящик А");
  });

  it("очистка числового поля даёт 0", () => {
    const { onChange } = setup();
    setValue(screen.getByRole("spinbutton", { name: /Длина, мм/ }), "");
    expect(onChange).toHaveBeenCalledWith("length", 0);
  });

  it("ввод числа даёт Number", () => {
    const { onChange } = setup();
    setValue(screen.getByRole("spinbutton", { name: /Масса, кг/ }), "35");
    expect(onChange).toHaveBeenCalledWith("mass", 35);
  });

  it("пустое «нагр. сверху» даёт null", () => {
    const { onChange } = setup({ max_load_on_top: 200 });
    setValue(screen.getByRole("spinbutton", { name: /Нагрузка сверху/ }), "");
    expect(onChange).toHaveBeenCalledWith("max_load_on_top", null);
  });

  it("число в «нагр. сверху» даёт Number", () => {
    const { onChange } = setup({ max_load_on_top: null });
    setValue(screen.getByRole("spinbutton", { name: /Нагрузка сверху/ }), "500");
    expect(onChange).toHaveBeenCalledWith("max_load_on_top", 500);
  });
});

describe("CargoItemCard: чекбокс и удаление", () => {
  it("снятие галочки штабелируемости передаёт false", async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole("checkbox", { name: /можно ставить сверху/ }));
    expect(onChange).toHaveBeenCalledWith("stackable", false);
  });

  it("кнопка удаления вызывается с клавиатуры и имеет доступное имя", async () => {
    const { onRemove, user } = setup();
    const btn = screen.getByRole("button", { name: /^удалить груз/ });
    btn.focus();
    expect(btn).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

describe("CargoItemCard: выбор формы груза", () => {
  it("не-ящик одним патчем задаёт kind/category и сбрасывает штабелируемость", async () => {
    const { onPatch, user } = setup();
    await user.selectOptions(screen.getByRole("combobox", { name: /форма груза/ }), "container");
    expect(onPatch).toHaveBeenCalledWith({ kind: "container", category: "container", stackable: false, max_load_on_top: 0 });
  });

  it("возврат к ящику ставит категорию tarno-shtuchny и не сбрасывает поля", async () => {
    const { onPatch, user } = setup({ kind: "metal", category: "metal" });
    await user.selectOptions(screen.getByRole("combobox", { name: /форма груза/ }), "box");
    expect(onPatch).toHaveBeenCalledWith({ kind: "box", category: "tarno-shtuchny" });
    // ящик не сбрасывает штабелируемость — в патче его нет
    expect(onPatch).not.toHaveBeenCalledWith(expect.objectContaining({ stackable: false }));
  });

  it("select metal_form есть только у metal и отдаёт undefined для пустого варианта", async () => {
    setup();
    expect(screen.queryByRole("combobox", { name: /форма металла/ })).not.toBeInTheDocument();

    const metal = setup({ kind: "metal", category: "metal" });
    const form = screen.getByRole("combobox", { name: /форма металла/ });
    await metal.user.selectOptions(form, "");
    expect(metal.onChange).toHaveBeenCalledWith("metal_form", undefined);
  });

  it("форма металла bundle/sheet передаётся как есть", async () => {
    const metal = setup({ kind: "metal", category: "metal" });
    await metal.user.selectOptions(screen.getByRole("combobox", { name: /форма металла/ }), "sheet");
    expect(metal.onChange).toHaveBeenCalledWith("metal_form", "sheet");
  });
});

describe("CargoItemCard: ориентации и ошибки полей", () => {
  it("выбор ориентаций передаёт массив всех отмеченных значений", () => {
    const { onChange } = setup({ allowed_orientations: [] });
    const list = screen.getByRole("listbox", { name: /разрешить повороты/ }) as HTMLSelectElement;
    // в списке только повороты ядра (xyz/yxz): сервер отвечает 422 на остальные
    expect(Array.from(list.options).map((o) => o.value)).toEqual(["xyz", "yxz"]);
    Array.from(list.options).forEach((o) => { o.selected = o.value === "xyz" || o.value === "yxz"; });
    fireEvent.change(list);
    expect(onChange).toHaveBeenCalledWith("allowed_orientations", ["xyz", "yxz"]);
  });

  it("ошибка поля связана с input через aria-describedby", () => {
    const errors: FieldError[] = [{ item: 2, field: "length", message: "слишком длинно" }];
    setup({}, errors);
    const input = screen.getByRole("spinbutton", { name: /Длина, мм/ });
    expect(input).toHaveAttribute("aria-describedby", "err-2-length");
    expect(document.getElementById("err-2-length")).toHaveTextContent("слишком длинно");
    expect(input).toHaveClass("invalid");
  });

  it("ошибки другого груза не показываются", () => {
    const errors: FieldError[] = [{ item: 7, field: "length", message: "чужая ошибка" }];
    setup({}, errors);
    expect(screen.queryByText("чужая ошибка")).not.toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: /Длина, мм/ })).not.toHaveAttribute("aria-describedby");
  });
});
