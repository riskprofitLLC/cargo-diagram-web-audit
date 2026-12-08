// Панель каталога: сводка «какие грузы принимает тип вагона», загрузка, ошибка и повтор.
// Сводка идёт по типам вагона, но паспортные значения группы — на экране: срок
// службы, состав выпуска и объём (котёл цистерны либо бункеры кузова). Модель,
// габариты, грузоподъёмность, тара и база тележек показывает таблица моделей
// экрана «Каталог» — построчный список всех моделей дважды не дублируем.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { CatalogPanel, CatalogView } from "../CatalogPanel";
import type { Catalog } from "../../api/types";

vi.mock("../../api/client", () => ({
  api: {
    catalog: vi.fn(),
  },
}));

import { api } from "../../api/client";

const CATALOG: Catalog = {
  doc: "каталог",
  updated: "2026-11-08",
  gauge_mm: 1520,
  wagons: [
    {
      wagon_id: "11-217",
      type: "covered",
      payload_t: 68,
      inner_mm: { length: 13844, width: 2764, height: 2737 },
      service_life_years: 32,
      production_status: "in_production",
      cargo_categories: [{ category: "tarno-shtuchny", name: "Тарно-штучные", chapter: "гл. 11", items: 6 }],
    },
    {
      wagon_id: "12-132",
      type: "open",
      open_kind: "gondola",
      payload_t: 69,
      inner_mm: { length: 12750, width: 2911, height: 2365 },
      service_life_years: 22,
      cargo_categories: [{ category: "timber", name: "Лес", chapter: "гл. 2", items: 5 }],
    },
    {
      wagon_id: "19-752",
      type: "hopper",
      hopper: true,
      payload_t: 70,
      inner_mm: { length: 10700, width: 3240 },
      hopper_volume_m3: 94,
      service_life_years: 30,
      cargo_categories: [{ category: "bulk", name: "Насыпные", chapter: "хопперы", items: 6 }],
    },
  ],
};

const EDGE_CATALOG: Catalog = {
  doc: "крайние случаи",
  updated: "2026-11-08",
  gauge_mm: 1520,
  wagons: [
    {
      wagon_id: "platform-edge",
      type: "open",
      open_kind: "platform",
      inner_mm: { length: 13300, width: 2770 },
      production_status: "discontinued",
      cargo_categories: [],
    },
    {
      wagon_id: "open-edge",
      type: "open",
      inner_mm: { length: 12000, width: 2800, height: 2000 },
      cargo_categories: [{ category: "other", name: "Прочее", chapter: "гл. 1", items: 1 }],
    },
    {
      // думпкар — своя группа, а не «Открытый ПС»
      wagon_id: "dumpcar-edge",
      type: "open",
      open_kind: "dumpcar",
      inner_mm: { length: 12000, width: 3200 },
      hopper_volume_m3: 45,
      cargo_categories: [],
    },
    {
      // цистерна объём принадлежит котлу а не кузову
      wagon_id: "tank-edge",
      type: "tank",
      tank: true,
      inner_mm: { length: 10774, width: 3000, height: 3000 },
      tank_volume_m3: 78,
      cargo_categories: [{ category: "liquid", name: "Наливные", chapter: "цистерны", items: 9 }],
    },
    {
      wagon_id: "unknown-edge",
      cargo_categories: [],
    },
  ],
};

beforeEach(() => {
vi.mocked(api.catalog).mockReset();
});

