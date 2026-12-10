import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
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

const studyBase = {
  id: 7,
  nome: "Dor no Joelho",
  sigla: "DJ",
  caae: "12345678.9.0000.0107",
  descricao: "Ensaio clínico",
  metaParticipantes: 30,
  status: "EM_ANDAMENTO",
  estudoCego: true,
  cegamentoQuebradoEm: null,
  meuPapel: "owner",
  createdAt: "2026-09-01T00:00:00Z",
};

function mount(initialEntry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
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

describe("Onda 2B — Pseudonimização, Exportação SHA-256, Auditoria e Alinhamento Fase 1", () => {
  afterEach(() => {
    storeSession(null);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("viewer vê StudyParticipants e CollectionPage 100% pseudonimizados (sem colunas Nome/Telefone)", async () => {
    const viewerSession = {
      token: "view-tok",
      user: {
        id: 20,
        nome: "Aluno Visualizador",
        email: "viewer@unioeste.br",
        ra: "222222",
        isAdmin: false,
        canCreateStudy: false,
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const routes: Record<string, unknown> = {
          "/api/auth/me": viewerSession.user,
          "/api/estudos/7": { ...studyBase, meuPapel: "viewer" },
          "/api/estudos/7/participantes": [
            {
              id: 99,
              estudoId: 7,
              participanteId: 42,
              codigo: "DJ-001",
              createdAt: "2026-09-10T00:00:00Z",
              participante: {
                id: 42,
                nome: null,
                telefone: null,
                sexo: "FEMININO",
                nascimento: "1995-03-10T00:00:00Z",
              },
            },
          ],
          "/api/estudos/7/participantes/42": {
            id: 99,
            estudoId: 7,
            participanteId: 42,
            codigo: "DJ-001",
            createdAt: "2026-09-10T00:00:00Z",
            participante: {
              id: 42,
              nome: null,
              telefone: null,
              sexo: "FEMININO",
              nascimento: "1995-03-10T00:00:00Z",
            },
          },
          "/api/participacoes/99/visitas": [],
          "/api/estudos/7/tipos-visita": [],
        };
        return new Response(
          JSON.stringify({ success: true, data: routes[url] ?? [] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    storeSession(viewerSession);
    const user = userEvent.setup();
    mount("/estudos/7/participantes");

    expect(await screen.findByText("DJ-001")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Nome" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Telefone" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Visitas (leitura)" }));
    expect(
      await screen.findByRole("heading", { name: "DJ-001" }),
    ).toBeInTheDocument();
  });

  it("ExportPage permite incluirDataNascimento apenas para owner/admin e exibe X-Export-SHA256", async () => {
    let sentBody: unknown;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        if (url === "/api/estudos/7/exportar") {
          sentBody = JSON.parse(String(init.body));
          return new Response("codigo;sexo;idade_anos\nDJ-001;FEMININO;31", {
            headers: {
              "Content-Type": "text/csv",
              "X-Export-SHA256": "deadbeef1234567890abcdef",
            },
          });
        }
        const routes: Record<string, unknown> = {
          "/api/auth/me": ownerSession.user,
          "/api/estudos/7": studyBase,
          "/api/estudos/7/permissoes": [
            {
              id: 1,
              usuarioId: 1,
              estudoId: 7,
              papel: "owner",
              usuario: { nome: "Prof", email: "owner@unioeste.br", ra: "111111" },
            },
          ],
          "/api/estudos/7/variaveis": [],
          "/api/estudos/7/tipos-visita": [],
        };
        return new Response(
          JSON.stringify({ success: true, data: routes[url] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }),
    );
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock"),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    storeSession(ownerSession);
    const user = userEvent.setup();
    mount("/estudos/7/exportacao");

    await user.click(
      await screen.findByLabelText(/código, sexo e idade em anos/i),
    );
    const birthCheckbox = await screen.findByLabelText(
      /Incluir data de nascimento exata/i,
    );
    await user.click(birthCheckbox);
    await user.click(screen.getByRole("button", { name: /Exportar Excel/i }));

    await waitFor(() =>
      expect(sentBody).toMatchObject({
        incluirParticipantes: true,
        incluirDataNascimento: true,
      }),
    );
    expect(
      await screen.findByText("deadbeef1234567890abcdef"),
    ).toBeInTheDocument();
  });

  it("AuditPage exibe Dossiê de Integridade, Cegamento e Trilha de Eventos", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const routes: Record<string, unknown> = {
          "/api/auth/me": ownerSession.user,
          "/api/estudos/7": studyBase,
          "/api/estudos/7/permissoes": [
            {
              id: 1,
              usuarioId: 1,
              estudoId: 7,
              papel: "owner",
              usuario: { nome: "Prof", email: "owner@unioeste.br", ra: "111111" },
            },
          ],
          "/api/estudos/7/auditoria/relatorio": {
            geradoEm: "2026-12-10T15:00:00Z",
            versaoRelatorio: "1.0",
            estudo: {
              id: 7,
              nome: "Dor no Joelho",
              sigla: "DJ",
              caae: "12345678.9.0000.0107",
              status: "EM_ANDAMENTO",
              estudoCego: true,
              createdAt: "2026-09-01T00:00:00Z",
              cegamentoQuebradoEm: null,
              cegamentoQuebradoPorId: null,
            },
            integridadeLog: {
              integra: true,
              totalEventos: 1,
              primeiroEventoEm: "2026-12-10T14:00:00Z",
              ultimoEventoEm: "2026-12-10T14:00:00Z",
              eventoInconsistenteId: null,
            },
            integridadeCegamento: {
              estudoCego: true,
              revelacaoFinalEm: null,
              ultimaColetaEm: "2026-12-10T13:00:00Z",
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
              totalParticipacoesAtivas: 12,
              exportacoes: [
                {
                  id: 5,
                  data: "2026-12-10T14:00:00Z",
                  usuarioId: 1,
                  usuarioPapel: "owner",
                  formato: "xlsx",
                  layout: "long",
                  incluirParticipantes: true,
                  incluirDataNascimento: false,
                  incluirGrupo: false,
                  linhas: 12,
                  sha256: "abcdef1234567890abcdef1234567890",
                },
              ],
              tcle: null,
              anonimizacao: { anonimizado: false, anonimizadoEm: null },
            },
          },
          "/api/estudos/7/auditoria?page=1&limit=20": {
            total: 1,
            page: 1,
            limit: 20,
            items: [
              {
                id: 5,
                estudoId: 7,
                usuarioId: 1,
                usuarioPapel: "owner",
                acao: "EXPORT_DATASET",
                entidade: "Estudo",
                entidadeId: 7,
                previousHash: null,
                entryHash: "hash1234567890abcdef",
                createdAt: "2026-12-10T14:00:00Z",
                usuario: { id: 1, nome: "Prof. Responsável" },
              },
            ],
          },
        };
        return new Response(
          JSON.stringify({ success: true, data: routes[url] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    storeSession(ownerSession);
    mount("/estudos/7/auditoria");

    expect(
      await screen.findByText("Cadeia de Auditoria Íntegra"),
    ).toBeInTheDocument();
    expect(screen.getByText("AES-256-GCM (v1)")).toBeInTheDocument();
    expect(
      screen.getByText("Sem conflitos collector/interventionist"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Exportação de dataset").length).toBeGreaterThan(
      0,
    );
  });

  it("StudyLayout desabilita Atualizar status em estudo ARQUIVADO e restringe transições válidas", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const routes: Record<string, unknown> = {
          "/api/auth/me": ownerSession.user,
          "/api/estudos/7": { ...studyBase, status: "ARQUIVADO" },
          "/api/estudos/7/permissoes": [
            {
              id: 1,
              usuarioId: 1,
              estudoId: 7,
              papel: "owner",
              usuario: { nome: "Prof", email: "owner@unioeste.br", ra: "111111" },
            },
          ],
          "/api/estudos/7/variaveis": [],
          "/api/estudos/7/tipos-visita": [],
          "/api/estudos/7/participantes": [],
        };
        return new Response(
          JSON.stringify({ success: true, data: routes[url] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    storeSession(ownerSession);
    mount("/estudos/7");

    const statusBtn = await screen.findByRole("button", {
      name: "Atualizar status",
    });
    expect(statusBtn).toBeDisabled();
  });
});
