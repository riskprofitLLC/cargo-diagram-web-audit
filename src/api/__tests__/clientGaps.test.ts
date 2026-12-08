// Тесты клиента API: ветки и методы, не покрытые базовым набором
// (errorDetail массив/не-JSON, ветка без API-ключа, все эндпоинты каталога и планов).
/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach } from "vitest";
import { api, ApiError, downloadFile, WAGONS } from "../client";
import type { CalcRequest } from "../types";

const REQ: CalcRequest = {
  wagon_id: "11-217",
  goal: "max_fit",
  time_limit_s: 5,
  items: [
    {
      type_id: "b",
      length: 600,
      width: 400,
      height: 400,
      mass: 20,
      quantity: 10,
      stackable: true,
      max_load_on_top: 200,
      kind: "box",
      category: "tarno-shtuchny",
      allowed_orientations: ["xyz"],
    },
  ],
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("errorDetail и req()", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("detail-массив ошибок валидации pydantic → склеенный текст с полями", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(422, {
          detail: [
            { loc: ["body", "items", 0, "length"], msg: "must be >= 1" },
            { loc: ["body", "time_limit_s"], msg: "must be integer" },
            { msg: "без loc" },
          ],
        }),
      ),
    );
    await expect(api.calc(REQ)).rejects.toThrow(
      "must be >= 1 (body.items.0.length); must be integer (body.time_limit_s); без loc",
    );
  });

  it("конверт {error:{message,details}} → причина с полями, а не голый код", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(422, {
          error: {
            code: "VALIDATION",
            message: "некорректный запрос",
            details: [
              { type: "greater_than", loc: ["body", "items", 0, "length"], msg: "Input should be greater than 0" },
            ],
          },
        }),
      ),
    );
    await expect(api.calc(REQ)).rejects.toThrow(
      "некорректный запрос: Input should be greater than 0 (body.items.0.length)",
    );
  });

  it("конверт {error:{message}} без details → сообщение сервера", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(409, { error: { code: "CONFLICT", message: "план уже есть" } })),
    );
    await expect(api.calc(REQ)).rejects.toThrow("план уже есть");
  });

  it("конверт без сообщения и деталей → статус как текст", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(500, { error: { code: "INTERNAL" } })),
    );
    await expect(api.calc(REQ)).rejects.toThrow("500");
  });

  it("не-JSON тело ошибки 5xx → причина «сервер недоступен», а не «Ошибка сервера»", async () => {
    // dev-прокси и nginx на обрыв связи отвечают text/plain и 5xx — панель
    // должна назвать причину обрыва, иначе пользователь винит расчёт
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>500</html>", { status: 503 })),
    );
    const err = await api.calc(REQ).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("Сервер недоступен — проверьте связь и повторите запрос");
    expect(err.status).toBe(0); // ответа API нет — не ошибка самого API
  });

  it("не-JSON тело ошибки ниже 5xx → в сообщении остаётся статус", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>ошибка</html>", { status: 418 })),
    );
    const err = await api.calc(REQ).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("418");
    expect(err.status).toBe(418);
  });

  it("detail не строка и не массив → статус как текст", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(400, { detail: { code: 7 } })),
    );
    await expect(api.calc(REQ)).rejects.toThrow("400");
  });

  it("запрос без доп. заголовков не падает (init без headers)", async () => {
    let seen: RequestInit | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: string, init?: RequestInit) => {
        seen = init;
        return json(200, []);
      }),
    );
    // ключа нет в окружении — ветка «ключа нет» в headers()
    delete import.meta.env.VITE_API_KEY;
    try {
      await api.wagons();
      expect(new Headers(seen?.headers).get("Content-Type")).toBe("application/json");
      expect(new Headers(seen?.headers).get("X-API-Key")).toBeNull();
    } finally {
      import.meta.env.VITE_API_KEY = "devkey";
    }
  });
});

