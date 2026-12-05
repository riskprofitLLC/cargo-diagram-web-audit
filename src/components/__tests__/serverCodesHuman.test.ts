// Каждый код причины из серверных исходников должен иметь человеческую подпись
// в общих словарях панели (reasons.ts, status.ts). Запускается в CI: новый код
// сервера не должен уходить в UI сырым.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import {
  FAILURE_ACTION,
  FAILURE_TEXT,
  failureChip,
  unplacedChip,
  warningText,
} from "../reasons";
import { statusChip } from "../status";
import {
  CHECK_STATUS_LABEL,
  COMPLIANCE_LABEL,
  GATE_STATUS_LABEL,
  NORMS_STATUS_LABEL,
  PLAN_SOURCE_LABEL,
  STATUS_LABEL,
} from "../status";

const SERVER_ROOT = join(__dirname, "..", "..", "..", "..", "server");

function readServer(rel: string): string {
  const path = join(SERVER_ROOT, rel);
  return existsSync(path) ? readFileSync(path, "utf-8") : "";
}

/** Все коды отказных причин: code="..." из движка и норм. */
function failureCodes(): string[] {
  const files = [
    "engine/validator.py",
    "engine/validator_fastening.py",
    "engine/sequence.py",
    "engine/orchestrator.py",
    ...readdirSync(join(SERVER_ROOT, "norms"))
      .filter((f) => f.endsWith(".py"))
      .map((f) => join("norms", f)),
  ];
  const codes = new Set<string>();
  for (const file of files) {
    const content = readServer(file);
    for (const m of content.match(/code="([^"]+)"/g) ?? []) {
      codes.add(m.replace(/code="([^"]+)"/, "$1"));
    }
  }
  return [...codes].sort();
}

/** Коды предупреждений плана: из норм срока службы. */
function warningCodes(): string[] {
  const content = readServer(join("norms", "service_life.py"));
  const codes = new Set<string>();
  for (const m of content.match(/code="([^"]+)"/g) ?? []) {
    codes.add(m.replace(/code="([^"]+)"/, "$1"));
  }
  return [...codes].sort();
}

/** Значения перечислений статусов из контракта сервера. */
function enumValues(source: string, enumName: string): string[] {
  const start = source.indexOf(`class ${enumName}(`);
  if (start <  0) return [];
  const body = source.slice(start, source.indexOf("\nclass ", start +  1) <  0 ? undefined : source.indexOf("\nclass ", start +  1));
  return [...body.matchAll(/=\s*"([^"]+)"/g)].map((m) => m[1]);
}

describe("чипы панели не выпускают сырые коды в текст", () => {
  it("неизвестный код отказа — фраза на виду, код в подсказке", () => {
    const chip = failureChip("СОВСЕМ_НОВЫЙ_КОД");
    expect(chip.text).not.toContain("СОВСЕМ_НОВЫЙ_КОД");
    expect(chip.title).toBe("СОВСЕМ_НОВЫЙ_КОД");
  });

  it("неизвестная причина «не поместилось» — фраза на виду, код в подсказке", () => {
    const chip = unplacedChip("weird_reason");
    expect(chip.text).not.toContain("weird_reason");
    expect(chip.title).toBe("weird_reason");
    // русский идентификатор через подчёркивание — тоже код, не фраза
    const ru = unplacedChip("новая_причина");
    expect(ru.text).not.toContain("новая_причина");
    expect(ru.title).toBe("новая_причина");
  });

  it("статус вне словаря — фраза на виду, код в подсказке", () => {
    const chip = statusChip(STATUS_LABEL as Record<string, string>, "WEIRD_STATUS");
    expect(chip.text).not.toContain("WEIRD_STATUS");
    expect(chip.title).toBe("WEIRD_STATUS");
  });

  it("известный код отказа — человеческий текст на виду, тот же код в подсказке", () => {
    for (const code of failureCodes()) {
      const chip = failureChip(code);
      expect(chip.text, `код ${code} без человеческого текста`).not.toBe(code);
      expect(chip.title).toBe(code);
    }
  });
});

describe("серверные коды причин имеют человеческие подписи", () => {
  it("каждый код отказа — в FAILURE_TEXT и в FAILURE_ACTION", () => {
    const codes = failureCodes();
    expect(codes.length).toBeGreaterThan(50);
    const noText = codes.filter((c) => !FAILURE_TEXT[c]?.trim());
    expect(noText, `без подписи причины: ${noText.join(", ")}`).toEqual([]);
    const noAction = codes.filter((c) => !FAILURE_ACTION[c]?.trim());
    expect(noAction, `без подсказки «что сделать»: ${noAction.join(", ")}`).toEqual([]);
  });

  it("каждый код предупреждения плана — человеческий текст из общего словаря", () => {
    const codes = warningCodes();
    expect(codes.length).toBeGreaterThan(0);
    for (const code of codes) {
      // текст непустой и без сырого кода
      expect(warningText(code), `код ${code} без подписи`).not.toBe("");
      expect(warningText(code)).not.toContain(code);
    }
    // неизвестный код — пустая строка: панель показывает честный fallback
    expect(warningText("СОВЕРШЕННО_НОВЫЙ_КОД")).toBe("");
  });

  it("все значения статусов плана — в STATUS_LABEL", () => {
    const models = readServer(join("schemas", "models.py"));
    for (const value of enumValues(models, "ResultStatus")) {
      expect(STATUS_LABEL[value as keyof typeof STATUS_LABEL], `${value} без подписи`).toBeTruthy();
    }
  });

  it("все значения статусов гейтов и норм — в общих словарях", () => {
    const models = readServer(join("schemas", "models.py"));
    for (const value of enumValues(models, "GateStatus")) {
      expect(GATE_STATUS_LABEL[value as keyof typeof GATE_STATUS_LABEL], `${value} без подписи`).toBeTruthy();
      expect(CHECK_STATUS_LABEL[value], `${value} без подписи проверки`).toBeTruthy();
    }
    for (const value of enumValues(models, "NormsStatus")) {
      expect(NORMS_STATUS_LABEL[value as keyof typeof NORMS_STATUS_LABEL], `${value} без подписи`).toBeTruthy();
      // INSUFFICIENT_DATA приходит и как статус гейта — тоже должен быть покрыт
      if (value === "INSUFFICIENT_DATA") expect(CHECK_STATUS_LABEL[value]).toBeTruthy();
    }
    for (const value of enumValues(models, "ComplianceStatus")) {
      expect(COMPLIANCE_LABEL[value as keyof typeof COMPLIANCE_LABEL], `${value} без подписи`).toBeTruthy();
    }
  });

  it("все значения источника плана — в PLAN_SOURCE_LABEL", () => {
    const models = readServer(join("schemas", "models.py"));
    for (const value of enumValues(models, "PlanSource")) {
      expect(PLAN_SOURCE_LABEL[value as keyof typeof PLAN_SOURCE_LABEL], `${value} без подписи`).toBeTruthy();
    }
  });
});