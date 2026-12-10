import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AuthProvider } from "../features/auth/Auth";
import { storeSession } from "../lib/api";

const ownerSession = {
  token: "owner-tok",
  user: {
    id: 1,
    nome: "Prof. Responsável",
    email: "owner@unioeste.br",
    ra: "111111",
    isAdmin: false,
    canCreateStudy: true,
  },
};

const archivedStudy = {
  id: 7,
  nome: "Estudo Lombar",
  sigla: "EL26",
  caae: "12345678.9.0000.0107",
  descricao: "Ensaio concluído",
  metaParticipantes: 30,
  status: "ARQUIVADO",
  estudoCego: false,
  cegamentoQuebradoEm: null,
  anonimizadoEm: null,
  meuPapel: "owner",
  createdAt: "2026-09-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

const anonymizedStudy = {
  ...archivedStudy,
  anonimizadoEm: "2026-12-10T15:00:00Z",
  anonimizadoPorId: 1,
};

function mount(initialEntry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Onda 3B — CONSORT, Retenção e Anonimização Irreversível", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
  });

  afterEach(() => {
    storeSession(null);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("RecruitmentPage exibe contadores CONSORT de retenção", async () => {
    storeSession(ownerSession);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/me") {
          return new Response(
            JSON.stringify({ success: true, data: ownerSession.user }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7") {
          return new Response(
            JSON.stringify({ success: true, data: archivedStudy }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/permissoes") {
          return new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 1,
                  usuarioId: 1,
                  estudoId: 7,
                  papel: "owner",
                  usuario: {
                    nome: "Prof. Responsável",
                    email: "owner@unioeste.br",
                    ra: "111111",
                  },
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/recrutamento") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                id: 1,
                estudoId: 7,
                tokenPublico: "tok-consort",
                ativo: false,
                titulo: "Recrutamento",
                camposTriagem: [],
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/candidatos") {
          return new Response(
            JSON.stringify({ success: true, data: [] }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/recrutamento/consort") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                inscritos: 42,
                aprovados: 28,
                recusados: 10,
                expurgados: 4,
                ultimoExpurgoEm: "2026-12-09T12:00:00Z",
                ativosPorStatus: {
                  PENDENTE: 0,
                  CONTATADO: 0,
                  APROVADO: 28,
                  RECUSADO: 10,
                },
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: [] }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    mount("/estudos/7/recrutamento");

    expect(
      await screen.findByText(/MÉTRICAS CONSORT \(RETENÇÃO LGPD\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("28")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText(/4 \(último em 09\/12\/2026\)/)).toBeInTheDocument();
  });

  it("StudyOverview permite anonimizar estudo ARQUIVADO mediante confirmação da sigla", async () => {
    storeSession(ownerSession);
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const method = init.method || "GET";
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ url, method, body });

        if (url === "/api/auth/me") {
          return new Response(
            JSON.stringify({ success: true, data: ownerSession.user }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7") {
          return new Response(
            JSON.stringify({ success: true, data: archivedStudy }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/permissoes") {
          return new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 1,
                  usuarioId: 1,
                  estudoId: 7,
                  papel: "owner",
                  usuario: {
                    nome: "Prof. Responsável",
                    email: "owner@unioeste.br",
                    ra: "111111",
                  },
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/anonimizar" && method === "POST") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                estudo: anonymizedStudy,
                participacoesAnonimizadas: 5,
                participantesOrfaosRemovidos: 4,
                candidatosExpurgados: 2,
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: [] }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    mount("/estudos/7");
    const user = userEvent.setup();

    const triggerBtn = await screen.findByRole("button", {
      name: /Anonimizar estudo irreversivelmente/i,
    });
    await user.click(triggerBtn);

    const confirmBtn = await screen.findByRole("button", {
      name: /Confirmar anonimização definitiva/i,
    });
    expect(confirmBtn).toBeDisabled();

    const input = screen.getByLabelText(/Digite a sigla oficial do estudo/i);
    await user.type(input, "EL26");
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);

    await waitFor(() => {
      const post = calls.find(
        (c) => c.method === "POST" && c.url === "/api/estudos/7/anonimizar",
      );
      expect(post?.body).toEqual({ confirmarSigla: "EL26" });
    });
  });

  it("StudyParticipants e CollectionPage suportam participação anonimizada sem participanteId", async () => {
    storeSession(ownerSession);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/me") {
          return new Response(
            JSON.stringify({ success: true, data: ownerSession.user }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7") {
          return new Response(
            JSON.stringify({ success: true, data: anonymizedStudy }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/permissoes") {
          return new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 1,
                  usuarioId: 1,
                  estudoId: 7,
                  papel: "owner",
                  usuario: {
                    nome: "Prof. Responsável",
                    email: "owner@unioeste.br",
                    ra: "111111",
                  },
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/participantes") {
          return new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 88,
                  estudoId: 7,
                  participanteId: null,
                  codigo: "P001",
                  sexoCongelado: "FEMININO",
                  anonimizadoEm: "2026-12-10T15:00:00Z",
                  participante: null,
                  createdAt: "2026-10-01T00:00:00Z",
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/participacoes/88") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                id: 88,
                estudoId: 7,
                participanteId: null,
                codigo: "P001",
                sexoCongelado: "FEMININO",
                anonimizadoEm: "2026-12-10T15:00:00Z",
                participante: null,
                createdAt: "2026-10-01T00:00:00Z",
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: [] }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    mount("/estudos/7/participantes");
    const user = userEvent.setup();

    expect(await screen.findByText("Participante anonimizado")).toBeInTheDocument();
    expect(screen.getByText("Feminino")).toBeInTheDocument();

    const visitLink = screen.getByRole("link", { name: "Visitas (leitura)" });
    expect(visitLink).toHaveAttribute(
      "href",
      "/estudos/7/participantes/visitas/p/88",
    );

    await user.click(visitLink);

    expect(
      await screen.findByText(/Participante anonimizado irreversivelmente/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Nova visita/i }),
    ).not.toBeInTheDocument();
  });

  it("ExportPage oculta data de nascimento exata em estudo anonimizado e AuditPage exibe CONSORT + eventos 3B", async () => {
    storeSession(ownerSession);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/me") {
          return new Response(
            JSON.stringify({ success: true, data: ownerSession.user }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7") {
          return new Response(
            JSON.stringify({ success: true, data: anonymizedStudy }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/permissoes") {
          return new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 1,
                  usuarioId: 1,
                  estudoId: 7,
                  papel: "owner",
                  usuario: {
                    nome: "Prof. Responsável",
                    email: "owner@unioeste.br",
                    ra: "111111",
                  },
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7/auditoria/relatorio") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                geradoEm: "2026-12-10T16:00:00Z",
                versaoRelatorio: "1.0",
                estudo: anonymizedStudy,
                integridadeLog: {
                  integra: true,
                  totalEventos: 1,
                  primeiroEventoEm: "2026-12-10T15:00:00Z",
                  ultimoEventoEm: "2026-12-10T15:00:00Z",
                  eventoInconsistenteId: null,
                },
                integridadeCegamento: {
                  estudoCego: false,
                  revelacaoFinalEm: null,
                  ultimaColetaEm: null,
                  coletaAnteriorARevelacao: true,
                  quebrasEmergenciais: { total: 0, registros: [] },
                  conflitoPapeisDetectado: false,
                  permissoesAtuais: [],
                  historicoPermissoes: [],
                  transicoesStatus: [],
                },
                conformidadeLgpd: {
                  criptografiaEmRepouso: {
                    ativa: true,
                    algoritmo: "AES-256-GCM",
                    versaoChave: "v1",
                  },
                  totalParticipacoesAtivas: 5,
                  exportacoes: [],
                  tcle: {
                    totalParticipacoes: 5,
                    comAceiteTcle: 5,
                    pendentesTcle: 0,
                    revogadosTcle: 0,
                  },
                  anonimizacao: {
                    anonimizado: true,
                    anonimizadoEm: "2026-12-10T15:00:00Z",
                  },
                  consort: {
                    inscritos: 20,
                    aprovados: 10,
                    recusados: 5,
                    expurgados: 5,
                    ultimoExpurgoEm: "2026-12-10T15:00:00Z",
                  },
                },
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.startsWith("/api/estudos/7/auditoria")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                total: 1,
                page: 1,
                limit: 25,
                items: [
                  {
                    id: 1,
                    estudoId: 7,
                    usuarioId: 1,
                    usuarioPapel: "owner",
                    acao: "STUDY_ANONYMIZED",
                    entidade: "Estudo",
                    entidadeId: 7,
                    previousHash: null,
                    entryHash: "abc123",
                    createdAt: "2026-12-10T15:00:00Z",
                    usuario: { id: 1, nome: "Prof. Responsável" },
                  },
                ],
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: [] }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const { unmount } = mount("/estudos/7/exportacao");
    const user = userEvent.setup();

    const includeCheckbox = await screen.findByLabelText(
      /Incluir código, sexo e idade em anos dos participantes/i,
    );
    await user.click(includeCheckbox);

    expect(
      screen.queryByLabelText(/Incluir data de nascimento exata/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Estudo anonimizado irreversivelmente/i),
    ).toBeInTheDocument();

    unmount();

    mount("/estudos/7/auditoria");

    expect(
      await screen.findByText(/Estudo anonimizado irreversivelmente/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        /20 inscrito\(s\) · 10 aprovado\(s\) · 5 recusado\(s\) · 5 expurgado\(s\)/i,
      ),
    ).toBeInTheDocument();
  });
});
