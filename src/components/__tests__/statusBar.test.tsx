// Статус-бар: гейты, причины отказа, скачивание и нормативные проверки.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { StatusBar, gateCheckDetail, gateCheckTitle, isGateTrace } from "../StatusBar";
import { downloadBusyText, downloadDoneText, downloadFailureText, downloadTitle } from "../downloadsText";
import type { Plan } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: {
    planPdfUrl: (id: string) => `/v1/plans/${id}/pdf`,
    planDxfUrl: (id: string) => `/v1/plans/${id}/dxf`,
    manifestUrl: (id: string) => `/v1/plans/${id}/manifest`,
  },
  downloadFile: vi.fn().mockResolvedValue(undefined),
}));

import { downloadFile } from "../../api/client";

const BASE_PLAN: Plan = {
  plan_id: "p1",
  wagon_id: "11-217",
  placed: [{ type_id: "box", index: 1, x: 0, y: 0, z: 0, orientation: "xyz" }],
  unplaced: [],
  fastening: { means: [], sequence_ok: true, tie_points_ok: true },
  norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [] },
  result_status: "SUCCESS",
  solver_status: "OPTIMAL",
  plan_source: "L1",
  gate1_status: "PASSED",
  gate2_status: "PASSED",
  failure_reason: [],
  warnings: [],
  versions: {},
};

beforeEach(() => {
  vi.mocked(downloadFile).mockReset();
  vi.mocked(downloadFile).mockResolvedValue(undefined);
});

describe("StatusBar SSR", () => {
  it("рендерит чипы гейтов и источник при SUCCESS", () => {
    const html = renderToStaticMarkup(<StatusBar plan={BASE_PLAN} />);
    // источник плана — словами, сырой код L1 остаётся в подсказке чипа
    expect(html).toContain("источник плана: рассчитано решателем");
    // подсказка чипа — его доступное имя: сначала слова, код сервера в конце
    expect(html).toContain('title="источник плана: рассчитано решателем; код сервера: L1"');
    expect(html).not.toContain("источник: L1");
    expect(html).toContain("проверка размещения: пройдена");
    expect(html).toContain("проверка крепления: пройдена");
    expect(html).toContain("правила перевозки: пройдена");
    expect(html).toContain("размещено мест: 1");
    // подписи кнопок выгрузки — человеческим языком, а не голые форматы
    expect(html).toContain("PDF-эскиз");
    expect(html).toContain("DXF-чертёж");
    expect(html).toContain("ведомость в JSON");
    expect(html).toContain("ведомость в CSV");
  });

  it("показывает человекочитаемую причину отказа при FAILED", () => {
    const plan = {
      ...BASE_PLAN,
      result_status: "FAILED" as const,
      failure_reason: [
        { code: "ПЕРЕГРУЗ_МАССА", objects: ["box"], value: 1000 },
        { code: "OUT_OF_BOUNDS", objects: ["box"] },
      ],
    };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).toContain("Превышена грузоподъёмность вагона");
    expect(html).toContain("Груз выходит за границы кузова вагона");
    // сырые коды допустимы только в подсказке title, не в тексте чипа
    expect(html).toContain('title="ПЕРЕГРУЗ_МАССА"');
    expect(html).toContain('title="OUT_OF_BOUNDS"');
  });

  it("причина отказа словами (v298): reason сервера виден под чипами", () => {
    // код говорит ЧТО не так, поле reason — ПОЧЕМУ: без него оператор не отличал
    // «груз не проходит через проём» от «высота проёма модели не размечена»
    const plan = {
      ...BASE_PLAN,
      result_status: "FAILED" as const,
      failure_reason: [
        {
          code: "МЕСТО_ЗАБЛОКИРОВАНО",
          objects: [],
          reason: "высота дверного проёма модели не размечена (ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА)",
        },
      ],
    };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).toContain("Причина: высота дверного проёма модели не размечена");
    // служебная пометка происхождения пользователю не показывается
    expect(html).not.toContain("ТРЕБУЕТСЯ");
  });

  it("без reason строки «Причина:» нет — панель не выдумывает причину", () => {
    const plan = {
      ...BASE_PLAN,
      result_status: "FAILED" as const,
      failure_reason: [{ code: "ПЕРЕГРУЗ_МАССА", objects: ["box"] }],
    };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).not.toContain("Причина:");
  });

  it("отказ без кодов причин объясняется текстом, а не молчанием", () => {
    const plan = { ...BASE_PLAN, result_status: "FAILED" as const, failure_reason: [] };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).toContain("причина отказа не передана");
    expect(html).toContain('role="alert"');
  });

  it("показывает не вошло при unplaced > 0", () => {
    const plan = {
      ...BASE_PLAN,
      unplaced: [{ type_id: "box", quantity: 5, reason: "does_not_fit" }],
    };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).toContain("не поместилось: 5");
  });

  it("разные result_status → соответствующий чип", () => {
    const statuses: Plan["result_status"][] = ["SUCCESS", "PARTIALLY_PLACED", "FAILED", "NEEDS_DATA", "NO_PLAN"];
    for (const status of statuses) {
      const html = renderToStaticMarkup(<StatusBar plan={{ ...BASE_PLAN, result_status: status }} />);
      const label =
        status === "SUCCESS"
          ? "размещено полностью"
          : status === "PARTIALLY_PLACED"
            ? "размещено частично"
            : status === "FAILED"
              ? "отказ"
              : status === "NEEDS_DATA"
                ? "нужны данные"
                : "план не построен";
      expect(html).toContain(label);
    }
  });

  it("gate2 NOT_APPLICABLE не подсвечивается как bad", () => {
    const plan = { ...BASE_PLAN, gate2_status: "NOT_APPLICABLE" as const };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).toContain("проверка крепления: не применялась");
    expect(html).not.toContain('bad">проверка крепления: не применялась');
  });
});

