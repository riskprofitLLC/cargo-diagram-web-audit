import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { CargoItemCard } from "../CargoItemCard";
import { ALL_PRESETS } from "../../api/cargo";
import type { CargoItem } from "../../api/types";

const BASE: CargoItem = {
  type_id: "x", length: 1000, width: 500, height: 500, mass: 1000, quantity: 1,
  stackable: false, max_load_on_top: 0, kind: "tracked", category: "tracked", allowed_orientations: ["xyz"],
};

describe("v188: kind-поля вводятся и уходят в onChange", () => {
  it("tracked: machine_type и track_width_mm", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CargoItemCard item={BASE} index={0} errors={[]} onChange={onChange} onPatch={vi.fn()} onRemove={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText(/тип машины/), "bulldozer");
    await user.clear(screen.getByLabelText(/ширина гусеницы/));
    await user.type(screen.getByLabelText(/ширина гусеницы/), "500");
    expect(onChange).toHaveBeenCalledWith("machine_type", "bulldozer");
    expect(onChange.mock.calls.some((c) => c[0] === "track_width_mm")).toBe(true);
  });
  it("metal: profile_mm и oiled", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CargoItemCard item={{ ...BASE, kind: "metal", category: "metal", metal_form: "sheet" }} index={0} errors={[]} onChange={onChange} onPatch={vi.fn()} onRemove={vi.fn()} />);
    await user.clear(screen.getByLabelText(/профиль, мм/));
    await user.type(screen.getByLabelText(/профиль, мм/), "20");
    await user.click(screen.getByLabelText(/промасленные листы/));
    expect(onChange.mock.calls.some((c) => c[0] === "profile_mm")).toBe(true);
    expect(onChange).toHaveBeenCalledWith("oiled", true);
  });
});

describe("v188: пресеты заполняют новые поля где применимо", () => {
  it("metal/wheeled/tracked пресеты несут kind-поля", () => {
    const all = ALL_PRESETS;
    const metal = all.find((p) => p.kind === "metal");
    const wheeled = all.find((p) => p.kind === "wheeled");
    const tracked = all.find((p) => p.kind === "tracked");
    expect(metal?.profile_mm).toBeGreaterThan(0);
    expect(wheeled?.wheel_type).toBeTruthy();
    expect(tracked?.machine_type).toBeTruthy();
    expect(tracked?.track_width_mm).toBeGreaterThan(0);
  });
});
