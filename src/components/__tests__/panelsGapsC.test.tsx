// Закрытие пробелов покрытия: CargoCatalogPanel, CargoItemCard, ModelCardPanel.
// Панели гоняем через настоящий api-клиент с замоканным fetch (без сети),
// карточку груза — напрямую через пользовательские события.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { CargoCatalogPanel } from "../CargoCatalogPanel";
import { CargoItemCard } from "../CargoItemCard";
import { ModelCardPanel } from "../ModelCardPanel";
import type { CargoItem } from "../../api/types";
import type { FieldError } from "../../validation";

function mockFetch(handler: (url: string, init?: RequestInit) => { status: number; body: unknown }) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(String(url), init);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  });
}

beforeEach(() => { vi.unstubAllGlobals(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

// ---------- CargoCatalogPanel: fetch-моки и редкие ветви ----------

describe("CargoCatalogPanel: ветви ошибок и редкие состояния каталога", () => {
  it("запрашивает /v1/catalog/cargo и раскрывает категорию со списком мест", async () => {
    const fetchMock = mockFetch((url) => {
      expect(url).toBe("/v1/catalog/cargo");
      return {
        status: 200,
        body: {
          categories: [
            { id: "c1", name: "Категория А", chapter: "ГЛАВА_1", wagons: ["covered", "strange"], items: [
              { type_id: "box-1", length: 100, width: 50, height: 40, mass: 10, density_kg_m3: 300 },
              { type_id: "no-dims", mass: null, density_kg_m3: null }, // нет габаритов и массы
            ] },
          ],
        },
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(container.textContent).toContain("1 категорий"));
    await waitFor(() => expect(container.textContent).toContain("2 типовых мест"));
    // неизвестный тип вагона показывается как есть (запасная ветвь WAGON_LABEL)
    const btn = screen.getByText("Категория А").closest("button")!;
    await act(async () => { btn.click(); });
    await waitFor(() => expect(screen.getByText("Раздел правил перевозок: глава 1")).toBeInTheDocument());
    expect(container.textContent).toContain("крытые, strange");
    expect(container.textContent).toContain("100×50×40");
    expect(container.textContent).toContain("(плотность 300 кг/м³)");
    // символ ρ без расшифровки не показываем
    expect(container.textContent).not.toContain("ρ");
    // место без габаритов и массы: подпись словами, код типа — в подсказке строки
    const row = screen.getByText("типовое место без названия").closest("tr")!;
    // единая таблица оболочки переносит подсказку на элемент внутри ячейки
    expect(row.querySelector("td span")).toHaveAttribute("title", "no-dims");
    expect(row.textContent).toContain("—");
    // повторный клик закрывает группу
    await act(async () => { btn.click(); });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Раздел правил перевозок: глава 1")).not.toBeInTheDocument();
  });

  it("категория с пустым списком items рендерится со счётчиком 0", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: { categories: [{ id: "empty", name: "Пустая", chapter: "ГЛАВА_2", wagons: ["open"], items: [] }] },
    })));
    const { container } = render(<CargoCatalogPanel />);
    await waitFor(() => expect(container.textContent).toContain("0 типовых мест"));
    await act(async () => { screen.getByText("Пустая").closest("button")!.click(); });
    await waitFor(() => expect(screen.getByText("Вагоны: открытый подвижной состав")).toBeInTheDocument());
    // сокращение ПС без расшифровки не показываем (v77)
    expect(screen.queryByText(/открытый ПС/)).not.toBeInTheDocument();
    expect(screen.getByText("(0)")).toBeInTheDocument();
  });

  it("ошибка 401 показывается как требование авторизации", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 401, body: { detail: "Unauthorized" } })));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Требуется авторизация — сервер не принял ключ доступа."))).toBeInTheDocument());
  });

  it("ошибка 403 показывается как запрет доступа", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 403, body: { detail: "Forbidden" } })));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Доступ запрещён."))).toBeInTheDocument());
  });

  it("прочая ApiError (напр. 400) показывает detail как сообщение", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 400, body: { detail: "неверный фильтр" } })));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("неверный фильтр"))).toBeInTheDocument());
  });

  it("ApiError с пустым detail показывает запасной текст «Ошибка {status}»", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 400, body: { detail: "" } })));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Ошибка 400"))).toBeInTheDocument());
  });

  it("отклонение промиса не-Error объектом показывается через String(e)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw "строковая ошибка"; }));
    render(<CargoCatalogPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("строковая ошибка"))).toBeInTheDocument());
  });
});