describe("StatusBar — доступные имена кнопок выгрузки", () => {
  // подпись на кнопке и её доступное имя называют один и тот же файл: расхождение
  // («чертеж» против «чертёж») путает читателей экрана и ломает поиск кнопки
  const FORMATS = ["pdf", "dxf", "json", "csv"] as const;
  const NAMES = {
    pdf: "Скачать PDF-эскиз плана",
    dxf: "Скачать DXF-чертёж плана",
    json: "Скачать ведомость крепления в JSON",
    csv: "Скачать ведомость крепления в CSV",
  } as const;

  it("доступное имя кнопки и подпись на ней называют один файл", () => {
    render(<StatusBar plan={BASE_PLAN} />);
    for (const format of FORMATS) {
      const button = screen.getByRole("button", { name: NAMES[format] });
      expect(button).toHaveTextContent(downloadTitle(format));
    }
  });

  it("у каждого формата своё доступное имя — кнопки не путаются между собой", () => {
    render(<StatusBar plan={BASE_PLAN} />);
    const names = FORMATS.map((format) => screen.getByRole("button", { name: NAMES[format] }).getAttribute("aria-label"));
    expect(new Set(names).size).toBe(FORMATS.length);
    for (const format of FORMATS) expect(names).toContain(NAMES[format]);
  });
});

