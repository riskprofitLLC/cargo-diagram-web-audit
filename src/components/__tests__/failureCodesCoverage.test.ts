// Тест покрытия кодов отказа: все коды сервера должны иметь запись в FAILURE_TEXT.
// Запускается в CI, чтобы новый код сервера не уходил в UI сырым.
import { describe, it, expect } from "vitest";
import { FAILURE_TEXT } from "../reasons";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

function extractServerCodes(): string[] {
  const serverRoot = join(__dirname, "..", "..", "..", "..", "server");
  const files = [
    "engine/validator.py",
    "engine/validator_fastening.py",
    // коды отказа также приходят из предрасчёта и порядка погрузки
    "engine/sequence.py",
    "engine/orchestrator.py",
  ];
  // norms/*.py
  const normsDir = join(serverRoot, "norms");
  const normsFiles = readdirSync(normsDir)
    .filter((f) => f.endsWith(".py"))
    .map((f) => join("norms", f));

  const allFiles = [...files, ...normsFiles];
  const codes = new Set<string>();

  for (const file of allFiles) {
    const path = join(serverRoot, file);
    try {
      const content = readFileSync(path, "utf-8");
      // две формы записи кода: именованный аргумент FailureReason(code="X")
      // и словарь ведомости {"code": "X", ...} — раньше ловили только первую,
      // и коды крепления из norms/securing.py уходили в UI без расшифровки
      const matches = content.match(/code="([^"]+)"/g) ?? [];
      for (const m of matches) {
        codes.add(m.replace(/code="([^"]+)"/, "$1"));
      }
      for (const m of content.matchAll(/"code":\s*"([^"]+)"/g)) {
        codes.add(m[1]);
      }
    } catch {
      // файл может отсутствовать — игнорируем
    }
  }
  return Array.from(codes).sort();
}

const ALLOWED_EXTRAS = new Set([
  // старые английские алиасы для обратной совместимости
  "BOGIE_IMBALANCE",
  "CT_OUT_OF_ZONE",
  "DOOR_BLOCKED",
  "GAP_TOO_LARGE",
  "OVERLOAD",
  "STACK_LOAD_EXCEEDED",
  // дополнительные коды клиента (прочие)
  "NO_PLAN",
  "NO_SOLUTION",
  "ГРУЗ_НЕ_ДОПУСКАЕТСЯ_В_ВАГОН",
  "НЕ_ВМЕЩАЕТСЯ",
]);

describe("покрытие кодов отказа FAILURE_TEXT", () => {
  const serverCodes = extractServerCodes();
  const clientCodes = Object.keys(FAILURE_TEXT);

  it("все коды сервера есть в FAILURE_TEXT", () => {
    const missing = serverCodes.filter((c) => !FAILURE_TEXT[c]);
    expect(missing, `отсутствуют в FAILURE_TEXT: ${missing.join(", ")}`).toHaveLength(0);
  });

  it("все коды в FAILURE_TEXT непустые", () => {
    const empty = Object.entries(FAILURE_TEXT)
      .filter(([, v]) => !v || v.trim() === "")
      .map(([k]) => k);
    expect(empty, `пустые значения: ${empty.join(", ")}`).toHaveLength(0);
  });

  it("нет лишних кодов без обоснования (только разрешённые extras)", () => {
    const extra = clientCodes.filter((c) => !serverCodes.includes(c) && !ALLOWED_EXTRAS.has(c));
    expect(extra, `лишние коды без обоснования: ${extra.join(", ")}`).toHaveLength(0);
  });

  it("количество кодов сервера разумно (>50)", () => {
    expect(serverCodes.length).toBeGreaterThan(50);
  });
});