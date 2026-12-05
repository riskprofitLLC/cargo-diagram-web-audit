// Страж контракта статусов: каждое значение, которое сервер может отдать в оси
// статусов и в статусы проверок норм, обязано иметь человеческую подпись в
// панели. Иначе новый статус уходит на экран сырым кодом — ровно так случилось
// с «ТРЕБУЕТСЯ РАСЧЁТ УСТРОЙСТВ» до волны web(v118).
// Источники читаем из исходников сервера, как сторож serverCodesHuman.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import {
  CHECK_STATUS_LABEL,
  COMPLIANCE_LABEL,
  GATE_STATUS_LABEL,
  NORMS_STATUS_LABEL,
  PLAN_SOURCE_LABEL,
  STATUS_LABEL,
  checkStatusText,
} from "../status";

const SERVER_ROOT = join(__dirname, "..", "..", "..", "..", "server");

function readServer(rel: string): string {
  const path = join(SERVER_ROOT, rel);
  return existsSync(path) ? readFileSync(path, "utf-8") : "";
}

/** Значения enum'а из schemas/models.py по имени класса. */
function enumValues(cls: string): string[] {
  const src = readServer(join("schemas", "models.py"));
  const m = new RegExp(`class ${cls}\\(str, Enum\\):([\\s\\S]*?)\\n\\n`).exec(src);
  if (!m) throw new Error(`enum ${cls} не найден в schemas/models.py`);
  return [...m[1].matchAll(/=\s*"([^"]+)"/g)].map((x) => x[1]);
}

/** Статусы, которые сервер присваивает проверкам норм: литералы в engine и norms. */
function checkStatuses(): string[] {
  const files = [
    join("engine", "gate_norms.py"),
    ...readdirSync(join(SERVER_ROOT, "norms"))
      .filter((f) => f.endsWith(".py"))
      .map((f) => join("norms", f)),
  ];
  const out = new Set<string>();
  for (const f of files) {
    for (const m of readServer(f).matchAll(/"status":\s*"([^"]+)"/g)) out.add(m[1]);
    // шаблоны с подстановкой («НЕ ПРИМЕНИМО ({reason})») — голова до скобки
    for (const m of readServer(f).matchAll(/"status":\s*f?"([A-ZА-ЯЁ _]+)\{/g)) out.add(m[1].trim());
  }
  return [...out];
}

describe("контракт статусов панель ↔ сервер", () => {
  it("оси статусов плана покрыты подписями панели", () => {
    for (const v of enumValues("ResultStatus")) expect(STATUS_LABEL[v as never], v).toBeTruthy();
    for (const v of enumValues("GateStatus")) expect(GATE_STATUS_LABEL[v as never], v).toBeTruthy();
    for (const v of enumValues("NormsStatus")) expect(NORMS_STATUS_LABEL[v as never], v).toBeTruthy();
    for (const v of enumValues("ComplianceStatus")) expect(COMPLIANCE_LABEL[v as never], v).toBeTruthy();
    for (const v of enumValues("PlanSource")) expect(PLAN_SOURCE_LABEL[v as never], v).toBeTruthy();
    // солвер показываем не сырым кодом: словарь есть на каждый вариант
    for (const v of enumValues("SolverStatus")) {
      expect(checkStatusText(v), v).not.toBe("статус не расшифрован");
    }
  });

  it("статусы проверок норм покрыты подписями панели", () => {
    const uncovered = checkStatuses().filter(
      (s) => !CHECK_STATUS_LABEL[s] && checkStatusText(s) === s,
    );
    expect(uncovered).toEqual([]);
  });
});