describe("StatusBar behavior", () => {
  it("скачивает PDF, DXF, JSON и CSV по правильным адресам", async () => {
    render(<StatusBar plan={BASE_PLAN} />);
    const downloads = [
      ["Скачать PDF-эскиз плана", "/v1/plans/p1/pdf", "p1.pdf"],
      ["Скачать DXF-чертёж плана", "/v1/plans/p1/dxf", "p1.dxf"],
      ["Скачать ведомость крепления в JSON", "/v1/plans/p1/manifest?format=json", "p1.json"],
      ["Скачать ведомость крепления в CSV", "/v1/plans/p1/manifest?format=csv", "p1.csv"],
    ] as const;

    for (const [name, url, filename] of downloads) {
      const button = screen.getByRole("button", { name });
      fireEvent.click(button);
      await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(url, filename));
      await waitFor(() => expect(button).toBeEnabled());
    }
    expect(downloadFile).toHaveBeenCalledTimes(4);
  });

  it("блокирует кнопки и показывает прогресс во время скачивания", async () => {
    let finishDownload: (() => void) | undefined;
    vi.mocked(downloadFile).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishDownload = resolve;
        }),
    );
    render(<StatusBar plan={BASE_PLAN} />);
    const button = screen.getByRole("button", { name: "Скачать PDF-эскиз плана" });

    fireEvent.click(button);
    expect(button).toBeDisabled();
    // состояние процесса называет файл целиком: «Готовим PDF-эскиз…»
    expect(button).toHaveTextContent(downloadBusyText("pdf"));

    await act(async () => finishDownload?.());
    await waitFor(() => expect(button).toBeEnabled());
    // успех подтверждаем словами, а не только снятой блокировкой кнопки
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(downloadDoneText("pdf", BASE_PLAN.plan_id)),
    );
    expect(button).toHaveTextContent(downloadTitle("pdf"));
  });

  it("показывает ошибку скачивания доступным alert-сообщением", async () => {
    vi.mocked(downloadFile).mockRejectedValueOnce(new Error("Файл недоступен"));
    render(<StatusBar plan={BASE_PLAN} />);

    fireEvent.click(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" }));

    // отказ называет файл, план и причину — без служебного префикса «скачивание:»
    expect(await screen.findByRole("alert")).toHaveTextContent(
      downloadFailureText("pdf", BASE_PLAN.plan_id, "Файл недоступен"),
    );
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeEnabled();
  });

  it("скачивание с кодом 401 → понятная причина авторизации", async () => {
    // мок клиента не отдаёт ApiError — строим ошибку того же вида (статус у Error)
    vi.mocked(downloadFile).mockRejectedValueOnce(Object.assign(new Error("нужен X-API-Key"), { status: 401 }));
    render(<StatusBar plan={BASE_PLAN} />);

    fireEvent.click(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      downloadFailureText(
        "pdf",
        BASE_PLAN.plan_id,
        "Требуется авторизация — сервер не принял ключ доступа",
      ),
    );
    expect(screen.queryByText(/нужен X-API-Key/)).not.toBeInTheDocument();
  });

  it("показывает строковую ошибку скачивания", async () => {
    vi.mocked(downloadFile).mockRejectedValueOnce("сбой сети");
    render(<StatusBar plan={BASE_PLAN} />);

    fireEvent.click(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" }));

    // причина пришла строкой вместо Error — она всё равно называется словами
    expect(await screen.findByRole("alert")).toHaveTextContent(
      downloadFailureText("pdf", BASE_PLAN.plan_id, "сбой сети"),
    );
  });

  it("показывает нормативные проверки, детали и запасные подписи", () => {
    const plan = {
      ...BASE_PLAN,
      norms: {
        norms_status: "VIOLATION" as const,
        compliance_status: "NON_TYPICAL" as const,
        checks: [{ name: "Опора", status: "PASSED", detail: "площадь 80%" }, { status: "OK" }, {}],
      },
    };
    render(<StatusBar plan={plan} />);

    expect(screen.getByText("Нормативные проверки по правилам (3)")).toBeInTheDocument();
    expect(screen.getByText("Опора")).toBeInTheDocument();
    expect(screen.getByText(/площадь 80%/)).toBeInTheDocument();
    // строка без имени и без статуса — промежуточный расчёт, а не «проверка 3»
    expect(screen.getAllByText("промежуточный расчёт").length).toBeGreaterThan(0);
    // проверка со статусом, но без имени — общей фразой, а не позиционным номером
    expect(screen.getByText("проверка правил перевозки")).toBeInTheDocument();
    expect(screen.queryByText(/проверка \d/)).not.toBeInTheDocument();
    // строка расчёта не названа отказом и не требует статуса
    expect(screen.queryByText("статус не передан")).not.toBeInTheDocument();
    expect(screen.queryByText("?")).not.toBeInTheDocument();
  });

  it("строки промежуточного расчёта показывают форму и результат (v84)", () => {
    // сервер присылает следы расчёта без статуса и имени: раньше панель
    // выводила их как «статус не передан — проверка N», теряя содержание
    const plan = {
      ...BASE_PLAN,
      norms: {
        ...BASE_PLAN.norms,
        checks: [
          {
            formula: "l_c = интерполяция табл. 10 (п. 6.3.4)",
            inputs: { "масса_груза_т": 16.5 },
            result_mm: 2405,
            norm_point: "ЦМ-943 табл. 10, п. 6.3.1",
          },
          { name: "ct_height_above_rail", status: "ПРОВЕРЕНО", value_mm: 1381.9 },
        ],
      },
    };
    render(<StatusBar plan={plan} />);
    // формула и результат на виду, сокращения ссылки расшифрованы
    expect(screen.getByText(
      /допустимое продольное смещение центра тяжести: интерполяция таблица 10 \(пункт 6\.3\.4\) → 2405 мм/,
    )).toBeInTheDocument();
    // строка расчёта не названа отказом
    expect(screen.queryByText("статус не передан")).not.toBeInTheDocument();
    // значение проверки с статусом тоже названо размером
    expect(screen.getByText(/1381\.9 мм/)).toBeInTheDocument();
  });

  it("gateCheckDetail: пояснение сервера приоритетнее следа расчёта", () => {
    expect(gateCheckDetail({ detail: "площадь опоры 80%" })).toBe("площадь опоры 80%");
    // служебная пометка в пояснении нормализуется
    expect(gateCheckDetail({ detail: "значение — ТРЕБУЕТСЯ" })).toBe("значение");
    // без пояснения — формула и результаты, размеры словом
    // обозначение величины раскрыто словом, сокращения ссылки тоже
    expect(gateCheckDetail({ formula: "b_c = интерполяция табл. 11 (п. 6.3.4)", result_mm: 620 }))
      .toBe("допустимое поперечное смещение центра тяжести: интерполяция таблица 11 (пункт 6.3.4) → 620 мм");
    expect(gateCheckDetail({ value_mm: 817.9 })).toBe("817.9 мм");
    // нечисловой размер не выдумываем
    // шум плавающей точки не доходит до экрана: десятые достаточны для размера
    expect(gateCheckDetail({ result_mm: 451.34000000000003 })).toBe("451.3 мм");
    expect(gateCheckDetail({ value_mm: 1702.7500000000001 })).toBe("1702.8 мм");
    // целый размер остаётся целым
    expect(gateCheckDetail({ result_mm: 3000 })).toBe("3000 мм");
    expect(gateCheckDetail({ result_mm: null, value_mm: undefined })).toBe("");
    expect(gateCheckDetail({})).toBe("");
  });

  it("gateCheckDetail: причина непроверки объясняет строку", () => {
    // сервер пишет причину для неприменимого правила — она нужнее формулы
    expect(gateCheckDetail({ name: "GAP", status: "NOT_CHECKED", reason: "вне области применимости: загружен крытый вагон" }))
      .toBe("вне области применимости: загружен крытый вагон");
    // пояснение приоритетнее причины
    expect(gateCheckDetail({ detail: "площадь опоры 80%", reason: "вне области применимости" }))
      .toBe("площадь опоры 80%");
  });

  it("gateCheckDetail: причина неприменимости нормы не теряется (v94)", () => {
    // сервер объясняет неприменимость отдельным полем not_applicable: у думпкара,
    // цистерны и хоппера высоту ЦТ над уровнем головки рельса не считают, и раньше
    // панель это поле не читала — строка выходила одним «не применялась"
    expect(gateCheckDetail({
      name: "ct_height_above_rail",
      status: "НЕ ПРИМЕНИМО (думпкар: груз сыпучий/кусковой в кузове, пола нет)",
      not_applicable: "думпкар: груз сыпучий/кусковой в кузове, пола нет",
    })).toBe("думпкар: груз сыпучий/кусковой в кузове, пола нет");
    // причина непроверки приоритетнее причины неприменимости
    expect(gateCheckDetail({ reason: "вне области применимости", not_applicable: "пола нет" }))
      .toBe("вне области применимости");
  });

  it("неприменимая норма названа причиной по устройству вагона, а не одним словом (v94)", () => {
    const plan = {
      ...BASE_PLAN,
      norms: {
        ...BASE_PLAN.norms,
        checks: [
          {
            name: "ct_height_above_rail",
            status: "НЕ ПРИМЕНИМО (цистерна: груз — жидкость в котле, пола нет)",
            not_applicable: "цистерна: груз — жидкость в котле, пола нет",
          },
        ],
      },
    };
    render(<StatusBar plan={plan} />);
    expect(screen.getByText(/не применялась/)).toBeInTheDocument();
    expect(screen.getByText(/цистерна: груз — жидкость в котле, пола нет/)).toBeInTheDocument();
  });

  it("код правила применимости подписан словами, а не сырым именем (v85)", () => {
    // сервер отдаёт имена проверок гейта кодами правил: GAP, CT_HEIGHT, BOGIE_DIFF
    for (const [code, text] of [
      ["GAP", /зазоры между грузом и бортами \(стенками\)/],
      ["CT_HEIGHT", /высота центра тяжести над уровнем головки рельса/],
      ["BOGIE_DIFF", /разность нагрузок на тележки/],
      ["FORKLIFT", /нагрузка от колёс погрузчика/],
      ["CT_LONG", /продольное смещение центра тяжести/],
      ["CT_LAT", /поперечное смещение центра тяжести/],
    ] as const) {
      const plan = {
        ...BASE_PLAN,
        norms: { ...BASE_PLAN.norms, checks: [{ name: code, status: "NOT_CHECKED" }] },
      };
      render(<StatusBar plan={plan} />);
      const label = screen.getByText(text);
      expect(label, code).toBeInTheDocument();
      // точный код остаётся в подсказке строки для сверки с сервером
      expect(label).toHaveAttribute("title", code);
      cleanup();
    }
  });

  it("неприменимое правило названо причиной, а не позиционным номером (v85)", () => {
    // живой случай крытого вагона: «не проверялась проверка 5» вместо нормы
    const plan = {
      ...BASE_PLAN,
      norms: {
        ...BASE_PLAN.norms,
        checks: [
          { name: "gate1", status: "PASSED" },
          { name: "CT_HEIGHT", status: "NOT_CHECKED", reason: "вне области применимости: открытый ПС (полувагон, платформа)" },
        ],
      },
    };
    render(<StatusBar plan={plan} />);
    expect(screen.getByText(/высота центра тяжести над уровнем головки рельса/)).toBeInTheDocument();
    expect(screen.getByText(/вне области применимости: открытый вагон/)).toBeInTheDocument();
    expect(screen.queryByText(/проверка \d/)).not.toBeInTheDocument();
  });

  it("код причины отказа назван нормой из словаря панели, а не общей фразой (v92)", () => {
    // живой случай платформы: сервер трижды прислал нарушение опрокидывания
    // без пояснения — строка норм выходила тремя одинаковыми «нарушение
    // проверка правил перевозки», имя нормы и действие терялись
    const code = "ТРЕБУЕТСЯ_ЗАКРЕПЛЕНИЕ_ОТ_ОПРОКИДЫВАНИЯ";
    expect(gateCheckTitle({ name: code, status: "VIOLATION" })).toBe("Требуется крепление от опрокидывания");
    expect(gateCheckDetail({ name: code, status: "VIOLATION" }))
      .toBe("что сделать: добавьте крепление от опрокидывания или уменьшите высоту штабеля");
    const plan = {
      ...BASE_PLAN,
      norms: { ...BASE_PLAN.norms, checks: [{ name: code, status: "VIOLATION" }, { name: code, status: "VIOLATION" }] },
    };
    render(<StatusBar plan={plan} />);
    // каждая строка называет норму; общей фразы без имени на экране нет
    expect(screen.getAllByText("Требуется крепление от опрокидывания")).toHaveLength(2);
    expect(screen.getAllByText(/что сделать: добавьте крепление от опрокидывания/)).toHaveLength(2);
    expect(screen.queryByText("нарушение проверка правил перевозки")).not.toBeInTheDocument();
  });

  it("isGateTrace: строкой расчёта считается строка без статуса и без имени", () => {
    expect(isGateTrace({})).toBe(true);
    expect(isGateTrace({ formula: "l_c = ...", result_mm: 3000 })).toBe(true);
    // есть статус или имя — это проверка, а не след расчёта
    expect(isGateTrace({ status: "OK" })).toBe(false);
    expect(isGateTrace({ name: "GAP" })).toBe(false);
    expect(isGateTrace({ name: "GAP", status: "NOT_CHECKED" })).toBe(false);
  });

  it("известное имя проверки подписано человекочитаемо, точное имя — в подсказке", () => {
    const plan = {
      ...BASE_PLAN,
      norms: {
        ...BASE_PLAN.norms,
        checks: [{ name: "ГЛАВА_11_ПРОВЕРКА_ЦТ", status: "PASSED" }],
      },
    };
    render(<StatusBar plan={plan} />);
    const label = screen.getByText(/глава 11 — проверка центра тяжести груза/);
    expect(label).toHaveAttribute("title", "ГЛАВА_11_ПРОВЕРКА_ЦТ");
    // сырой код на виду не остаётся
    expect(screen.queryByText("ГЛАВА_11_ПРОВЕРКА_ЦТ")).not.toBeInTheDocument();
  });

  it("выделяет непройденные гейты и нарушение норм", () => {
    const plan = {
      ...BASE_PLAN,
      gate1_status: "FAILED" as const,
      gate2_status: "FAILED" as const,
      norms: { norms_status: "VIOLATION" as const, compliance_status: "NON_TYPICAL" as const, checks: [] },
    };
    render(<StatusBar plan={plan} />);

    expect(screen.getByText("проверка размещения: не пройдена").closest(".chip")).toHaveClass("bad");
    expect(screen.getByText("проверка крепления: не пройдена").closest(".chip")).toHaveClass("bad");
    expect(screen.getByText("правила перевозки: не пройдена — есть нарушения правил").closest(".chip")).toHaveClass("warn");
  });
});