describe("эндпоинты каталога и планов", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  function stubOnce(body: unknown = {}, status = 200) {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(String(url));
        return json(status, body);
      }),
    );
    return calls;
  }

  it("wagons/schemes/catalog/audit/revisions/fastening-schemes/cargo-catalog", async () => {
    const calls = stubOnce([]);
    await api.wagons();
    await api.schemes();
    await api.catalog();
    await api.audit();
    await api.revisions();
    await api.fasteningSchemes();
    await api.cargoCatalog();
    expect(calls).toEqual([
      "/v1/wagons",
      "/v1/schemes",
      "/v1/catalog",
      "/v1/audit/plans",
      "/v1/norms/revisions",
      "/v1/catalog/fastening-schemes",
      "/v1/catalog/cargo",
    ]);
  });

  it("compare без wagon_ids и со списком моделей", async () => {
    const calls = stubOnce({ rows: [], best: null });
    await api.compare(REQ);
    await api.compare(REQ, ["11-217", "13-401"]);
    expect(calls[0]).toBe("/v1/compare");
    expect(calls[1]).toBe("/v1/compare?wagon_ids=11-217%2C13-401");
  });

  it("recommendItem/modelCard/wagonsFor/normsForWagon/recommend — кодирование id", async () => {
    const calls = stubOnce({});
    await api.recommendItem("box a/b", 5);
    await api.modelCard("11-217 x");
    await api.wagonsFor("tarno shtuchny");
    await api.normsForWagon("11-217 x", "covered");
    await api.recommend(REQ);
    expect(calls[0]).toBe("/v1/recommend/item/box%20a%2Fb?quantity=5");
    expect(calls[1]).toBe("/v1/catalog/models/11-217%20x");
    expect(calls[2]).toBe("/v1/catalog/wagons-for?category=tarno%20shtuchny");
    expect(calls[3]).toBe("/v1/catalog/norms-for/11-217%20x?kind=covered");
    expect(calls[4]).toBe("/v1/recommend");
  });

  it("recommendItem с количеством по умолчанию = 1", async () => {
    const calls = stubOnce({});
    await api.recommendItem("box");
    expect(calls[0]).toContain("?quantity=1");
  });

  it("manifest с форматом json/csv и без него; url pdf/dxf/manifest", async () => {
    const calls = stubOnce({ means: [] });
    await api.manifest("p1");
    await api.manifest("p1", "csv");
    expect(calls[0]).toBe("/v1/plans/p1/manifest");
    expect(calls[1]).toBe("/v1/plans/p1/manifest?format=csv");
    expect(api.planPdfUrl("p9")).toContain("/v1/plans/p9/pdf");
    expect(api.planDxfUrl("p9")).toContain("/v1/plans/p9/dxf");
    expect(api.manifestUrl("p9")).toContain("/v1/plans/p9/manifest");
  });

  it("calcMulti/job/planById — пути мультивагона и опроса задания", async () => {
    const calls = stubOnce({ plans: [] });
    await api.calcMulti(REQ);
    await api.job("j7");
    await api.planById("p7");
    expect(calls).toEqual(["/v1/calc/multi", "/v1/calc/j7", "/v1/calc/p7"]);
  });
});

describe("errorDetail — запись без msg", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("элемент detail без msg → JSON записи", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(422, {
          detail: [{ loc: ["body"], code: 42 }],
        }),
      ),
    );
    await expect(api.calc(REQ)).rejects.toThrow('{"loc":["body"],"code":42} (body)');
  });
});

describe("api.wagon — ошибка не 404 пробрасывается", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("500 от /v1/wagons/{id} не подменяется фолбэком", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(500, { detail: "сбой сервера" })),
    );
    await expect(api.wagon("11-217")).rejects.toMatchObject({ status: 500 });
  });

  it("401 от /v1/wagons/{id} тоже пробрасывается", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(401, { detail: "нужен ключ" })),
    );
    await expect(api.wagon("11-217")).rejects.toMatchObject({ status: 401 });
  });
});

describe("api.passportGaps — фильтры остатка (v137)", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it("без фильтров запрос без query-параметров, с фильтрами — ?field=&model=", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ total: 0, by_field: {}, gaps: [] }), { status: 200 });
    }));
    await api.passportGaps();
    expect(calls[0]).toBe("/v1/catalog/passport-gaps");
    await api.passportGaps("inner", "15-1620");
    expect(calls[1]).toBe("/v1/catalog/passport-gaps?field=inner&model=15-1620");
    // только поле, без модели
    await api.passportGaps("inner");
    expect(calls[2]).toBe("/v1/catalog/passport-gaps?field=inner");
    // только модель, без поля (ветка if (model) без field)
    await api.passportGaps(undefined, "11-217");
    expect(calls[3]).toBe("/v1/catalog/passport-gaps?model=11-217");
  });
});

