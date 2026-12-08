// v93: query-параметры клиента passport-gaps
import { describe, it, expect, vi, afterEach } from "vitest";
import { api } from "../../api/client";

describe("api.passportGaps: query-параметры (v93)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("собирает query string из field/model, без параметров — без '?'", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ total: 0, by_field: {}, gaps: [] }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    await api.passportGaps("inner", "11-217");
    expect(fetchMock.mock.calls[0][0]).toContain("/v1/catalog/passport-gaps?field=inner&model=11-217");
    await api.passportGaps();
    expect(fetchMock.mock.calls[1][0]).toContain("/v1/catalog/passport-gaps");
    expect(fetchMock.mock.calls[1][0]).not.toContain("?");
  });
});

describe("api.catalogState (v116)", () => {
  it("запрашивает /v1/catalog/state", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ total: 694 }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    await api.catalogState();
    expect(fetchMock.mock.calls[0][0]).toContain("/v1/catalog/state");
    vi.unstubAllGlobals();
  });
});