describe("StatusBar — отказ плана", () => {
  const failed = (codes: string[]) => ({
    ...BASE_PLAN,
    result_status: "FAILED" as const,
    gate2_status: "FAILED" as const,
    failure_reason: codes.map((code) => ({ code, objects: [] })),
  });

  it("одинаковые коды отказа схлопываются со счётчиком", () => {
    render(<StatusBar plan={failed(["МЕСТО_ЗАБЛОКИРОВАНО", "МЕСТО_ЗАБЛОКИРОВАНО", "МЕСТО_ЗАБЛОКИРОВАНО"])} />);
    const chips = screen.getAllByText(/Место не проходит через дверной проём/);
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toContain("×3");
  });

  it("разные коды отказа показываются отдельными чипами", () => {
    render(<StatusBar plan={failed(["ПЕРЕГРУЗ_МАССА", "ЦТ_ТЕЛЕЖКИ"])} />);
    expect(screen.getByText(/Превышена грузоподъёмность/)).toBeInTheDocument();
    expect(screen.getByText(/Разница нагрузки на колёсные пары/)).toBeInTheDocument();
  });

  it("неизвестный код отказа — фразой на виду, код в подсказке (не молчим)", () => {
    render(<StatusBar plan={failed(["СОВЕРШЕННО_НОВЫЙ_КОД"])} />);
    expect(screen.queryByText("СОВЕРШЕННО_НОВЫЙ_КОД")).not.toBeInTheDocument();
    expect(screen.getByTitle("СОВЕРШЕННО_НОВЫЙ_КОД")).toHaveTextContent("отказ без расшифровки");
  });
});

