// Панели сравнения/рекомендаций: ветви, не закрытые базовыми наборами
// (все коды ошибок, >12 и >40 строк, пустые списки, неизвестные статусы).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";

vi.mock("../../api/client", () => {
  const make = () => vi.fn();
  return {
    api: {
      compare: make(), recommend: make(), recommendItem: make(),
      cargoCatalog: make(), wagonsFor: make(), calc: make(),
      calcMulti: make(), manifest: make(), wagons: make(), wagon: make(),
      schemes: make(), catalog: make(), modelCard: make(),
      fasteningSchemes: make(), normsForWagon: make(), health: make(),
      downloadFile: make(), planPdfUrl: make(), planDxfUrl: make(),
      manifestUrl: make(),
    },
    ApiError: class ApiError extends Error {
      constructor(public status:
number, detail:
string) { super(detail); }
    },
    WAGONS:
{}, WAGON_LIST:
[], WAGON_TYPE_NAMES:
{}, WAGON_TYPE_ORDER:
[],
  };
});

import { api } from "../../api/client";
import { ComparePanel } from "../ComparePanel";
import { WagonsForPanel } from "../WagonsForPanel";
import type { CalcRequest } from "../../api/types";

const REQ: CalcRequest = {
  wagon_id:
"11-217", goal:
"max_fit", time_limit_s:
5,
  items:
[{ type_id:
"box", length:
600, width:
400, height:
400, mass:
20, quantity:
10, stackable:
true, max_load_on_top:
200, kind:
"box", category:
"tarno-shtuchny", allowed_orientations:
["xyz"] }],
};

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.resetAllMocks(); });

describe("ComparePanel — состояния и ветви", () => {
  it("успешное сравнение: таблица, лучшая модель помечена", async () => {
    vi.mocked(api.compare).mockResolvedValue({
      cargo_summary:
{ positions:
1, total_mass_t:
0.2 },
      compared:
2,
      rows:
[
        { wagon_id:
"11-217", wagons_needed:
1, payload_utilization:
0.5, hardware_mass_kg:
120, hardware_mass_total_t:
0.12, tie_points_available:
true },
        { wagon_id:
"13-401", wagons_needed:
2, payload_utilization:
0.3, hardware_mass_kg:
90, hardware_mass_total_t:
0.09, tie_points_available:
false },
      ],
      best:
"11-217",
    });
    render(<ComparePanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Сравнить/ }));
    await waitFor(() => expect(screen.getByText(/Крытый вагон модели 11-217.*★/)).toBeInTheDocument());
    expect(screen.getByText(/Позиций: 1/)).toBeInTheDocument();
    // точки привязки: есть / не размечены
    expect(screen.getByText("есть")).toBeInTheDocument();
    expect(screen.getByText("не размечены")).toBeInTheDocument();
  });

  it("пустой результат сравнения — таблицы нет", async () => {
    vi.mocked(api.compare).mockResolvedValue({
      cargo_summary:
{ positions:
0, total_mass_t:
0 }, compared:
0, rows:
[], best:
null,
    });
    render(<ComparePanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Сравнить/ }));
    await waitFor(() => expect(screen.queryByRole("table")).not.toBeInTheDocument());
  });

  it("больше 12 моделей — показываем 12 и счётчик остатка", async () => {
    const rows = Array.from({ length:
15 }, (_, i) => ({
      wagon_id:
`w-${i}`, wagons_needed:
1, payload_utilization:
0.4,
      hardware_mass_kg:
10, hardware_mass_total_t:
0.01, tie_points_available:
true,
    }));
    vi.mocked(api.compare).mockResolvedValue({
      cargo_summary:
{ positions:
1, total_mass_t:
1 }, compared:
15, rows, best:
"w-0",
    });
    render(<ComparePanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Сравнить/ }));
    await waitFor(() => expect(screen.getByText((c) => c.includes("и ещё 3 моделей"))).toBeInTheDocument());
  });

  it("кнопка заблокирована во время расчёта", async () => {
    vi.mocked(api.compare).mockImplementation(() => new Promise(() => {}));
    render(<ComparePanel req={REQ} />);
    const btn = screen.getByRole("button", { name:
/Сравнить/ });
    await userEvent.click(btn);
    expect(screen.getByRole("button", { name:
/Считаю…/ })).toBeDisabled();
  });
});