describe("api.wagon — характеристики модели с сервера", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  const MODEL = {
    wagon_id: "11-1709",
    type: "covered",
    inner: { length: 24450, width: 2564, height: 2981 },
    door: { width: 2700, height: 2298, position: "center_side" },
    payload_t: 51,
    tare_t: 43,
  };

  it("модель вне локального справочника берётся с /v1/catalog/models/{id}", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(String(url));
        return json(200, { wagon_id: "11-1709", model: MODEL });
      }),
    );
    const w = await api.wagon("11-1709");
    expect(w.inner.length).toBe(24450);
    expect(calls[0]).toBe("/v1/catalog/models/11-1709");
  });

  it("v135: нормализация живого model — inner вместо inner_mm, wall_height_mm, null-поля", async () => {
    // контракт /v1/catalog/models/{id}: model.inner, door.height может быть null,
    // поля тары/базы могут отсутствовать вовсе
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(200, {
          wagon_id: "11-287",
          model: {
            type: "covered",
            inner: { length: 22940, width: 3000, height: 1820 },
            door: { width: 2400, height: null, position: "center_side" },
            wall_height_mm: null,
            payload_t: 16,
          },
        }),
      ),
    );
    const w = await api.wagon("11-287");
    expect(w.inner).toEqual({ length: 22940, width: 3000, height: 1820 });
    expect(w.door?.height).toBeNull();
    expect(w.payload_t).toBe(16);
    expect(w.tare_t).toBeUndefined();
    expect(w.name).toBe("Вагон модели 11-287");
    // сид-формат (inner_mm) тоже принимается — обратная совместимость фолбэка
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(200, {
          model: { type: "covered", inner_mm: { length: 1, width: 2, height: 3 }, payload_t: 5, name: "Сид-модель" },
        }),
      ),
    );
    const w2 = await api.wagon("11-217");
    expect(w2.inner.length).toBe(1);
    expect(w2.name).toBe("Сид-модель");
    // модель в сиде, но имени нет у сервера — имя из сида; и совсем без inner
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { model: { type: "covered", payload_t: 5 } })),
    );
    const w3 = await api.wagon("11-217");
    expect(w3.name).toBe(WAGONS["11-217"].name);
    expect(w3.inner).toEqual({ length: 0, width: 0 });
    // door отсутствует у открытого ПС — в WagonInfo его нет вовсе
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { model: { type: "open", inner: { length: 1, width: 2 }, payload_t: 5 } })),
    );
    const w4 = await api.wagon("13-401");
    expect(w4.door).toBeUndefined();
    // payload_t отсутствует — ноль, а не undefined в обязательном поле
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { model: { type: "open", inner: { length: 1, width: 2 } } })),
    );
    const w5 = await api.wagon("13-401");
    expect(w5.payload_t).toBe(0);
  });

  it("404 от моделей → локальный справочник (офлайн)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(404, { detail: "нет" })),
    );
    const w = await api.wagon("11-217");
    expect(w.inner.length).toBe(13844);
  });

  it("обрыв связи → офлайн-фолбэк из локального справочника (ADR-021)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const w = await api.wagon("13-401");
    expect(w.type).toBe("open");
    expect(w.board_height_mm).toBe(500);
  });

  it("неизвестная модель и нет сети → понятная ошибка 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network down");
      }),
    );
    await expect(api.wagon("no-such")).rejects.toMatchObject({ status: 404 });
  });
});

describe("недоступная сеть", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("req() отдаёт понятное сообщение вместо «Failed to fetch»", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const err = await api.wagons().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.message).toBe("Сервер недоступен — проверьте связь и повторите запрос");
  });

  it("downloadFile отдаёт понятное сообщение при обрыве связи", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(downloadFile("/v1/plans/p1/pdf", "p1.pdf")).rejects.toMatchObject({
      status: 0,
      message: "Сервер недоступен — проверьте связь и повторите запрос",
    });
  });
});

describe("недоступная сеть — прочие исключения", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("не-TypeError из fetch пробрасывается как есть", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw "строка-исключение";
      }),
    );
    await expect(api.wagons()).rejects.toBe("строка-исключение");
  });
});