describe("StatusBar — отказ говорит, что изменить (v80)", () => {
  const failed = (codes: string[]): Plan => ({
    ...BASE_PLAN,
    result_status: "FAILED" as const,
    failure_reason: codes.map((code) => ({ code, objects: [] })),
  });

  it("рядом с причиной отказа — практическая подсказка что сделать", () => {
    render(<StatusBar plan={failed(["ПЕРЕГРУЗ_МАССА"])} />);
    // причина словами
    expect(screen.getByText(/Превышена грузоподъёмность вагона/)).toBeInTheDocument();
    // действие из словаря FAILURE_ACTION
    expect(screen.getByText(/Что сделать: разделите груз на две партии или выберите вагон грузоподъёмнее/)).toBeInTheDocument();
  });

  it("для неизвестного кода — честный общий совет без выдумки", () => {
    render(<StatusBar plan={failed(["СОВЕРШЕННО_НОВЫЙ_КОД"])} />);
    expect(screen.getByText(/Что сделать: измените комплект груза или параметры расчёта и повторите/)).toBeInTheDocument();
  });

  it("несколько причин — у каждой своя подсказка", () => {
    render(<StatusBar plan={failed(["ПЕРЕГРУЗ_МАССА", "НЕТ_ТОЧЕК_ПРИВЯЗКИ"])} />);
    expect(screen.getByText(/Что сделать: разделите груз на две партии/)).toBeInTheDocument();
    expect(screen.getByText(/Что сделать: выберите вагон с точками для крепления растяжками/)).toBeInTheDocument();
  });
});