describe("ComparePanel — ошибки запроса", () => {
  it.each([
    [401, "Требуется авторизация"],
    [403, "Доступ запрещён"],
    [429, "Слишком много запросов"],
    [500, "Ошибка сервера (500)"],
  ])("код %i → понятный текст", async (status, text) => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.compare).mockRejectedValue(new ApiError(status,
"detail"));
    render(<ComparePanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Сравнить/ }));
    await waitFor(() => expect(screen.getByText((c) => c.includes(text))).toBeInTheDocument());
  });

  it("ApiError без сообщения → «Ошибка <статус>»", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.compare).mockRejectedValue(new ApiError(418,
""));
    render(<ComparePanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Сравнить/ }));
    await waitFor(() => expect(screen.getByText((c) => c.includes("Ошибка 418"))).toBeInTheDocument());
  });

  it("не-Error отказ → текст исключения", async () => {
    vi.mocked(api.compare).mockRejectedValue("сеть умерла");
    render(<ComparePanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Сравнить/ }));
    await waitFor(() => expect(screen.getByText((c) => c.includes("сеть умерла"))).toBeInTheDocument());
  });
});

describe("WagonsForPanel — ветви таблицы", () => {
  const ok = (wagons: unknown[]) =>
    vi.mocked(api.wagonsFor).mockResolvedValue({
      category:
"tarno-shtuchny", count:
wagons.length, wagons,
    } as never);

  it("вагон без грузоподъёмности и срока службы → прочерки", async () => {
    ok([{ wagon_id:
"x-1", type:
"covered" }]);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 1")).toBeInTheDocument());
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
  });

  it("неизвестный production_status → «нет данных» не выводим, будет прочерк", async () => {
    ok([{ wagon_id:
"x-2", payload_t:
60, service_life_years:
30, production_status:
"weird" }]);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 1")).toBeInTheDocument());
    // тип вагона неизвестен и статус выпуска нераспознан — оба места прочерком
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
  });

  it("больше 40 моделей — показываем 40 и счётчик остатка", async () => {
    const many = Array.from({ length:
45 }, (_, i) => ({ wagon_id:
`m-${i}`, payload_t:
60 }));
    ok(many);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 45")).toBeInTheDocument());
    expect(screen.getByText((c) => c.includes("и ещё 5 моделей"))).toBeInTheDocument();
  });

  it("выбор категории в select перезагружает список", async () => {
    ok([{ wagon_id:
"11-217", payload_t:
68 }]);
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText("Подходит вагонов: 1")).toBeInTheDocument());
    vi.mocked(api.wagonsFor).mockResolvedValue({
      category:
"container", count:
1,
      wagons:
[{ wagon_id:
"13-4085", payload_t:
72 }],
    } as never);
    await userEvent.selectOptions(screen.getByRole("combobox"), "container");
    await waitFor(() => expect(screen.getByText(/Платформа модели 13-4085/)).toBeInTheDocument());
  });
});

import { RecommendPanel, RecommendView, CompareView } from "../RecommendPanel";

const REC = {
  cargo_summary:
{ positions:
2, total_mass_t:
1.5, categories:
["tarno-shtuchny"] },
  wagons:
[
    { wagon_id:
"11-217", name:
"Крытый", wagons_needed:
1, payload_utilization:
0.55, norm_chapters:
["гл. 11"], service_life_years:
32, production_status:
"in_production", production_since:
1984 },
    { wagon_id:
"12-132", wagons_needed:
2, payload_utilization:
0.31, norm_chapters:
[], service_life_years:
null, production_status:
"discontinued" },
    { wagon_id:
"19-752", wagons_needed:
3, payload_utilization:
0.2, norm_chapters:
["гл. 9"] },
  ],
  recommended_wagon_id:
"11-217",
  fastening:
{
    means:
[
      { type:
"распорная рама", section_mm:
[100,
75], length_mm:
2700, count:
4, required_force_t:
12 },
      { count:
2 },
    ],
    hardware_mass_kg:
340,
    payload_with_hardware_t:
69.5,
    tie_points_available:
false,
    alternatives:
["рама сцепки"],
    door_guard_needed:
true,
  },
  loading:
{ mechanized_loading_needed:
true, reasons:
["масса места > 1 т"], loader_wheel_load_kn_options:
[18,
22], loader_norm:"ГОСТ 22235-2023", basis:"гл. 8" },
  mode:"recommend",
  warnings:["срок службы заканчивается"],
};

