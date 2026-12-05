// Чипы и состояния отличаются не только цветом: у каждого есть подпись словами
// и точка-маркер, а все коды статусов покрыты человеческими названиями.
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Header } from "../Header";
import { StatusBar } from "../StatusBar";
import { STATUS_LABEL, GATE_STATUS_LABEL, NORMS_STATUS_LABEL, CHECK_STATUS_LABEL, PLAN_SOURCE_LABEL } from "../status";
import type { Plan, ResultStatus } from "../../api/types";

const STATUSES: ResultStatus[] = ["SUCCESS", "PARTIALLY_PLACED", "FAILED", "NEEDS_DATA", "NO_PLAN"];

function planWith(status: ResultStatus): Plan {
  return {
    plan_id: "p1",
    wagon_id: "11-217",
    placed: [],
    unplaced: [],
    fastening: { means: [], sequence_ok: true, tie_points_ok: true },
    norms: { norms_status: "PASSED", compliance_status: "TYPICAL_SCHEME", checks: [] },
    result_status: status,
    solver_status: "OPTIMAL",
    plan_source: "L1",
    gate1_status: "PASSED",
    gate2_status: "NOT_APPLICABLE",
    failure_reason: [],
    warnings: [],
    versions: {},
  };
}

describe("Подписи статусов словами", () => {
  it("каждый код статуса плана имеет человеческое название", () => {
    for (const s of STATUSES) {
      expect(STATUS_LABEL[s], `статус ${s} должен быть подписан`).toBeTruthy();
      // сырой код не показываем как подпись
      expect(STATUS_LABEL[s]).not.toBe(s);
    }
  });

  it("статусы гейтов, норм и источника плана тоже словами", () => {
    for (const label of [GATE_STATUS_LABEL, NORMS_STATUS_LABEL, CHECK_STATUS_LABEL]) {
      for (const [code, text] of Object.entries(label)) {
        expect(text, `${code} должен быть подписан`).toBeTruthy();
        expect(text).not.toBe(code);
      }
    }
    for (const [code, text] of Object.entries(PLAN_SOURCE_LABEL)) {
      expect(text).toBeTruthy();
      expect(text).not.toBe(code);
    }
  });
});

describe("Чипы отличаются не только цветом", () => {
  it("статус плана в панели — словами, с точкой-маркером и классом", () => {
    for (const status of STATUSES) {
      const { container, unmount } = render(<StatusBar plan={planWith(status)} />);
      const chip = container.querySelector(".statusbar .chip");
      expect(chip, `чип для ${status} должен быть`).not.toBeNull();
      // подпись словами, а не сырой код
      expect(chip!.textContent).toContain(STATUS_LABEL[status]);
      expect(chip!.textContent).not.toContain(status);
      // маркер рядом с цветом: состояние видно не только оттенком
      expect(chip!.querySelector(".dot")).not.toBeNull();
      unmount();
    }
  });

  it("состояние связи подписано словами во всех трёх вариантах", () => {
    for (const health of ["online", "offline", "reconnecting"] as const) {
      const { container, unmount } = render(
        <Header
          tab="calc"
          onTab={() => {}}
          health={health}
          offlineCount={0}
          themeMode="system"
          resolved="light"
          onTheme={() => {}}
        />,
      );
      const chip = container.querySelector(".app-header .chip");
      expect(chip!.textContent!.trim().length).toBeGreaterThan(3);
      // без технических терминов в подписи
      expect(chip!.textContent).not.toMatch(/API|fetch|TypeError/i);
      unmount();
    }
  });
});