describe("StatusBar — объёмный груз со статусом FAILED, но с планом (v137)", () => {
  it("думпкар: FAILED + размещённые места → PDF/DXF заблокированы: сервер не отдаёт файл", () => {
    // живой сервер для думпкара отдаёт result_status FAILED в чипе и при
    // полностью размещённом грузе (нормы массы главы 5 план не выпускают), но
    // _exportable знает только SUCCESS и PARTIALLY_PLACED: на PDF/DXF такой план
    // получает 409. Прежнее исключение панели включало кнопки, и каждый клик
    // заканчивался отказом вместо файла
    const dumpPlan: Plan = {
      ...BASE_PLAN,
      wagon_id: "31-673",
      result_status: "FAILED",
      fastening: { means: [{ средство: "конструкцией кузова" } as never], sequence_ok: true, tie_points_ok: true },
      norms: { norms_status: "PASSED", compliance_status: "NON_TYPICAL", checks: [{ code: "ok" } as never] },
    };
    render(<StatusBar plan={dumpPlan} wagonType="open" openKind="dumpcar" />);
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" })).toBeDisabled();
    // причина названа словами на экране, а не только в подсказке кнопки
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
  });

  it("настоящий отказ (FAILED без мест и ведомости) по-прежнему блокирует эскиз", () => {
    const failed: Plan = {
      ...BASE_PLAN,
      placed: [],
      result_status: "FAILED",
      failure_reason: [{ code: "ПРЕДПРОВЕРКА", objects: [] }],
    };
    render(<StatusBar plan={failed} />);
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeDisabled();
  });
});

describe("StatusBar — эскиз и чертёж отказанного плана (v70)", () => {
  const failed: Plan = {
    ...BASE_PLAN,
    result_status: "FAILED",
    failure_reason: [{ code: "ПРЕДПРОВЕРКА", objects: [] }],
  };

  it("PDF и DXF заблокированы с причиной, ведомость доступна", () => {
    render(<StatusBar plan={failed} />);
    const pdf = screen.getByRole("button", { name: "Скачать PDF-эскиз плана" });
    const dxf = screen.getByRole("button", { name: "Скачать DXF-чертёж плана" });
    expect(pdf).toBeDisabled();
    expect(dxf).toBeDisabled();
    expect(pdf.getAttribute("title")).toMatch(/отказом|не хватает данных|не построен/);
    // ведомость крепления остаётся доступной — отказ тоже нужно оформить
    expect(screen.getByRole("button", { name: /ведомость крепления в JSON/ })).toBeEnabled();
  });

  it("хоппер без размеченной геометрии — отказ назван статусом NO_PLAN, а не пустым частичным планом (v107)", () => {
    // хоппер v100 без размеров кузова: placed пуст. Прежняя версия блокировала
    // выгрузку по признаку «PARTIALLY_PLACED без мест», но сервер такой случай
    // отдаёт как NO_PLAN (§3.1: частичный успех без размещённых мест невозможен)
    // и файлы для него не отдаёт — проверяем именно его
    const noGeom = {
      ...BASE_PLAN,
      result_status: "NO_PLAN" as const,
      placed: [],
      unplaced: [{ type_id: "зерно", quantity: 5, reason: "геометрия кузова не размечена" }],
    };
    render(<StatusBar plan={noGeom} />);
    const pdf = screen.getByRole("button", { name: "Скачать PDF-эскиз плана" });
    const dxf = screen.getByRole("button", { name: "Скачать DXF-чертёж плана" });
    expect(pdf).toBeDisabled();
    expect(dxf).toBeDisabled();
    expect(pdf.getAttribute("title")).toMatch(/отказом|не хватает данных|не построен/);
  });

  it("частичный план — эскиз доступен, с местами и без них (контракт _exportable)", () => {
    // сервер экспортирует любой PARTIALLY_PLACED; панель не должна быть строже
    for (const placed of [[], BASE_PLAN.placed]) {
      cleanup();
      const partial = { ...BASE_PLAN, result_status: "PARTIALLY_PLACED" as const, placed };
      render(<StatusBar plan={partial} />);
      expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" })).toBeEnabled();
    }
  });

  it("для размещённого плана кнопки эскиза активны", () => {
    render(<StatusBar plan={BASE_PLAN} />);
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" })).toBeEnabled();
  });

  it("причина блокировки видна в разметке, а не только при наведении", () => {
    render(<StatusBar plan={failed} />);
    // подсказка title доступна не всем: причина названа и обычным текстом
    expect(screen.getByText(/Эскиз и чертёж не выгружаются: расчёт завершился отказом/)).toBeInTheDocument();
    // ведомость при этом остаётся доступной — отказ тоже нужно оформить
    expect(screen.getByRole("button", { name: /ведомость крепления в JSON/ })).toBeEnabled();
  });

  it("NEEDS_DATA: эскиз и чертёж заблокированы с причиной — сервер их не отдаёт (409)", () => {
    // сервер отвечает на PDF/DXF для плана NEEDS_DATA отказом 409 «план со
    // статусом NEEDS_DATA не выгружается»: панель оставляла кнопки активными, и
    // каждый клик заканчивался ошибкой вместо названной причины
    const needs = { ...BASE_PLAN, result_status: "NEEDS_DATA" as const };
    render(<StatusBar plan={needs} />);
    expect(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Скачать DXF-чертёж плана" })).toBeDisabled();
    expect(screen.getByText(/Эскиз и чертёж не выгружаются/)).toBeInTheDocument();
    // ведомость остаётся доступной — отказ тоже нужно оформить
    expect(screen.getByRole("button", { name: /ведомость крепления в JSON/ })).toBeEnabled();
  });

  it("матрица выгрузки сверена с контрактом сервера (_exportable)", () => {
    // сервер отдаёт PDF/DXF только для SUCCESS и PARTIALLY_PLACED (app/main.py,
    // _exportable) — панель не имеет права быть строже или мягче этого правила
    const pdfDisabled = (status: Plan["result_status"], placed: number) => {
      const html = renderToStaticMarkup(
        <StatusBar
          plan={{
            ...BASE_PLAN,
            result_status: status,
            placed: Array.from({ length: placed }, () => BASE_PLAN.placed[0]),
          }}
        />,
      );
      // атрибуты кнопки в SSR идут в порядке JSX: disabled встречается до aria-label
      const btn = /<button\b[^>]*aria-label="Скачать PDF-эскиз плана"[^>]*>/.exec(html);
      return !!btn && /\bdisabled\b/.test(btn[0]);
    };
    expect(pdfDisabled("SUCCESS", 1)).toBe(false);
    expect(pdfDisabled("PARTIALLY_PLACED", 1)).toBe(false);
    // частичный план без размещённых мест сервер тоже экспортирует — панель не
    // должна блокировать то, что сервер отдаёт
    expect(pdfDisabled("PARTIALLY_PLACED", 0)).toBe(false);
    expect(pdfDisabled("FAILED", 1)).toBe(true);
    expect(pdfDisabled("NO_PLAN", 0)).toBe(true);
    expect(pdfDisabled("NEEDS_DATA", 0)).toBe(true);
  });

  it("у построенного плана строка блокировки не показывается", () => {
    render(<StatusBar plan={BASE_PLAN} />);
    expect(screen.queryByText(/Эскиз и чертёж не выгружаются/)).not.toBeInTheDocument();
  });

  it("клик по заблокированному эскизу не уходит в скачивание", async () => {
    render(<StatusBar plan={failed} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Скачать PDF-эскиз плана" }));
    });
    expect(downloadFile).not.toHaveBeenCalled();
  });
});

