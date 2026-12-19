import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  downloadStudy,
  extractFilename,
  notifyServerLogout,
  request,
  readSession,
  storeSession,
  UNAUTHORIZED_EVENT,
} from "./api";

const session = {
  token: "test-token",
  user: {
    id: 1,
    nome: "Ana",
    email: "ana@example.com",
    ra: "123456",
    isAdmin: true,
    canCreateStudy: false,
  },
};

afterEach(() => vi.unstubAllGlobals());

describe("cliente HTTP", () => {
  it("inclui Bearer e desembrulha data", async () => {
    storeSession(session);
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: [1] })),
      );
    vi.stubGlobal("fetch", fetch);
    expect(await request("/estudos")).toEqual([1]);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer test-token",
    );
  });

  it("preserva canCreateStudy em readSession com fallback false para sessões antigas", () => {
    sessionStorage.setItem(
      "rehabdata.session",
      JSON.stringify({
        token: "legacy",
        user: {
          id: 2,
          nome: "Legado",
          email: "l@example.com",
          ra: "654321",
          isAdmin: false,
        },
      }),
    );
    expect(readSession()?.user.canCreateStudy).toBe(false);

    storeSession({
      ...session,
      user: { ...session.user, canCreateStudy: true },
    });
    expect(readSession()?.user.canCreateStudy).toBe(true);
  });

  it("envia FormData sem definir Content-Type JSON e sem serializar", async () => {
    storeSession(session);
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ success: true, data: { sessionId: "abc" } }),
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const fd = new FormData();
    fd.append("arquivo", new Blob(["a,b\n1,2"]), "dados.csv");
    expect(
      await request("/estudos/1/importacao/analisar", {
        method: "POST",
        body: fd,
      }),
    ).toEqual({ sessionId: "abc" });
    expect(fetch.mock.calls[0][1].headers["Content-Type"]).toBeUndefined();
    expect(fetch.mock.calls[0][1].body).toBe(fd);
  });

  it("aceita sucesso sem data na aprovação", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ success: true, message: "Ativado" })),
        ),
    );
    expect(
      await request("/usuarios/pendentes/2/aceitar", { method: "PATCH" }),
    ).toBeUndefined();
  });

  it("preserva erros por campo e mantém sessão no 403", async () => {
    storeSession(session);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "FORBIDDEN", message: "Sem acesso" },
          }),
          { status: 403 },
        ),
      ),
    );
    await expect(request("/estudos")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(readSession()).not.toBeNull();
  });

  it("invalida sessão expirada e notifica a aplicação", async () => {
    storeSession(session);
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 401 })),
    );
    await expect(request("/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(readSession()).toBeNull();
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });

  it("não encerra outra sessão ao receber resposta atrasada", async () => {
    storeSession(session);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => {
        storeSession({ ...session, token: "new-token" });
        return new Response("{}", { status: 401 });
      }),
    );
    await expect(request("/estudos")).rejects.toBeInstanceOf(ApiError);
    expect(readSession()?.token).toBe("new-token");
  });

  it("expõe detalhes da validação 422", async () => {
    const details = [{ field: "nome", message: "Nome obrigatório" }];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "Validação",
              details,
            },
          }),
          { status: 422 },
        ),
      ),
    );
    await expect(request("/estudos")).rejects.toMatchObject({ details });
  });

  it("distingue falha de rede de falha de validação", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    await expect(request("/estudos")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("lê CSV e XLSX sem tentar desembrulhar JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("codigo,visita\nDJ-001,Baseline", {
          headers: { "Content-Type": "text/csv" },
        }),
      ),
    );
    const csv = await request<Blob>("/estudos/1/exportar", {
      method: "POST",
      body: { formato: "csv" },
      download: true,
    });
    expect(csv.size).toBeGreaterThan(0);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([80, 75, 3, 4]), {
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": 'attachment; filename="estudo-7-wide.xlsx"',
          },
        }),
      ),
    );
    const xlsx = await request<Blob>("/estudos/7/exportar", {
      method: "POST",
      body: { formato: "xlsx", layout: "wide" },
      download: true,
    });
    expect(xlsx.size).toBe(4);
    expect(
      extractFilename('attachment; filename="estudo-7-wide.xlsx"'),
    ).toBe("estudo-7-wide.xlsx");
  });

  it("define nome e extensão corretos em downloadStudy", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([80, 75, 3, 4]), {
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        }),
      ),
    );
    const createObjectURL = vi.fn(() => "blob:mock");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL,
      revokeObjectURL,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const createdLinks: HTMLAnchorElement[] = [];
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
      const el = origCreate(tag);
      if (tag === "a") createdLinks.push(el as HTMLAnchorElement);
      return el;
    }) as typeof document.createElement);

    await downloadStudy(7, { formato: "xlsx", layout: "wide" });
    expect(createdLinks[0]?.download).toBe("estudo-7-wide.xlsx");
    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it("notifica POST /api/auth/logout com Bearer token e ignora falhas de rede", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { loggedOut: true } })),
      )
      .mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);

    await notifyServerLogout("token-ativo");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({
        method: "POST",
        headers: { Authorization: "Bearer token-ativo" },
      }),
    );

    await expect(notifyServerLogout("token-ativo")).resolves.toBeUndefined();
  });
});