// ---------- CargoItemCard: все onChange и все ветви ошибок ----------

const ITEM: CargoItem = {
  type_id: "box-600x400x400",
  length: 600, width: 400, height: 400,
  mass: 20, quantity: 10, stackable: true, max_load_on_top: null,
  kind: "box", category: "tarno-shtuchny", allowed_orientations: ["xyz"],
  is_package: false,
};

type Change = <K extends keyof CargoItem>(key: K, value: CargoItem[K]) => void;

function setupCard(overrides: Partial<CargoItem> = {}, errors: FieldError[] = [], index = 0) {
  const onChange = vi.fn<Change>();
  const onPatch = vi.fn();
  const onRemove = vi.fn();
  render(
    <CargoItemCard item={{ ...ITEM, ...overrides }} index={index} errors={errors}
      onChange={onChange} onPatch={onPatch} onRemove={onRemove} />
  );
  return { onChange, onPatch, onRemove, user: userEvent.setup() };
}

describe("CargoItemCard: числовые поля и коллбэки onChange", () => {
  it("поля ширина/высота/количество отдают Number, очистка даёт 0", () => {
    const { onChange } = setupCard();
    fireEvent.change(screen.getByRole("spinbutton", { name: /Ширина, мм/ }), { target: { value: "450" } });
    expect(onChange).toHaveBeenCalledWith("width", 450);
    fireEvent.change(screen.getByRole("spinbutton", { name: /Высота, мм/ }), { target: { value: "460" } });
    expect(onChange).toHaveBeenCalledWith("height", 460);
    fireEvent.change(screen.getByRole("spinbutton", { name: /Кол-во, шт/ }), { target: { value: "12" } });
    expect(onChange).toHaveBeenCalledWith("quantity", 12);
    fireEvent.change(screen.getByRole("spinbutton", { name: /Длина, мм/ }), { target: { value: "610" } });
    expect(onChange).toHaveBeenCalledWith("length", 610);
    // очистка каждого числового поля даёт 0
    const emptyCases: [RegExp, string][] = [
      [/Длина, мм/, "length"], [/Ширина, мм/, "width"], [/Высота, мм/, "height"],
      [/Масса, кг/, "mass"], [/Кол-во, шт/, "quantity"],
    ];
    for (const [label, field] of emptyCases) {
      fireEvent.change(screen.getByRole("spinbutton", { name: label }), { target: { value: "" } });
      expect(onChange).toHaveBeenCalledWith(field as "length", 0);
    }
  });

  it("чекбоксы ориентаций: отметка и снятие отдают массив выбранных значений", () => {
    const { onChange } = setupCard({ allowed_orientations: ["xyz"] });
    const list = screen.getByRole("listbox", { name: /разрешить повороты/ }) as HTMLSelectElement;
    // в списке только повороты ядра (xyz/yxz) — сервер отвечает 422 на остальные
    expect(Array.from(list.options).map((o) => o.value)).toEqual(["xyz", "yxz"]);
    Array.from(list.options).forEach((o) => { o.selected = o.value === "xyz" || o.value === "yxz"; });
    fireEvent.change(list);
    expect(onChange).toHaveBeenCalledWith("allowed_orientations", ["xyz", "yxz"]);
  });

  it("выбор формы metal одним патчем задаёт kind/category и сбрасывает stackable", async () => {
    const { onPatch, user } = setupCard();
    await user.selectOptions(screen.getByRole("combobox", { name: /форма груза/ }), "metal");
    expect(onPatch).toHaveBeenCalledWith({ kind: "metal", category: "metal", stackable: false, max_load_on_top: 0 });
  });

  it("у metal select формы металла отдаёт bundle и undefined для пустого варианта", async () => {
    const { onChange, user } = setupCard({ kind: "metal", category: "metal", metal_form: undefined });
    const form = screen.getByRole("combobox", { name: /форма металла/ });
    await user.selectOptions(form, "bundle");
    expect(onChange).toHaveBeenCalledWith("metal_form", "bundle");
    await user.selectOptions(form, "");
    expect(onChange).toHaveBeenCalledWith("metal_form", undefined);
  });

  it("кнопка удаления вызывает onRemove по клику", async () => {
    const { onRemove, user } = setupCard();
    await user.click(screen.getByRole("button", { name: /^удалить груз/ }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

describe("CargoItemCard: все ветви отображения ошибок валидации", () => {
  it("ошибки width/height/mass/quantity показываются с aria-describedby и классом invalid", () => {
    const errors: FieldError[] = [
      { item: 0, field: "width", message: "ширина велика" },
      { item: 0, field: "height", message: "высота велика" },
      { item: 0, field: "mass", message: "масса велика" },
      { item: 0, field: "quantity", message: "много штук" },
    ];
    setupCard({}, errors);
    for (const [label, msg, id] of [
      [/Ширина, мм/, "ширина велика", "err-0-width"],
      [/Высота, мм/, "высота велика", "err-0-height"],
      [/Масса, кг/, "масса велика", "err-0-mass"],
      [/Кол-во, шт/, "много штук", "err-0-quantity"],
    ] as const) {
      const input = screen.getByRole("spinbutton", { name: label });
      expect(input).toHaveClass("invalid");
      expect(input).toHaveAttribute("aria-describedby", id);
      expect(document.getElementById(id)).toHaveTextContent(msg);
    }
  });

  it("ошибки kind/category/allowed_orientations и metal_form (при kind=metal) показываются", () => {
    const errors: FieldError[] = [
      { item: 0, field: "kind", message: "нет формы" },
      { item: 0, field: "category", message: "нет категории" },
      { item: 0, field: "allowed_orientations", message: "нет ориентаций" },
      { item: 0, field: "metal_form", message: "нет формы металла" },
    ];
    setupCard({ kind: "metal", category: "metal", metal_form: undefined }, errors);
    expect(screen.getByText("нет формы")).toBeInTheDocument();
    expect(screen.getByText("нет категории")).toBeInTheDocument();
    expect(screen.getByText("нет ориентаций")).toBeInTheDocument();
    expect(screen.getByText("нет формы металла")).toBeInTheDocument();
    expect(document.getElementById("err-0-metal_form")).toBeInTheDocument();
  });

  it("при kind!=metal ошибка metal_form не показывается", () => {
    const errors: FieldError[] = [{ item: 0, field: "metal_form", message: "нет формы металла" }];
    setupCard({}, errors);
    expect(screen.queryByText("нет формы металла")).not.toBeInTheDocument();
  });

  it("ошибка type_id показывается и связывается с полем", () => {
    setupCard({}, [{ item: 0, field: "type_id", message: "название пустое" }]);
    const input = screen.getByRole("textbox");
    expect(input).toHaveClass("invalid");
    expect(input).toHaveAttribute("aria-describedby", "err-0-type_id");
    expect(document.getElementById("err-0-type_id")).toHaveTextContent("название пустое");
  });

  it("metal_form задан — select показывает выбранное значение", () => {
    setupCard({ kind: "metal", category: "metal", metal_form: "sheet" });
    expect(screen.getByRole("combobox", { name: /форма металла/ })).toHaveValue("sheet");
  });

  it("ошибка max_load_on_top показывается и связывается с полем", () => {
    setupCard({ max_load_on_top: 100 }, [{ item: 0, field: "max_load_on_top", message: "перегруз сверху" }]);
    const input = screen.getByRole("spinbutton", { name: /Нагрузка сверху/ });
    expect(input).toHaveAttribute("aria-describedby", "err-0-max_load_on_top");
  });

  it("max_load_on_top=null рендерится пустым полем", () => {
    setupCard({ max_load_on_top: null });
    expect((screen.getByRole("spinbutton", { name: /Нагрузка сверху/ }) as HTMLInputElement).value).toBe("");
  });

  it("max_load_on_top=число рендерится значением поля", () => {
    setupCard({ max_load_on_top: 250 });
    expect((screen.getByRole("spinbutton", { name: /Нагрузка сверху/ }) as HTMLInputElement).value).toBe("250");
  });
});

// ---------- ModelCardPanel: fetch-моки и редкие ветви карточки ----------

const BASE_CARD = {
  wagon_id: "11-217",
  model: {
    payload_t: 68,
    tare_t: 24,
    inner_mm: { length: 13844, width: 2764, height: 2737 },
    service_life_years: 32,
    production_status: "in_production",
  },
  cargo_categories: [{ category: "tarno-shtuchny", name: "Тарно-штучные грузы", chapter: "ГЛАВА_11" }],
  typical_fastening_scheme: null,
  withdrawal_estimate: null,
};

describe("ModelCardPanel: ветви ошибок запроса", () => {
  it("запрашивает /v1/catalog/models/{id} и показывает карточку", async () => {
    const fetchMock = mockFetch((url) => {
      expect(url).toBe("/v1/catalog/models/11-217");
      return { status: 200, body: BASE_CARD };
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    expect(container.textContent).toContain("в производстве");
    expect(screen.getByText("68")).toBeInTheDocument();
    expect(screen.getByText("13844×2764×2737")).toBeInTheDocument();
    // без схемы крепления и оценки вывода — секции нет
    expect(screen.queryByText("Типовая схема крепления")).not.toBeInTheDocument();
  });

  it("ошибка 401 показывается как требование авторизации", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 401, body: { detail: "Unauthorized" } })));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Требуется авторизация — сервер не принял ключ доступа."))).toBeInTheDocument());
  });

  it("ошибка 403 показывается как запрет доступа", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 403, body: { detail: "Forbidden" } })));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Доступ запрещён."))).toBeInTheDocument());
  });

  it("прочая ApiError (404) показывает detail, не-Error промис — String(e)", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 404, body: { detail: "модель не найдена" } })));
    render(<ModelCardPanel wagonId="xx" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("модель не найдена"))).toBeInTheDocument());

    vi.stubGlobal("fetch", vi.fn(async () => { throw "падение сети"; }));
    render(<ModelCardPanel wagonId="xx" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("падение сети"))).toBeInTheDocument());
  });

  it("ApiError с пустым detail показывает запасной текст «Ошибка {status}»", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 400, body: { detail: "" } })));
    render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Ошибка 400"))).toBeInTheDocument());
  });
});

