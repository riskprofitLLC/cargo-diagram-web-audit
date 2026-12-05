// Граница ошибок 3D-сцены: сбой внутри сцены не уносит панель, а показывает
// заглушку с причиной — план сверху и ведомость остаются доступны.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SceneErrorBoundary } from "../SceneErrorBoundary";

/** Компонент, падающий при рендере: так ведёт себя неудачная ленивая загрузка. */
function Broken(): JSX.Element {
  throw new Error("чанк сцены не загрузился");
}

describe("SceneErrorBoundary", () => {
  it("без сбоя отдаёт вложенную сцену как есть", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SceneErrorBoundary>
        <div>сцена вагона</div>
      </SceneErrorBoundary>,
    );
    expect(screen.getByText("сцена вагона")).toBeInTheDocument();
    expect(screen.queryByText(/3D-сцена не загрузилась/)).not.toBeInTheDocument();
  });

  it("сбой внутри сцены заменяется заглушкой, а не белым экраном", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SceneErrorBoundary>
        <Broken />
      </SceneErrorBoundary>,
    );
    expect(screen.getByText("3D-сцена не загрузилась")).toBeInTheDocument();
    // пользователю сказано, что осталось доступно
    expect(screen.getByText(/План сверху/)).toBeInTheDocument();
    // технический текст ошибки наружу не показываем
    expect(screen.queryByText(/чанк сцены не загрузился/)).not.toBeInTheDocument();
    spy.mockRestore();
  });
});