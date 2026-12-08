// downloadFile: скачивание PDF/DXF с заголовком X-API-Key (jsdom — нужен DOM для <a>).
/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api, downloadFile } from "../client";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("downloadFile", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("успешное скачивание создаёт ссылку и кликает по ней", async () => {
    const clicks: string[] = [];
    const revokes: string[] = [];
    const createUrl = vi.fn(() => "blob:plan");
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this.href);
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("%PDF-1.4", { status: 200 })),
    );
    vi.stubGlobal("URL", {
      createObjectURL: createUrl,
      revokeObjectURL: (u: string) => revokes.push(u),
    });
    await downloadFile("/v1/plans/p1/pdf", "plan.pdf");
    expect(clicks).toEqual(["blob:plan"]);
    expect(revokes).toEqual(["blob:plan"]);
    expect(createUrl).toHaveBeenCalledOnce();
    clickSpy.mockRestore();
  });

  it("v136: экспорт плана с креплением — PDF начинается с %PDF, DXF с секций (живой контракт)", async () => {
    // живой сервер: GET /v1/plans/{id}/pdf → %PDF-1.3, /dxf → «  0\nSECTION»
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/pdf")) return new Response("%PDF-1.3 fake", { status: 200 });
      if (url.endsWith("/dxf")) return new Response("  0\nSECTION\n", { status: 200 });
      return new Response("{}", { status: 404 });
    }));
    const clicked: string[] = [];
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:fake");
    URL.revokeObjectURL = vi.fn();
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { clicked.push(this.download); };
    await downloadFile(api.planPdfUrl("p1"), "p1.pdf");
    await downloadFile(api.planDxfUrl("p1"), "p1.dxf");
    expect(clicked).toEqual(["p1.pdf", "p1.dxf"]);
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
    HTMLAnchorElement.prototype.click = origClick;
  });

  it("ошибка скачивания → ApiError со статусом и detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(404, { detail: "план не найден" })),
    );
    await expect(downloadFile("/v1/plans/p1/pdf", "plan.pdf")).rejects.toMatchObject({
      status: 404,
      message: "план не найден",
    });
  });

  it("ошибка скачивания без JSON 5xx → причина «сервер недоступен»", async () => {
    // шлюз на обрыв связи отвечает не-JSON: пользователю причина, а не «500»
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("нет", { status: 500 })),
    );
    await expect(downloadFile("/v1/plans/p1/dxf", "plan.dxf")).rejects.toMatchObject({
      status: 0,
      message: "Сервер недоступен — проверьте связь и повторите запрос",
    });
  });

  it("ошибка скачивания без JSON ниже 5xx → статус текстом", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("нет", { status: 404 })),
    );
    await expect(downloadFile("/v1/plans/p1/dxf", "plan.dxf")).rejects.toMatchObject({ status: 404, message: "404" });
  });
});
describe("downloadFile — прочие исключения fetch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("не-TypeError из fetch пробрасывается как есть", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw "строка-исключение";
      }),
    );
    await expect(downloadFile("/v1/plans/p1/dxf", "p1.dxf")).rejects.toBe("строка-исключение");
  });
});

describe("downloadFile — абсолютный URL из api.*Url не удваивает BASE", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it("при заданном VITE_API скачивание идёт по одному адресу, а не BASE+BASE", async () => {
    vi.stubEnv("VITE_API", "https://api.example.com");
    vi.resetModules();
    const fresh = await import("../client");
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        return new Response("%PDF-1.4", { status: 200 });
      }),
    );
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await fresh.downloadFile(fresh.api.planPdfUrl("p1"), "p1.pdf");
    expect(seen).toEqual(["https://api.example.com/v1/plans/p1/pdf"]);
  });
});