describe("CatalogView", () => {
  it("группирует вагоны по типам и показывает номенклатуру", () => {
    const html = renderToStaticMarkup(<CatalogView catalog={CATALOG} />);
    expect(html).toContain("Крытые вагоны");
    expect(html).toContain("Полувагоны");
    expect(html).toContain("Вагоны-хопперы");
    expect(html).toContain("Тарно-штучные");
    expect(html).toContain("Насыпные");
  });

  it("паспортные колонки группы названы, а построчный список моделей не дублирует таблицу моделей", () => {
    const html = renderToStaticMarkup(<CatalogView catalog={CATALOG} />);
    // сводка по типам: габариты и грузоподъёмность модели остались в таблице
    // моделей экрана «Каталог» — здесь их нет
    expect(html).not.toContain("13844×2764×2737");
    expect(html).not.toContain("Грузоподъёмность");
    // зато паспортные значения группы показаны: срок службы и состав выпуска
    expect(html).toContain("Срок службы");
    expect(html).toContain("в производстве");
  });

  it("объём котла цистерны назван в каталоге, а не молчащая пустая ячейка", () => {
    // у цистерны кузова нет: объём принадлежит котлу — тем же словом, что в
    // карточке модели и таблице моделей экрана «Каталог»
    const html = renderToStaticMarkup(<CatalogView catalog={EDGE_CATALOG} />);
    expect(html).toContain("котёл 78 м³");
  });

  it("объём бункеров хоппера назван своим словом", () => {
    const html = renderToStaticMarkup(<CatalogView catalog={CATALOG} />);
    expect(html).toContain("бункеры 94 м³");
  });

  it("срок службы группы диапазоном, состав выпуска — с числом моделей", () => {
    const html = renderToStaticMarkup(<CatalogView catalog={CATALOG} />);
    // крытые: единственная модель со сроком 32 года
    expect(html).toContain("32");
    // состав выпуска назван словами словаря с числом моделей группы
    expect(html).toContain("в производстве: 1");
  });

  it("срок службы без опубликованного значения назван причиной, а не прочерком", () => {
    // платформа EDGE_CATALOG: срока службы в каталоге нет — «не опубликовано»
    const html = renderToStaticMarkup(<CatalogView catalog={EDGE_CATALOG} />);
    expect(html).toContain("не опубликовано");
  });

  it("показывает понятные названия групп и запасные значения", () => {
    const html = renderToStaticMarkup(<CatalogView catalog={EDGE_CATALOG} />);
    expect(html).toContain("Платформы");
    expect(html).toContain("Открытые вагоны");
    expect(html).toContain("Прочие");
    // думпкар назван по виду ПС, а не общей группой открытых вагонов
    expect(html).toContain("Думпкары");
    // группа без опубликованных родов груза — прочерк, а не пустое место
    expect(html).toContain("—");
  });

  it("неизвестный тип ПС не показывается голым кодом сервера", () => {
    const exotic: Catalog = {
      doc: "крайние случаи",
      updated: "2026-11-08",
      gauge_mm: 1520,
      wagons: [{ wagon_id: "xx-1", type: "refrigerated", cargo_categories: [] }],
    };
    const html = renderToStaticMarkup(<CatalogView catalog={exotic} />);
    expect(html).toContain("Прочие вагоны");
    expect(html).not.toContain("refrigerated");
  });

  it("номенклатура показана названиями категорий, а не внутренними кодами", () => {
    const html = renderToStaticMarkup(<CatalogView catalog={CATALOG} />);
    expect(html).toContain("Тарно-штучные");
    expect(html).not.toContain("tarno-shtuchny");
  });

  it("категория без названия в каталоге — подпись из словаря панели", () => {
    const noNames: Catalog = {
      doc: "крайние случаи",
      updated: "2026-11-08",
      gauge_mm: 1520,
      wagons: [{
        wagon_id: "nn-1",
        type: "covered",
        payload_t: 60,
        inner_mm: { length: 10000, width: 3000 },
        cargo_categories: [{ category: "tarno-shtuchny", name: "", chapter: "гл. 11", items: 1 }],
      }],
    };
    const html = renderToStaticMarkup(<CatalogView catalog={noNames} />);
    // род груза берём из общего словаря панели, а не печатаем код сервера
    expect(html).toContain("Тарно-штучные грузы");
    expect(html).not.toContain("tarno-shtuchny");
  });
});

describe("CatalogPanel", () => {
  it("показывает состояние загрузки", () => {
    vi.mocked(api.catalog).mockImplementation(() => new Promise(() => {}));
    render(<CatalogPanel />);

    expect(screen.getByText("Загружаем каталог вагонов…")).toBeInTheDocument();
  });

  it("загружает каталог и показывает сводку по типам", async () => {
    vi.mocked(api.catalog).mockResolvedValue(CATALOG);
    render(<CatalogPanel />);

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name:"Тип вагона" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Какие грузы принимает" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").every((h) => h.getAttribute("scope") === "col")).toBe(true);
    // число моделей группы — в своей колонке
    const counts = screen.getAllByRole("cell").map((c) => c.textContent).filter((t) => t === "1");
    expect(counts.length).toBeGreaterThan(0);
});

  it("показывает ошибку и повторяет запрос после нажатия «Повторить»", async () => {
    const user = userEvent.setup();
    vi.mocked(api.catalog).mockRejectedValueOnce(new Error("сеть недоступна")).mockResolvedValueOnce(CATALOG);
    render(<CatalogPanel />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Не удалось загрузить каталог вагонов: сеть недоступна");

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
    expect(api.catalog).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Не удалось загрузить каталог/)).not.toBeInTheDocument();
  });

  it("код 429 при загрузке → понятная причина, а не сырой ответ сервера", async () => {
    // мок клиента не отдаёт ApiError — строим ошибку того же вида (статус у Error)
    vi.mocked(api.catalog).mockRejectedValue(
      Object.assign(new Error("превышен лимит запросов: 60/мин"), { status: 429 }),
    );
    render(<CatalogPanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Слишком много запросов");
    expect(screen.queryByText(/превышен лимит/)).not.toBeInTheDocument();
  });

  it("показывает строковую ошибку загрузки", async () => {
    vi.mocked(api.catalog).mockRejectedValue("строка ошибки");
    render(<CatalogPanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось загрузить каталог вагонов: строка ошибки");
  });

  it("пустой ответ сервера — причина и действие, а не молчащий пустой блок", async () => {
    const user = userEvent.setup();
    vi.mocked(api.catalog)
      .mockResolvedValueOnce({ ...CATALOG, wagons: [] })
      .mockResolvedValueOnce(CATALOG);
    render(<CatalogPanel />);

    // не ошибка запроса: алерта нет, но и таблицы тоже — вместо неё объяснение
    expect(await screen.findByText("В каталоге пока нет моделей вагонов")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText(/Каталог собирается из данных сервера/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
    expect(api.catalog).toHaveBeenCalledTimes(2);
  });
});