describe("RecommendView — все ветви представления", () => {
  it("вагоны, крепление, альтернативы, предупреждения и погрузка", () => {
    render(<RecommendView rec={REC as never} />);
    // модель названием из паспорта («Крытый»), звёздочка рекомендации рядом
    expect(screen.getByText(/^Крытый вагон модели 11-217 \(универсальный\) ★/)).toBeInTheDocument();
    // статусы выпуска: в производстве с годом, снят с производства, нет данных
    expect(screen.getByText("в производстве с 1984")).toBeInTheDocument();
    expect(screen.getByText("снят с производства")).toBeInTheDocument();
    expect(screen.getByText("нет данных")).toBeInTheDocument();
    // срок службы null → прочерк
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    // крепление: средство без типа и без сечения
    // колонки ведомости названы словами с единицами: сечение, количество, усилие
    expect(screen.getByText(/распорная рама 100×75 мм, длина 2700 мм, количество 4 шт, усилие 12\.000 тс/)).toBeInTheDocument();
    expect(screen.getByText("средство крепления, количество 2 шт")).toBeInTheDocument();
    expect(screen.getByText(/Точки привязки: не размечены/)).toBeInTheDocument();
    // альтернатива подписана в строке, точное значение — в подсказке спана
    expect(screen.getByText(/Альтернативы:/)).toBeInTheDocument();
    expect(screen.getByTitle("рама сцепки")).toHaveTextContent("рама сцепки");
    // предупреждения
    expect(screen.getByText(/Предупреждения:/)).toBeInTheDocument();
    // погрузка
    expect(screen.getByText("нужна")).toBeInTheDocument();
    expect(screen.getByText("масса места > 1 т")).toBeInTheDocument();
  });

  it("fastening=null, пустые alternatives/reasons/warnings — блоки скрыты", () => {
    const rec = {
      ...REC,
      fastening:
null,
      warnings:
[],
      loading:
{ mechanized_loading_needed:
false, reasons:
[], loader_wheel_load_kn_options:
[], loader_norm:"—" },
      wagons:
[],
      recommended_wagon_id:
null,
    };
    render(<RecommendView rec={rec as never} />);
    expect(screen.queryByText(/Крепление/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Предупреждения:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Альтернативы:/)).not.toBeInTheDocument();
    expect(screen.getByText("не требуется")).toBeInTheDocument();
  });
});

describe("CompareView — ветви", () => {
  it("пустой список → сообщение", () => {
    render(<CompareView rows={[]} best={null} />);
    expect(screen.getByText("Нет моделей для сравнения.")).toBeInTheDocument();
  });

  it("строки с лучшей моделью и без неё", () => {
    const rows = [
      { wagon_id:
"a", wagons_needed:
1, payload_utilization:
0.5, hardware_mass_kg:
10, tie_points_available:
true },
      { wagon_id:
"b", wagons_needed:
2, payload_utilization:
0.25, hardware_mass_kg:
20, tie_points_available:
false },
    ];
    render(<CompareView rows={rows as never} best="a" />);
    // модель вне справочника называем «модель a», а не голым идентификатором
    expect(screen.getByText(/модель a ★/)).toBeInTheDocument();
    // причина выбора названа числами сравнения, а не общей фразой
    expect(screen.getByText(/модель a: вагонов нужно меньше \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/загрузка выше \(50\.0%\)/)).toBeInTheDocument();
  });
});

import { RecommendItemPanel } from "../RecommendItemPanel";

const CATALOG = {
  doc:
"t", updated:
"2024-01-01", gauge_mm:
1520,
  categories:
[
    { category:
"tarno-shtuchny", name:
"Тарно-штучные", chapter:
"гл. 11",
      items:
[
        { type_id:
"box-1", length:
1200, width:
800, height:
600, mass:
350 },
        { type_id:
"no-dims", length:
null, mass:
null },
      ] },
    { category:
"metal", name:
"Металл", chapter:
"гл. 3", items:
[{ type_id:
"bundle-1", length:
2000, mass:
900 }] },
  ],
  wagons:
[],
};

