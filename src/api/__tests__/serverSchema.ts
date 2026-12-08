// Разбор контракта сервера (schemas/models.py) для сторожей панели: пределы
// полей запроса читаем из первоисточника, а не из копии в тесте — иначе копия
// отстаёт от схемы и сторож остаётся зелёным на расхождении.
import { readFileSync } from "fs";
import { join } from "path";

// vitest отдаёт модулю каталог файла — путь к схеме сервера не зависит от cwd
declare const __dirname: string;

const MODELS = join(__dirname, "..", "..", "..", "..", "server", "schemas", "models.py");

function source(): string {
  return readFileSync(MODELS, "utf-8");
}

/** Тело валидатора по имени def — до следующего декоратора/конца класса. */
function validatorBlock(name: string): string {
  const src = source();
  const start = src.indexOf(`def ${name}`);
  if (start < 0) throw new Error(`валидатор ${name} не найден в schemas/models.py`);
  const next = [src.indexOf("\n    @field_validator", start), src.indexOf("\n    @model_validator", start)].filter(
    (v) => v > start,
  );
  const end = next.length ? Math.min(...next) : src.length;
  return src.slice(start, end);
}

/** Формы груза (kind), которые принимает валидатор сервера. */
export function serverKinds(): string[] {
  // комментарии python убираем до разбора: в них бывают скобки («norms/bulk.py»),
  // и они обрывали кортеж условия
  const code = validatorBlock("_kind_known").replace(/#[^\n]*/g, "");
  // берём только кортеж из условия «if v not in (...)»: весь блок валидатора
  // захватывает соседние классы (CouplingParams и его «one»/«single»)
  const m = /if v not in \(([^)]*)\)/.exec(code);
  if (!m) throw new Error("список форм груза не найден в валидаторе kind");
  return [...m[1].matchAll(/"([a-z]+)"/g)].map((x) => x[1]);
}

/** Повороты места (allowed_orientations), которые знает ядро сервера. */
export function serverOrientations(): string[] {
  return [...validatorBlock("_orientations_supported_by_core").matchAll(/"([a-z]{3})"/g)].map((m) => m[1]);
}

/** Предел числового поля класса схемы: ge=/le=/gt= в строке объявления поля. */
export function fieldBounds(cls: string, field: string): { ge?: number; le?: number; gt?: number } {
  const src = source();
  const start = src.indexOf(`class ${cls}`);
  if (start < 0) throw new Error(`класс ${cls} не найден в schemas/models.py`);
  const after = src.indexOf("\nclass ", start + 1);
  const block = src.slice(start, after === -1 ? src.length : after);
  const line = block.split("\n").find((l) => new RegExp(`^\\s+${field}:`).test(l));
  if (!line) throw new Error(`поле ${cls}.${field} не найдено в schemas/models.py`);
  const out: { ge?: number; le?: number; gt?: number } = {};
  for (const [key, re] of [
    ["ge", /\bge=(-?\d+(?:\.\d+)?)/],
    ["le", /\ble=(-?\d+(?:\.\d+)?)/],
    ["gt", /\bgt=(-?\d+(?:\.\d+)?)/],
  ] as const) {
    const m = re.exec(line);
    if (m) out[key] = Number(m[1]);
  }
  return out;
}