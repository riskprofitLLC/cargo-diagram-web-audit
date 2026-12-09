// v116: покрытие веток формы груза после влития kind-полей (wheeled-поля, liquid/bulk патч)
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { CargoItemCard } from "../CargoItemCard";
import type { CargoItem } from "../../api/types";
import type { FieldError } from "../../validation";

const ITEM: CargoItem = {
  type_id: "t", length: 1000, width: 500, height: 500, mass: 1000, quantity: 1,
  stackable: true, max_load_on_top: 500, kind: "wheeled", category: "wheeled",
  allowed_orientations: ["xyz"],
};

function setup(overrides: Partial<CargoItem> = {}) {
  const onChange = vi.fn();
  const onPatch = vi.fn();
  render(<CargoItemCard item={{ ...ITEM, ...overrides }} index={0} errors={[] as FieldError[]}
    onChange={onChange} onPatch={onPatch} onRemove={() => {}} categoryEditable />);
  return { onChange, onPatch, user: userEvent.setup() };
}

describe("v116: wheeled-поля формы груза", () => {
  it("тип колёс, тормоза, диаметр, нагрузка отдают onChange", async () => {
    const { onChange, user } = setup({ wheel_type: "steel" });
    await user.selectOptions(screen.getByLabelText(/тип колёс/), "steel");
    expect(onChange).toHaveBeenCalledWith("wheel_type", "steel");
    fireEvent.click(screen.getByLabelText(/есть тормоза/));
    expect(onChange).toHaveBeenCalledWith("has_brakes", true);
    fireEvent.change(screen.getByLabelText(/диаметр колеса/), { target: { value: "800" } });
    expect(onChange).toHaveBeenCalledWith("wheel_diameter_mm", 800);
    fireEvent.change(screen.getByLabelText(/нагрузка на колесо/), { target: { value: "5.5" } });
    expect(onChange).toHaveBeenCalledWith("wheel_load_t", 5.5);
    // гребни видны только для стальных колёс
    fireEvent.click(screen.getByLabelText(/гребни на ободе/));
    expect(onChange).toHaveBeenCalledWith("has_ridges", false);
  });

  it("liquid/bulk категория уходит одним патчем с формой box и сохранёнными габаритами", async () => {
    // контракт сервера: kind liquid/bulk не принимается (форма — box), габариты
    // и масса обязаны остаться больше нуля — иначе заявка уходит в 422
    const { onPatch, user } = setup({ kind: "box", category: "tarno-shtuchny" });
    await user.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "bulk");
    expect(onPatch).toHaveBeenCalledWith(expect.objectContaining({
      category: "bulk", kind: "box",
      stackable: false, max_load_on_top: 0 }));
    const patch = onPatch.mock.calls[0][0] as Record<string, unknown>;
    expect(patch.length).toBeUndefined();
    expect(patch.mass).toBeUndefined();
  });
});

describe("v116: прочие ветки формы", () => {
  it("обычная категория уходит через onChange", async () => {
    const { onChange, user } = setup({ kind: "box", category: "tarno-shtuchny" });
    await user.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "metal");
    expect(onChange).toHaveBeenCalledWith("category", "metal");
  });

  it("в списке форм нет наливного варианта — это категория, не форма", async () => {
    // налив формы груза не имеет (контракт сервера), его задаёт поле «категория
    // груза»; насыпь (bulk) снова форма контракта (v369)
    const { user } = setup({ kind: "box", category: "tarno-shtuchny" });
    const sel = screen.getByRole("combobox", { name: /форма груза/ }) as HTMLSelectElement;
    const values = Array.from(sel.options).map((o) => o.value);
    expect(values).not.toContain("liquid");
    expect(values).toContain("bulk");
    await user.selectOptions(sel, "metal");
  });
});

describe("v116: очистка полей в undefined", () => {
  it("очистка wheeled/tracked полей даёт undefined", () => {
    const { onChange } = setup({ wheel_type: "steel", wheel_diameter_mm: 800, wheel_load_t: 5 });
    fireEvent.change(screen.getByLabelText(/диаметр колеса/), { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("wheel_diameter_mm", undefined);
    fireEvent.change(screen.getByLabelText(/нагрузка на колесо/), { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("wheel_load_t", undefined);
    const tr = setup({ kind: "tracked", category: "tracked", track_width_mm: 600 });
    fireEvent.change(screen.getByLabelText(/ширина гусеницы/), { target: { value: "" } });
    expect(tr.onChange).toHaveBeenCalledWith("track_width_mm", undefined);
  });

  it("сброс типа машины в «—» даёт undefined", async () => {
    const { onChange, user } = setup({ kind: "tracked", category: "tracked", machine_type: "crane" });
    await user.selectOptions(screen.getByLabelText(/тип машины/), "");
    expect(onChange).toHaveBeenCalledWith("machine_type", undefined);
  });
});

describe("v116: оставшиеся ветки", () => {
  it("категория liquid — патч с формой box (контракт сервера)", async () => {
    const { onPatch, user } = setup({ kind: "box", category: "tarno-shtuchny" });
    await user.selectOptions(screen.getByRole("combobox", { name: /категория груза/ }), "liquid");
    expect(onPatch).toHaveBeenCalledWith(expect.objectContaining({ category: "liquid", kind: "box" }));
  });

  it("очистка profile_mm даёт undefined; wheel_type по умолчанию rubber", () => {
    const { onChange } = setup({ kind: "metal", category: "metal", profile_mm: 50 });
    fireEvent.change(screen.getByLabelText(/профиль/), { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("profile_mm", undefined);
    // без wheel_type select показывает rubber (ветка ?? "rubber")
    setup({ wheel_type: undefined });
    expect(screen.getByLabelText(/тип колёс/)).toHaveValue("rubber");
  });
});
