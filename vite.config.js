var _a, _b;
// defineConfig из vitest/config — типизирует и build, и test (аудит, пункт 10)
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
// Dev-прокси на сервер /v1 (ADR-021: панель — тонкий клиент сервера)
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            "/v1": { target: (_a = process.env.CARGO_API) !== null && _a !== void 0 ? _a : "http://localhost:8000", changeOrigin: true },
            "/health": { target: (_b = process.env.CARGO_API) !== null && _b !== void 0 ? _b : "http://localhost:8000", changeOrigin: true },
        },
    },
    build: {
        rollupOptions: {
            output: {
                // 3D-сцена (three/r3f) — отдельным чанком, грузится лениво
                manualChunks: { scene: ["three", "@react-three/fiber", "@react-three/drei"] },
            },
        },
    },
    test: {
        globals: true,
        // Хост общий: без лимита воркеры съедают десятки GB (см. AGENTS.md).
        maxWorkers: 2,
        minWorkers: 1,
        // машина общая с параллельными агентами (load average доходил выше 130 на
        // 16 ядрах): дефолтные 5 с на тест убивали корректные, но медленные под
        // нагрузкой сценарии. Окно увеличено — сами утверждения не тронуты
        testTimeout: 30000,
        hookTimeout: 30000,
        environment: "jsdom",
        include: ["src/**/*.test.{ts,tsx}"],
        pool: "threads",
        environmentMatchGlobs: [
            ["src/**/*.test.tsx", "jsdom"],
        ],
        // покрытие всего src (требование владельца): только точка входа и типы вне замера
        coverage: {
            provider: "v8",
            all: true,
            reporter: ["text"],
            include: ["src/**/*.{ts,tsx}"],
            exclude: [
                "src/main.tsx",
                // types.ts — только типы, исполняемого кода нет
                "src/api/types.ts",
                "src/vite-env.d.ts",
                "src/**/*.test.{ts,tsx}",
                "src/**/__tests__/**",
            ],
            // Пороги не задаём: провайдер v8 в vitest 2.x теряет данные при слиянии
            // отчётов нескольких тест-файлов, и жёсткий порог ловит артефакт инструмента,
            // а не пробел в тестах. Точный замер — scripts/coverage-merged.mjs.
        },
    },
});
