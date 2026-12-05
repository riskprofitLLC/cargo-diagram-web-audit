// Панель схем крепления (v35).
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FasteningSchemesPanel } from "../FasteningSchemesPanel";

describe("FasteningSchemesPanel", () => {
  it("рендерит заголовок и состояние загрузки", () => {
    const html = renderToStaticMarkup(<FasteningSchemesPanel />);
    expect(html).toContain("Схемы крепления");
    expect(html).toMatch(/Загрузка|Не загружены/);
  });
});