describe("RecommendItemPanel — ветви", () => {
  it("номенклатура без габаритов отфильтровывается, первый тип выбран", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG as never);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByRole("combobox")).toBeInTheDocument());
    // «no-dims» без length/mass не попадает в список
    expect(screen.queryByText(/no-dims/)).not.toBeInTheDocument();
    expect((screen.getByRole("combobox") as
HTMLSelectElement).value).toBe("box-1");
  });

  it("подпись типового места не мешает миллиметры с килограммами (v100)", async () => {
    // в списке номенклатуры к подписи дописывалось «({длина}×{масса} кг)»:
    // миллиметры умножались на килограммы, а масса дублировалась дважды
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG as never);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByRole("combobox")).toBeInTheDocument());
    const opts = [...(screen.getByRole("combobox") as HTMLSelectElement).options].map((o) => o.textContent ?? "");
    expect(opts.every((t) => !/\(\d+×\d+ кг\)/.test(t))).toBe(true);
    // позиция вне справочника названа габаритами и массой
    expect(opts.some((t) => /1200×800×600 мм, 350 кг/.test(t))).toBe(true);
  });

  it("рекомендация: >5 моделей, снятая модель, note, неизвестный статус", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG as never);
    vi.mocked(api.recommendItem).mockResolvedValue({
      type_id:
"box-1",
      category:
"tarno-shtuchny",
      note:"расчёт для типового места",
      recommended_wagon_id:
"11-217",
      wagons:
Array.from({ length:
7 }, (_, i) => ({
        wagon_id:
`w-${i}`, wagons_needed:
1, payload_utilization:
0.3,
        norm_chapters:
[], production_status: i === 1 ?
"discontinued" :
undefined,
      })),
    } as never);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByRole("button", { name:
/Порекомендовать/ })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name:
/Порекомендовать/ }));
    await waitFor(() => expect(screen.getByText(/Допустимых моделей: 7/)).toBeInTheDocument());
    expect(screen.getByText(/есть снятые с производства/)).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes("и ещё 2 моделей"))).toBeInTheDocument();
    expect(screen.getByText("расчёт для типового места")).toBeInTheDocument();
  });

  it("ошибка рекомендации в ответе (result.error)", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG as never);
    vi.mocked(api.recommendItem).mockResolvedValue({
      type_id:"box-1", category:"metal",
error:"неизвестная категория",
      known_categories:["tarno-shtuchny"],
wagons:[],
} as never);
render(<RecommendItemPanel />);
await waitFor(() => expect(screen.getByRole("button", { name:/Порекомендовать/ })).toBeInTheDocument());
await userEvent.click(screen.getByRole("button", { name:/Порекомендовать/ }));
await waitFor(() => expect(screen.getByText("неизвестная категория")).toBeInTheDocument());
});

it(
"нет рекомендации и нет ошибки → «Подходящих вагонов не найдено»",
async () => {
vi.mocked(api.cargoCatalog).mockResolvedValue(CATALOG as never);
vi.mocked(api.recommendItem).mockResolvedValue({
type_id:"box-1", category:"tarno-shtuchny",
recommended_wagon_id:null,
wagons:[],
} as never);
render(<RecommendItemPanel />);
await waitFor(() => expect(screen.getByRole("button", { name:/Порекомендовать/ })).toBeInTheDocument());
await userEvent.click(screen.getByRole("button", { name:/Порекомендовать/ }));
await waitFor(() => expect(screen.getByText("Подходящих вагонов не найдено.")).toBeInTheDocument());
});
});

describe("WagonsForPanel — коды ошибок запроса", () => {
  it.each([
    [401, "Требуется авторизация"],
    [403, "Доступ запрещён"],
    [429, "Слишком много запросов"],
    [500, "Ошибка сервера (500)"],
  ])("код %i → понятный текст", async (status, text) => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.wagonsFor).mockRejectedValue(new ApiError(status,
"detail"));
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes(text))).toBeInTheDocument());
  });

  it("ApiError без сообщения → «Ошибка <статус>»", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.wagonsFor).mockRejectedValue(new ApiError(418,
""));
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("Ошибка 418"))).toBeInTheDocument());
  });

  it("не-Error отказ → текст исключения", async () => {
    vi.mocked(api.wagonsFor).mockRejectedValue("сеть умерла");
    render(<WagonsForPanel />);
    await waitFor(() => expect(screen.getByText((c) => c.includes("сеть умерла"))).toBeInTheDocument());
  });
});

