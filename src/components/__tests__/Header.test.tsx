// Тесты Header: вкладки, health чип, тема, offlineCount.
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Header } from "../Header";

function renderHeader(overrides: Partial<{
  tab: "calc" | "history" | "catalog";
  health: "online" | "degraded" | "offline" | "reconnecting";
  offlineCount: number;
  themeMode: "system" | "light" | "dark";
  resolved: "light" | "dark";
}> = {}) {
  return renderToStaticMarkup(
    <Header
      tab={overrides.tab ?? "calc"}
      onTab={vi.fn()}
      health={overrides.health ?? "online"}
      offlineCount={overrides.offlineCount ?? 0}
      themeMode={overrides.themeMode ?? "system"}
      resolved={overrides.resolved ?? "light"}
      onTheme={vi.fn()}
    />
  );
}

describe("Header", () => {
  it("рендерит заголовок и логотип", () => {
    const html = renderHeader();
    expect(html).toContain("cargo-diagram");
    expect(html).toContain("схема размещения и крепления груза");
  });

  it("рендерит три вкладки: Расчёт, История, Каталог", () => {
    const html = renderHeader();
    expect(html).toContain("Расчёт");
    expect(html).toContain("История");
    expect(html).toContain("Каталог");
  });

  it("подсвечивает активную вкладку history", () => {
    const html = renderHeader({ tab: "history" });
    expect(html).toContain("active");
    expect(html).toContain('aria-current="page"');
  });

  it("health=online -> зелёный чип 'сервер на связи'", () => {
    const html = renderHeader({ health: "online" });
    expect(html).toContain("chip ok");
    expect(html).toContain("сервер на связи");
  });

  it("статусы связи поясняются подсказкой без термина «API»", () => {
    const html = renderHeader({ health: "online" });
    expect(html).toContain('title="Панель на связи с сервером расчёта"');
    expect(html).not.toContain("API");
  });

  it("health=offline -> красный чип 'офлайн' с пояснением про кэш", () => {
    const html = renderHeader({ health: "offline" });
    expect(html).toContain("chip bad");
    expect(html).toContain("офлайн");
    expect(html).toContain('title="Панель работает из локального кэша браузера"');
  });

  it("health=offline + offlineCount>0 -> показывает количество планов", () => {
    const html = renderHeader({ health: "offline", offlineCount: 3 });
    // согласование по числу: «3 плана», а не «3 планов»
    expect(html).toContain("офлайн: 3 плана в кэше");
  });

  it("число планов в кэше согласуется: «1 план», «2 плана», «5 планов»", () => {
    // после первого же расчёта чип показывал «1 планов» — приёмка зоны
    // «цистерна» в офлайн-режиме
    expect(renderHeader({ health: "offline", offlineCount: 1 })).toContain("офлайн: 1 план в кэше");
    expect(renderHeader({ health: "offline", offlineCount: 2 })).toContain("офлайн: 2 плана в кэше");
    expect(renderHeader({ health: "offline", offlineCount: 5 })).toContain("офлайн: 5 планов в кэше");
    // ноль планов чипа не даёт вовсе
    expect(renderHeader({ health: "offline", offlineCount: 0 })).not.toContain("планов");
  });

  it("health=degraded -> жёлтый чип 'сервер с ограничениями', а не «на связи»", () => {
    // /health отвечает 200 с {"status": "degraded"}, когда БД или очередь
    // недоступны: объявлять такой сервер «на связи» нельзя — расчёты падают
    const html = renderHeader({ health: "degraded" });
    expect(html).toContain("chip warn");
    expect(html).toContain("сервер с ограничениями");
    expect(html).not.toContain("сервер на связи");
  });

  it("health=reconnecting -> жёлтый чип 'соединяемся'", () => {
    const html = renderHeader({ health: "reconnecting" });
    expect(html).toContain("chip warn");
    expect(html).toContain("соединяемся");
  });

  it("кнопка темы: иконка + лейбл для system/dark", () => {
    const html = renderHeader({ themeMode: "system", resolved: "dark" });
    expect(html).toContain("☾");
    expect(html).toContain("тема: авто");
  });

  it("тема: dark показывает 'тема: тёмная'", () => {
    const html = renderHeader({ themeMode: "dark", resolved: "dark" });
    expect(html).toContain("тема: тёмная");
  });

  it("роль каждой группы разделов названа словом и доступна без подписи на экране", () => {
    // на телефоне и планшете видимую подпись роли прячет CSS ради ширины шапки:
    // без aria-label группировка «работа / инструменты» пропала бы совсем
    const html = renderHeader();
    for (const role of ["Работа оператора", "Инструменты эксперта", "Инструменты владельца"]) {
      expect(html).toContain(`role="group" aria-label="${role}"`);
    }
  });

  it("режим темы назван словом в aria-label даже когда подпись спрятана", () => {
    const html = renderHeader({ themeMode: "light", resolved: "light" });
    expect(html).toContain('aria-label="тема: светлая — нажмите, чтобы переключить"');
  });
});