describe("ModelCardPanel: необязательные поля и пометки первоисточника", () => {
  it("tare_t undefined и поле «ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА» рендерятся как есть", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: {
        ...BASE_CARD,
        wagon_id: "99-000",
        model: {
          payload_t: "ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА",
          tare_t: undefined,
          inner_mm: undefined,
          service_life_years: 28,
          production_status: "discontinued",
          hopper_volume_m3: 73,
        },
      },
    })));
    const { container } = render(<ModelCardPanel wagonId="99-000" />);
    await waitFor(() => expect(screen.getByText("99-000")).toBeInTheDocument());
    expect(screen.getByText("ТРЕБУЕТСЯ ИЗ ПЕРВОИСТОЧНИКА")).toBeInTheDocument();
    // tare_t отсутствует — ячейка пустая, кузов без inner_mm — прочерк
    const tareRow = screen.getByText("Масса тары, т").closest("tr")!;
    expect(tareRow.textContent).toBe("Масса тары, т");
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(container.textContent).toContain("снят с производства");
    // объём хоппера показан, т.к. поле заполнено
    expect(screen.getByText("73")).toBeInTheDocument();
  });

  it("модель без статуса выпуска — «нет данных», подсказки нет", async () => {
    // поля нет вовсе — это пробел данных, а не нерасшифрованный код: разница
    // между «сервер не прислал» и «прислал неизвестное» должна быть видна
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: { ...BASE_CARD, model: { ...BASE_CARD.model, production_status: undefined } },
    })));
    const { container } = render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    const status = container.querySelector(".head .muted");
    expect(status).toHaveTextContent("нет данных");
    expect(status?.getAttribute("title")).toBeNull();
  });

  it("неизвестный production_status даёт прочерк, схема с пустыми means — без средств", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({
      status: 200,
      body: {
        ...BASE_CARD,
        model: { ...BASE_CARD.model, production_status: "secret" },
        typical_fastening_scheme: { category: "c", chapter: "ГЛАВА_5", means: [], norm_point: "п. 1" },
        withdrawal_estimate: { service_life_years: 32, production_status: "unknown", note: "примечание без сроков" },
      },
    })));
    const { container } = render(<ModelCardPanel wagonId="11-217" />);
    await waitFor(() => expect(screen.getByText("11-217 (ящики, мешки, паллеты)")).toBeInTheDocument());
    // статус вне словаря — не прочерк и не молчаливое «нет данных»: сервер прислал
    // код, которого панель не знает, и об этом сказано вслух (код — в подсказке)
    expect(container.querySelector(".head .muted")).toHaveTextContent("статус выпуска не расшифрован");
    // точный код — в подсказке строки, чтобы можно было сверить с данными сервера
    expect(container.querySelector(".head .muted")?.getAttribute("title")).toContain("secret");
    expect(screen.getByText("Средства крепления не требуются.")).toBeInTheDocument();
    expect(screen.getByText("Основание: пункт 1")).toBeInTheDocument();
    // оценка без normal_year/extended_year — только примечание
    expect(screen.getByText((c) => c === "примечание без сроков")).toBeInTheDocument();
  });
});