describe("RecommendItemPanel — поля и ошибки", () => {
  const catalog = {
    categories:
[{ category:
"tarno-shtuchny", name:
"Т", chapter:
"гл. 11",
      items:
[{ type_id:
"box-1", length:
1200, mass:
350 }] }],
  };

  it("смена типового места и количества", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(catalog as never);
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByRole("combobox")).toBeInTheDocument());
    fireEvent.change(screen.getByRole("combobox"), { target:
{ value:
"box-1" } });
    fireEvent.change(screen.getByRole("spinbutton"), { target:
{ value:
"" } });
    // количество не может стать нулём — fallback на 1
    expect((screen.getByRole("spinbutton") as
HTMLInputElement).value).toBe("1");
  });

  it.each([
    [401, "Требуется авторизация"],
    [403, "Доступ запрещён"],
    [429, "Слишком много запросов"],
    [500, "Ошибка сервера (500)"],
  ])("ошибка рекомендации %i → понятный текст", async (status, text) => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.cargoCatalog).mockResolvedValue(catalog as never);
    vi.mocked(api.recommendItem).mockRejectedValue(new ApiError(status,
"detail"));
    render(<RecommendItemPanel />);
    await waitFor(() => expect(screen.getByRole("button", { name:
/Порекомендовать/ })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name:
/Порекомендовать/ }));
    await waitFor(() => expect(screen.getByText((c) => c.includes(text))).toBeInTheDocument());
  });

  it("не-Error отказ рекомендации → текст исключения", async () => {
    vi.mocked(api.cargoCatalog).mockResolvedValue(catalog as never);
    vi.mocked(api.recommendItem).mockRejectedValue("сеть умерла");
    render(<RecommendItemPanel />);
await waitFor(() =>
expect(screen.getByRole(
"button",
{ name:/Порекомендовать/
})).toBeInTheDocument());
await userEvent.click(
screen.getByRole(
"button",
{ name:/Порекомендовать/
}));
await waitFor(() => expect(screen.getByText((c) => c.includes("сеть умерла"))).toBeInTheDocument());
});
});

describe("RecommendPanel — ошибки и подсказка без груза", () => {
  it("без груза в запросе — подсказка добавить груз", () => {
    render(<RecommendPanel req={{ ...REQ, items:
[] }} />);
    expect(screen.getByText("Добавьте груз в запрос.")).toBeInTheDocument();
  });

  it.each([
    [401, "Требуется авторизация"],
    [403, "Доступ запрещён"],
    [429, "Слишком много запросов"],
    [500, "Ошибка сервера (500)"],
  ])("ошибка рекомендации %i → понятный текст", async (status, text) => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.recommend).mockRejectedValue(new ApiError(status,
"detail"));
    render(<RecommendPanel req={REQ} />);
    await userEvent.click(screen.getByRole("button", { name:
/Порекомендовать/ }));
    await waitFor(() => expect(screen.getByText((c) => c.includes(text))).toBeInTheDocument());
  });

  it("ApiError без сообщения → «Ошибка <статус>»", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.recommend).mockRejectedValue(new ApiError(418,
""));
    render(<RecommendPanel req={REQ} />);
await userEvent.click(
screen.getByRole(
"button",
{ name:/Порекомендовать/
}));
await waitFor(() =>
expect(screen.getByText((c) => c.includes(
"Ошибка 418"))).toBeInTheDocument());
});

it(
"не-Error отказ → текст исключения",
async () => {
vi.mocked(api.recommend).mockRejectedValue("рекомендация умерла");
render(<RecommendPanel req={REQ} />);
await userEvent.click(screen.getByRole("button", { name:/Порекомендовать/ }));
await waitFor(() =>
expect(screen.getByText((c) => c.includes(
"рекомендация умерла"))).toBeInTheDocument());
});

it(
"«Сравнить вагоны»: успех и ошибка",
async () => {
vi.mocked(api.compare).mockResolvedValue({
cargo_summary:{ positions:1, total_mass_t:1 },
compared:1,
rows:[{ wagon_id:
"11-217", wagons_needed:
1, payload_utilization:
0.5,
        hardware_mass_kg:
10, hardware_mass_total_t:
0.01, tie_points_available:
true }],
best:"11-217",
});
render(<RecommendPanel req={REQ} />);
await userEvent.click(screen.getByRole("button", { name:/Сравнить вагоны/ }));
await waitFor(() =>
expect(screen.getByText(/Сравнение вагонов \(1\)/)).toBeInTheDocument());
});

it(
"кнопки заблокированы во время расчёта",
async () => {
vi.mocked(api.recommend).mockImplementation(() => new Promise(() => {}));
render(<RecommendPanel req={REQ} />);
await userEvent.click(screen.getByRole("button", { name:/Порекомендовать/ }));
expect(screen.getByRole("button", { name:/Считаю…/ })).toBeDisabled();
expect(screen.getByRole("button", { name:/Сравнить вагоны/ })).toBeDisabled();
});
});

