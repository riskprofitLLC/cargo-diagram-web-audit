// Вагон показанного плана для подписей блоков результата: каталог сервера
// главный источник, клиентский справочник — фолбэк и проём.
import { describe, it, expect } from "vitest";
import { planWagonKind } from "../planWagon";
import type { CatalogWagon } from "../../api/types";

const catalog = (
  wagon_id: string,
  type: CatalogWagon["type"],
  open_kind?: CatalogWagon["open_kind"],
): CatalogWagon => ({
  wagon_id,
  type,
  open_kind,
  cargo_categories: [],
});

describe("planWagonKind", () => {
  it("крытый вагон справочника имеет проём", () => {
    const kind = planWagonKind("11-217");
    expect(kind.type).toBe("covered");
    expect(kind.hasDoor).toBe(true);
  });

  it("платформа справочника без проёма, хотя поля door в сиде нет (v106)", () => {
    // 13-401 в клиентском сиде без поля door: раньше hasDoor выходил true, и
    // подсказка порядка погрузки говорила о двери на платформе, которой её нет
    const kind = planWagonKind("13-401");
    expect(kind.type).toBe("open");
    expect(kind.hasDoor).toBe(false);
  });

  it("крытый вагон справочника без поля door в сиде всё равно с проёмом (v106)", () => {
    // у крытого вагона проём — по типу, а не по наличию поля в сиде
    expect(planWagonKind("11-066", [catalog("11-066", "covered")]).hasDoor).toBe(true);
  });

  it("цистерна справочника без проёма", () => {
    const kind = planWagonKind("15-1755");
    expect(kind.type).toBe("tank");
    expect(kind.hasDoor).toBe(false);
  });

  it("полувагон справочника: род открытого ПС и отсутствие проёма", () => {
    const kind = planWagonKind("12-132");
    expect(kind.openKind).toBe("gondola");
    expect(kind.hasDoor).toBe(false);
  });

  it("модель вне справочника берётся из каталога сервера", () => {
    // думпкар в клиентском сиде не опубликован: тип и род знает только каталог
    const kind = planWagonKind("31-673", [catalog("31-673", "open", "dumpcar")]);
    expect(kind.type).toBe("open");
    expect(kind.openKind).toBe("dumpcar");
    // открытый ПС проёма не имеет — это устройство вагона, а не догадка
    expect(kind.hasDoor).toBe(false);
  });

  it("крытый вагон вне справочника имеет проём по своему типу (v85)", () => {
    // 343 модели парка вне клиентского сида: раньше проём у них был неизвестен,
    // и подсказка порядка говорила не о двери, а отказ по проёму мог прозвучать
    // словами про вагон без проёма
    // 11-066-04 — крытый вагон каталога, которого нет в клиентском сиде
    const kind = planWagonKind("11-066-04", [catalog("11-066-04", "covered")]);
    expect(kind.type).toBe("covered");
    expect(kind.hasDoor).toBe(true);
  });

  it("цистерна и хоппер вне справочника — без проёма по типу (v85)", () => {
    expect(planWagonKind("15-9892", [catalog("15-9892", "tank")]).hasDoor).toBe(false);
    expect(planWagonKind("22-4003", [catalog("22-4003", "hopper")]).hasDoor).toBe(false);
  });

  it("каталог без нужной модели отдаёт справочник", () => {
    // платформа сида рода открытого ПС не публикует — его знает только каталог
    const kind = planWagonKind("13-401", [catalog("19-999", "covered")]);
    expect(kind.type).toBe("open");
    expect(kind.openKind).toBeUndefined();
    expect(kind.hasDoor).toBe(false);
  });

  it("род открытого ПС платформы приходит из каталога сервера", () => {
    const kind = planWagonKind("13-401", [catalog("13-401", "open", "platform")]);
    expect(kind.openKind).toBe("platform");
    expect(kind.hasDoor).toBe(false);
  });

  it("модель каталога без типа ничего не утверждает о проёме", () => {
    // тип не опубликован ни каталогом, ни справочником — проём неизвестен,
    // и подсказки остаются нейтральными
    const kind = planWagonKind("99-1234", [catalog("99-1234", undefined)]);
    expect(kind.type).toBeUndefined();
    expect(kind.hasDoor).toBeUndefined();
  });

  it("неизвестная модель ничего не утверждает", () => {
    const kind = planWagonKind("99-9999");
    expect(kind.type).toBeUndefined();
    expect(kind.openKind).toBeUndefined();
    expect(kind.hasDoor).toBeUndefined();
  });
});