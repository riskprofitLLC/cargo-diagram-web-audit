// Страж смоков: приёмочный прогон не должен молча обрываться из-за опечатки в
// самом сценарии. v90 переименовал параметр inspectPlan и оставил в теле ссылку
// на исчезнувший noMeansNote — вся проверка типов ПС упала на исключении,
// а прогон отчитался «смок без исключений» и потерял больше половины проверок.
// Под стражем все скрипты прогона и покрытия: их тихий слом врал бы и про
// приёмку, и про гейт покрытия.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SCRIPTS_DIR = resolve(process.cwd(), "scripts");

function scriptNames(): string[] {
  return readdirSync(SCRIPTS_DIR)
    .filter((f) => f.endsWith(".mjs"))
    .sort();
}

/** Имена без объявления глазами TypeScript с checkJs — это ошибки компиляции JS:
 *  именно такой ссылке на потерянный параметр смок обязан поддаваться до прогона.
 *  Прочие диагностики .mjs без lib.dom (innerText и подобное) вне задачи —
 *  коды 2304/2552 означают только «имени нет». Одна программа на все скрипты:
 *  библиотеки типов резолвятся один раз, а не на файл. */
function freeNames(names: string[]): Record<string, string[]> {
  const program = ts.createProgram(
    names.map((n) => resolve(SCRIPTS_DIR, n)),
    {
      allowJs: true,
      checkJs: true,
      noEmit: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    },
  );
  const out: Record<string, string[]> = {};
  for (const sf of program.getSourceFiles()) {
    if (!sf.fileName.startsWith(SCRIPTS_DIR)) continue;
    const name = sf.fileName.slice(SCRIPTS_DIR.length + 1);
    out[name] = [];
    for (const d of program.getSemanticDiagnostics(sf)) {
      if (d.code !== 2304 && d.code !== 2552) continue;
      const { line } = sf.getLineAndCharacterOfPosition(d.start ?? 0);
      out[name].push(`строка ${line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
    }
  }
  return out;
}

/** Вызовы внутренних функций скрипта обязаны совпадать по числу аргументов с
 *  объявлением: лишний или потерянный аргумент в JS не ошибка, а молчаливая
 *  порча проверки (v90 передал пятый аргумент в функцию с четырьмя параметрами).
 *  Считаем только функции с простыми параметрами — со значениями по умолчанию
 *  число переданных аргументов законно меньше объявленного. */
function arityMismatches(src: string): string[] {
  const sf = ts.createSourceFile("smoke.mjs", src, ts.ScriptTarget.ES2022, true);
  const declared = new Map<string, number>();
  const collect = (node: ts.Node): void => {
    if (
      (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) &&
      node.name &&
      node.parameters.every((p) => ts.isIdentifier(p.name) && !p.initializer && !p.dotDotDotToken)
    ) {
      declared.set(node.name.text, node.parameters.length);
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);
  const bad: string[] = [];
  const scan = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const want = declared.get(node.expression.text);
      if (want !== undefined && node.arguments.length !== want) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        bad.push(
          `строка ${line + 1}: ${node.expression.text}() ждёт ${want} арг., передано ${node.arguments.length}`,
        );
      }
    }
    ts.forEachChild(node, scan);
  };
  scan(sf);
  return bad;
}

describe("скрипты смока и покрытия", () => {
  it("список скриптов не пуст", () => {
    expect(scriptNames().length).toBeGreaterThan(0);
  });

  it("нет ссылок на необъявленные имена", () => {
    const names = scriptNames();
    const found = freeNames(names);
    // каждый скрипт обязан попасть под проверку, а не молча выпасть из неё
    expect(Object.keys(found).sort()).toEqual(names);
    expect(Object.entries(found).filter(([, errs]) => errs.length > 0)).toEqual([]);
  });

  for (const name of scriptNames()) {
    it(`${name}: вызовы внутренних функций совпадают по арности`, () => {
      expect(arityMismatches(readFileSync(resolve(SCRIPTS_DIR, name), "utf8"))).toEqual([]);
    });
  }
});