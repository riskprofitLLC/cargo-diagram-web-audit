// Категории груза панели — зеркало каталога сервера (catalog/cargo_nomenclature.json,
// её же отдаёт /v1/catalog/cargo). Новая категория сервера без подписи в панели
// уходила бы в выпадающий список сырым идентификатором («container_inner» —
// ровно так и было до волны v136), а мёртвая запись панели врала бы о грузе,
// которого сервер не знает. Тест читает номенклатуру напрямую, как сторож
// cargoPresetsSync.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { CARGO_CATEGORIES } from "../cargo";

const NOMENCLATURE = join(__dirname, "..", "..", "..", "..", "server", "data", "catalog", "cargo_nomenclature.json");

function serverCategories(): string[] {
  const doc = JSON.parse(readFileSync(NOMENCLATURE, "utf-8")) as {
    categories: { id: string }[];
  };
  return doc.categories.map((c) => c.id);
}

describe("категории груза панели ↔ каталог сервера", () => {
  const server = serverCategories();
  const panel = CARGO_CATEGORIES.map((c) => c.id);

  it("каждая категория сервера подписана в панели — сырой id в список не уйдёт", () => {
    const unsubscribed = server.filter((id) => !panel.includes(id));
    expect(unsubscribed, `без подписи в панели: ${unsubscribed.join(", ")}`).toEqual([]);
  });

  it("у каждой категории панели есть название и пояснение, когда применяется", () => {
    for (const c of CARGO_CATEGORIES) {
      expect(c.title.length, c.id).toBeGreaterThan(3);
      expect(c.hint && c.hint.length, c.id).toBeGreaterThan(20);
    }
  });

  it("мёртвых записей нет: категории панели есть на сервере", () => {
    const dead = panel.filter((id) => !server.includes(id));
    expect(dead, `нет на сервере: ${dead.join(", ")}`).toEqual([]);
  });

  it("дублей идентификаторов в панели нет — иначе список спорил бы сам с собой", () => {
    expect(new Set(panel).size).toBe(panel.length);
  });
});