describe("StatusBar — дружелюбные подписи (v76)", () => {
  it("частичный план: размещено N из M с пояснением", () => {
    const plan = {
      ...BASE_PLAN,
      result_status: "PARTIALLY_PLACED" as const,
      unplaced: [
        { type_id: "box", quantity: 3, reason: "does_not_fit" },
        { type_id: "box2", quantity: 2, reason: "no_support" },
      ],
    };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    expect(html).toContain("размещено 1 из 6 — остальное не поместилось");
    expect(html).toContain("не поместилось: 5");
    // частичный план объяснён: причины «не поместилось» — словами прямо в тексте чипа
    expect(html).toContain("потому что не влезает по габаритам; нет опоры снизу");
    expect(html).not.toContain("не вошло");
    expect(html).not.toContain("не вошло");
  });

  it("статусы проверок норм — словами, а не кодами PASSED/OK", () => {
    const plan = {
      ...BASE_PLAN,
      norms: {
        norms_status: "PASSED" as const,
        compliance_status: "NON_TYPICAL" as const,
        checks: [{ name: "Опора", status: "PASSED" }, { name: "Габарит", status: "FAILED" }],
      },
    };
    render(<StatusBar plan={plan} />);
    expect(screen.getByText("Нормативные проверки по правилам (2)")).toBeInTheDocument();
    expect(screen.getAllByText("пройдена")).toHaveLength(1);
    expect(screen.getByText("не пройдена")).toBeInTheDocument();
    expect(screen.queryByText("PASSED")).not.toBeInTheDocument();
  });
});