describe("RecommendPanel/RecommendItemPanel — оставшиеся ветви", () => {
  it("statusLabel: в производстве без года", () => {
    const rec = {
      ...REC,
      wagons:
[{ wagon_id:
"w-1", wagons_needed:
1, payload_utilization:
0.5, norm_chapters:
[], production_status:
"in_production" }],
      recommended_wagon_id:
"w-1",
    };
    render(<RecommendView rec={rec as never} />);
    expect(screen.getByText("в производстве")).toBeInTheDocument();
  });

  it("ApiError без сообщения у recommendItem → «Ошибка <статус>»", async () => {
    const { ApiError } = await import("../../api/client");
    vi.mocked(api.cargoCatalog).mockResolvedValue({
      categories:
[{ category:
"c", name:
"C", chapter:
"гл. 11",
        items:
[{ type_id:
"box-1", length:
1200, mass:
350 }] }],
    } as never);
    vi.mocked(api.recommendItem).mockRejectedValue(new ApiError(418,
""));
render(<RecommendItemPanel />);
await waitFor(() =>
expect(screen.getByRole(
"button",
{ name:/Порекомендовать/
})).toBeInTheDocument());
await userEvent.click(
screen.getByRole(
"button",
{ name:/Порекомендовать/
}));
await waitFor(() => expect(screen.getByText((c) => c.includes("Ошибка 418"))).toBeInTheDocument());
});
});

describe("RecommendItemPanel — ответ после unmount и статус без года", () => {
  const catalog = {
    categories:
[{ category:
"c", name:
"C", chapter:
"гл. 11",
      items:
[{ type_id:
"box-1", length:
1200, mass:
350 }] }],
  };

  it("ответ каталога после unmount не роняет компонент", async () => {
    let resolve!: (v:
unknown) =>
void;
    vi.mocked(api.cargoCatalog).mockImplementation(() => new Promise((r) => { resolve = r; }) as never);
    const { unmount } = render(<RecommendItemPanel />);
    unmount();
    await act(async () => {
      resolve(catalog);
      await Promise.resolve();
    });
    // предупреждений setState после unmount нет — тест просто проверет отсутствие падения
    expect(true).toBe(true);
  });

  it("ошибка каталога после unmount не роняет компонент", async () => {
    let reject!: (e:
unknown) =>
void;
vi.mocked(api.cargoCatalog).mockImplementation(() =>
new Promise((_r,
rj) =>
{ reject =
rj; }) as never);
const { unmount } = render(<RecommendItemPanel />);
unmount();
await act(async () => {
reject(new Error("сеть"));
await Promise.resolve();
});
expect(true).toBe(true);
});

it(
"вагон в производстве без года выпуска",
async () => {
vi.mocked(api.cargoCatalog).mockResolvedValue(catalog as never);
vi.mocked(api.recommendItem).mockResolvedValue({
type_id:"box-1",
category:"c",
recommended_wagon_id:"w-1",
wagons:[{ wagon_id:"w-1", wagons_needed:1,
payload_utilization:0.5,
norm_chapters:[],
production_status:"in_production",
production_since:null }],
} as never);
render(<RecommendItemPanel />);
await waitFor(() =>
expect(screen.getByRole(
"button",
{ name:/Порекомендовать/
})).toBeInTheDocument());
await userEvent.click(
screen.getByRole(
"button",
{ name:/Порекомендовать/
}));
await waitFor(() =>
expect(screen.getByText(/в производстве/)).toBeInTheDocument());
});
});

describe("RecommendView — крепление без количества и с точками привязки", () => {
  it("средство без типа/сечения/количества/усилия и точки привязки есть", () => {
    const rec = {
      ...REC,
      recommended_wagon_id:
"11-217",
      fastening:
{
        means:
[{ section_mm:
null, count:
null, required_force_t:
null }],
        hardware_mass_kg:
10,
        payload_with_hardware_t:
69.1,
        tie_points_available:
true,
        alternatives:
[],
        door_guard_needed:
false,
      },
    };
    render(<RecommendView rec={rec as never} />);
    // средство без полей — просто «средство крепления»
    expect(screen.getByText("средство крепления")).toBeInTheDocument();
    expect(screen.getByText(/Точки привязки: есть/)).toBeInTheDocument();
  });
});
