// Сторог темы: цвета оболочки берутся из токенов theme.css, а не из литералов
// в компонентах. Иначе после мержа дизайн-ветей один и тот же элемент в светлой
// и тёмной теме выглядит по-разному.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();

/** Все tsx-файлы оболочки и страниц (без тестов и сцены). */
function sources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.tsx$/.test(entry) && !entry.includes(".test.")) out.push(p);
  }
  return out;
}

// осознанные исключения: цвет контейнера в плане сверху — смысловая метка,
// одинаковая в обеих темах (компонент результатов, правила темы не касаются)
const ALLOWED: Record<string, RegExp[]> = {
  "src/components/Plan2D.tsx": [/#b0762a/, /#6e4a17/],
};

describe("Токены темы вместо литералов", () => {
  const files = [...sources(join(ROOT, "src/components")), ...sources(join(ROOT, "src/pages"))];

  it("файлы оболочки найдены", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  for (const file of files) {
    const rel = relative(ROOT, file);
    it(`${rel}: без захардкоженных цветов`, () => {
      const src = readFileSync(file, "utf8");
      const allowed = ALLOWED[rel] ?? [];
      const found = src.match(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/g) ?? [];
      const bad = found.filter((c) => !allowed.some((re) => re.source === c || re.test(c)));
      expect(bad, `литералы цвета в ${rel}`).toEqual([]);
    });
  }
});