describe("StatusBar — неизвестные коды гейтов и проверок (v76, ветки fallback)", () => {
  it("неизвестный статус гейта — фразой на виду, код в подсказке, а не «undefined»", () => {
    const plan = {
      ...BASE_PLAN,
      gate1_status: "WEIRD_GATE" as never,
      gate2_status: "WEIRD_GATE2" as never,
    };
    const html = renderToStaticMarkup(<StatusBar plan={plan} />);
    // сырые коды не в тексте чипов — только в подсказках
    expect(html).not.toContain("проверка размещения: WEIRD_GATE");
    expect(html).not.toContain("проверка крепления: WEIRD_GATE2");
    expect(html).toContain('title="WEIRD_GATE"');
    expect(html).toContain('title="WEIRD_GATE2"');
  });

  it("v82: неизвестный машинный статус проверки не показываем сырым", () => {
    // раньше в списке проверок появлялся код «WEIRD_CHECK»; теперь на виду
    // общая формулировка, точное значение остаётся в подсказке строки
    const plan = {
      ...BASE_PLAN,
      norms: {
        norms_status: "PASSED" as const,
        compliance_status: "NON_TYPICAL" as const,
        checks: [{ name: "Нечто", status: "WEIRD_CHECK" }],
      },
    };
    render(<StatusBar plan={plan} />);
    expect(screen.getByText("статус не расшифрован")).toBeInTheDocument();
    expect(screen.queryByText("WEIRD_CHECK")).not.toBeInTheDocument();
    // подсказка начинается словами и содержит точное значение для сверки
    expect(screen.getByTitle(/статус не расшифрован; точное значение сервера: WEIRD_CHECK/)).toBeInTheDocument();
  });

  it("v82: уточнение проверки без смысла («ТРЕБУЕТСЯ») в строку не попадает", () => {
    const plan = {
      ...BASE_PLAN,
      norms: {
        norms_status: "PASSED" as const,
        compliance_status: "NON_TYPICAL" as const,
        checks: [{ name: "Нечто", status: "PASSED", detail: "ТРЕБУЕТСЯ" }],
      },
    };
    render(<StatusBar plan={plan} />);
    expect(document.body.textContent).not.toContain("ТРЕБУЕТСЯ");
  });
});

describe("StatusBar — причина неприменимости нормы называет свой вагон (v85)", () => {
  const planWithReason = {
    ...BASE_PLAN,
    norms: {
      ...BASE_PLAN.norms,
      checks: [
        {
          name: "CT_HEIGHT",
          status: "NOT_CHECKED",
          reason: "вне области применимости: открытый ПС (полувагон, платформа)",
        },
      ],
    },
  };

  it("у цистерны причина неприменимости дополняется её видом", () => {
    render(<StatusBar plan={planWithReason} wagonType="tank" />);
    const det = document.querySelector("details.norms-checks");
    if (det instanceof HTMLDetailsElement) det.open = true;
    const row = screen.getByText(/вне области применимости: открытый вагон/);
    expect(row.textContent).toContain("; этот вагон — цистерна");
  });

  it("без вида вагона причина остаётся как отдал сервер", () => {
    render(<StatusBar plan={planWithReason} />);
    const det = document.querySelector("details.norms-checks");
    if (det instanceof HTMLDetailsElement) det.open = true;
    const row = screen.getByText(/вне области применимости: открытый вагон/);
    expect(row.textContent).not.toContain("этот вагон");
  });

  it("к обычным строкам уточнение не добавляется", () => {
    const plan = {
      ...BASE_PLAN,
      norms: { ...BASE_PLAN.norms, checks: [{ name: "gate1", status: "PASSED" }] },
    };
    render(<StatusBar plan={plan} wagonType="tank" />);
    expect(screen.queryByText(/этот вагон/)).not.toBeInTheDocument();
  });
});

describe("StatusBar — источник плана словами и имена проверок (v77)", () => {
  it("CATALOG и L1+L2 → человеческие подписи, сырой код в подсказке чипа", () => {
    const catalog = renderToStaticMarkup(<StatusBar plan={{ ...BASE_PLAN, plan_source: "CATALOG" }} />);
    expect(catalog).toContain("источник плана: типовая схема из каталога");
    expect(catalog).toContain('title="источник плана: типовая схема из каталога; код сервера: CATALOG"');
    const l2 = renderToStaticMarkup(<StatusBar plan={{ ...BASE_PLAN, plan_source: "L1+L2" }} />);
    expect(l2).toContain("источник плана: рассчитано решателем с дорешиванием");
    expect(l2).toContain('title="источник плана: рассчитано решателем с дорешиванием; код сервера: L1+L2"');
  });

  it("неизвестный код источника называем состоянием, а не «undefined» или латиницей", () => {
    const html = renderToStaticMarkup(<StatusBar plan={{ ...BASE_PLAN, plan_source: "WEIRD" as never }} />);
    expect(html).toContain("источник плана: источник не расшифрован");
    // точное значение остаётся в подсказке для сверки с сервером
    expect(html).toContain("код сервера: WEIRD");
  });

  it("имена проверок норм — словами через chapterText, служебный код в подсказке; пустое имя — «проверка N»", () => {
    const plan = {
      ...BASE_PLAN,
      norms: {
        norms_status: "PASSED" as const,
        compliance_status: "NON_TYPICAL" as const,
        checks: [
          { name: "ГЛАВА_11_ПРОВЕРКА_ЦТ", status: "PASSED" },
          { name: "", status: "FAILED" },
        ],
      },
    };
    render(<StatusBar plan={plan} />);
    expect(screen.getByText("глава 11 — проверка центра тяжести груза")).toBeInTheDocument();
    // пустое имя — общей фразой, а не позиционным номером «проверка 2»
    expect(screen.getByText("проверка правил перевозки")).toBeInTheDocument();
    expect(screen.queryByText(/проверка \d/)).not.toBeInTheDocument();
    // сырой код — только в title, не в тексте
    expect(screen.queryByText("ГЛАВА_11_ПРОВЕРКА_ЦТ")).not.toBeInTheDocument();
  });
});
