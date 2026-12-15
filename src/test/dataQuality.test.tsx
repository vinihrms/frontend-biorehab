import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { measurementSchema } from "../domain/schemas";
import { AuthProvider } from "../features/auth/Auth";
import { storeSession } from "../lib/api";

const adminSession = {
  token: "adm-token",
  user: {
    id: 1,
    nome: "Ana Admin",
    email: "ana@example.com",
    ra: "123456",
    isAdmin: true,
    canCreateStudy: true,
  },
};

const studyRunning = {
  id: 7,
  nome: "Estudo Salto",
  sigla: "SALT",
  descricao: "Longitudinal",
  status: "EM_ANDAMENTO",
  estudoCego: false,
  cegamentoQuebradoEm: null,
  metaParticipantes: 30,
  createdAt: "2026-08-10T00:00:00Z",
};

function mockApi(overrides: Record<string, unknown> = {}) {
  const routes: Record<string, unknown> = {
    "/api/auth/me": { id: 1, isAdmin: true, canCreateStudy: true },
    "/api/estudos": [studyRunning],
    "/api/estudos/7": studyRunning,
    "/api/estudos/7/permissoes": [],
    "/api/estudos/7/variaveis": [],
    "/api/estudos/7/tipos-visita": [],
    ...overrides,
  };

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const path = new URL(url, "http://localhost").pathname;
      const data = routes[path] ?? [];
      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
}

function mount(route: string) {
  storeSession(adminSession);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("Coleta e Qualidade de Dados — Matriz, Alertas, Limites e Modelo", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("measurementSchema aplica bloqueio rígido apenas quando bloqueioLimite=true", () => {
    const hardVar = {
      id: 1,
      estudoId: 7,
      nome: "Salto",
      unidade: "cm",
      dataType: "numeric" as const,
      options: null,
      valorMin: 50,
      valorMax: 250,
      bloqueioLimite: true,
      createdAt: "2026-08-10T00:00:00Z",
    };
    expect(measurementSchema(hardVar).safeParse({ value: "300" }).success).toBe(false);
    expect(measurementSchema(hardVar).safeParse({ value: "120" }).success).toBe(true);

    const softVar = { ...hardVar, bloqueioLimite: false };
    expect(measurementSchema(softVar).safeParse({ value: "300" }).success).toBe(true);
  });

  it("exibe aba Acompanhamento com KPIs, alertas de retorno e filtro da matriz de completude", async () => {
    mockApi({
      "/api/estudos/7/acompanhamento": {
        estudo: { id: 7, nome: "Estudo Salto", sigla: "SALT", status: "EM_ANDAMENTO" },
        resumo: {
          totalParticipantesAtivos: 2,
          totalVisitasEsperadas: 4,
          totalVisitasRegistradas: 2,
          visitasCompletas: 1,
          visitasVerificadas: 1,
          visitasIncompletas: 1,
          visitasPendentes: 2,
          taxaCompletudePercent: 62.5,
          medicoesForaDaFaixa: 1,
          retornosAtrasados: 1,
          retornosProximos: 0,
        },
        variaveisColetaveisTotal: 2,
        variaveisObrigatoriasTotal: 1,
        tiposVisita: [
          { id: 1, nome: "Pré", ordem: 0, diaAlvo: 0, toleranciaDias: 0 },
          { id: 2, nome: "Pós", ordem: 1, diaAlvo: 30, toleranciaDias: 5 },
        ],
        alertasRetorno: [
          {
            participacaoId: 101,
            participanteId: 501,
            codigo: "SALT-001",
            nome: "Ana Silva",
            tipoVisitaId: 2,
            tipoVisitaNome: "Pós",
            dataPrevista: "2026-10-31",
            janelaInicio: "2026-10-26",
            janelaFim: "2026-11-05",
            statusJanela: "ATRASADA",
            diasDiferenca: -10,
          },
        ],
        matriz: [
          {
            participacaoId: 101,
            participanteId: 501,
            codigo: "SALT-001",
            nome: "Ana Silva",
            tcleRevogado: false,
            anonimizado: false,
            celulas: [
              {
                tipoVisitaId: 1,
                visitaId: 10,
                data: "2026-10-01",
                statusVisita: "VERIFICADA",
                estadoCompletude: "VERIFICADA",
                medicoesPreenchidas: 2,
                medicoesEsperadas: 2,
                obrigatoriasPreenchidas: 1,
                obrigatoriasEsperadas: 1,
                medicoesForaDaFaixa: 1,
                dataPrevista: "2026-10-01",
                janelaInicio: "2026-10-01",
                janelaFim: "2026-10-01",
                statusJanela: "REALIZADA_NO_PRAZO",
                diasDiferenca: 0,
              },
              {
                tipoVisitaId: 2,
                visitaId: null,
                data: null,
                statusVisita: null,
                estadoCompletude: "PENDENTE",
                medicoesPreenchidas: 0,
                medicoesEsperadas: 2,
                obrigatoriasPreenchidas: 0,
                obrigatoriasEsperadas: 1,
                medicoesForaDaFaixa: 0,
                dataPrevista: "2026-10-31",
                janelaInicio: "2026-10-26",
                janelaFim: "2026-11-05",
                statusJanela: "ATRASADA",
                diasDiferenca: -10,
              },
            ],
          },
          {
            participacaoId: 102,
            participanteId: 502,
            codigo: "SALT-002",
            nome: "Bruno Lima",
            tcleRevogado: false,
            anonimizado: false,
            celulas: [
              {
                tipoVisitaId: 1,
                visitaId: 11,
                data: "2026-11-10",
                statusVisita: "RASCUNHO",
                estadoCompletude: "INCOMPLETA",
                medicoesPreenchidas: 1,
                medicoesEsperadas: 2,
                obrigatoriasPreenchidas: 0,
                obrigatoriasEsperadas: 1,
                medicoesForaDaFaixa: 0,
                dataPrevista: "2026-11-10",
                janelaInicio: "2026-11-10",
                janelaFim: "2026-11-10",
                statusJanela: "REALIZADA_NO_PRAZO",
                diasDiferenca: 0,
              },
              {
                tipoVisitaId: 2,
                visitaId: null,
                data: null,
                statusVisita: null,
                estadoCompletude: "PENDENTE",
                medicoesPreenchidas: 0,
                medicoesEsperadas: 2,
                obrigatoriasPreenchidas: 0,
                obrigatoriasEsperadas: 1,
                medicoesForaDaFaixa: 0,
                dataPrevista: "2026-12-10",
                janelaInicio: "2026-12-05",
                janelaFim: "2026-12-15",
                statusJanela: "FUTURA",
                diasDiferenca: 25,
              },
            ],
          },
        ],
      },
    });

    mount("/estudos/7/acompanhamento");
    const user = userEvent.setup();

    expect(await screen.findByText("62.5%")).toBeInTheDocument();
    expect(screen.getByText(/Alertas de janela de retorno/i)).toBeInTheDocument();
    expect(screen.getByText("Bruno Lima")).toBeInTheDocument();

    // Filtra apenas participantes com valor fora da faixa -> mantém Ana Silva e oculta Bruno Lima
    await user.selectOptions(
      screen.getByLabelText("Filtrar estado da matriz"),
      "out_of_range",
    );
    expect(screen.queryByText("Bruno Lima")).not.toBeInTheDocument();
    expect(screen.getAllByText("Ana Silva").length).toBeGreaterThanOrEqual(1);
  });

  it("exibe botões de download da planilha-modelo na tela de Importação", async () => {
    mockApi();
    mount("/estudos/7/importacao");

    expect(
      await screen.findByRole("button", {
        name: /Baixar modelo \(Banco longo \.xlsx\)/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Baixar modelo \(Banco largo \.xlsx\)/i,
      }),
    ).toBeInTheDocument();
  });

  it("exibe alertas de retornos previstos no Dashboard principal", async () => {
    mockApi({
      "/api/dashboard": {
        contadores: {
          estudosTotal: 1,
          estudosPorStatus: {
            PLANEJAMENTO: 0,
            EM_ANDAMENTO: 1,
            COLETA_ENCERRADA: 0,
            ARQUIVADO: 0,
          },
          participantesBaseTotal: 10,
          visitasUltimos7Dias: 4,
          medicoesUltimos7Dias: 12,
        },
        pendencias: {
          usuariosPendentes: 0,
          candidatosPendentesTotal: 0,
          candidatosPorEstudo: [],
          estudosProntosParaRevelacao: [],
          estudosPlanejamentoIncompletos: [],
          retornosPendentes: [
            {
              estudoId: 7,
              sigla: "SALT",
              nome: "Estudo Salto",
              atrasados: 2,
              naJanela: 1,
            },
          ],
        },
        atividadeRecente: { ultimasVisitas: [] },
      },
    });

    mount("/");

    expect(
      await screen.findByText(/Retornos previstos: 2 atrasados · 1 na janela/i),
    ).toBeInTheDocument();
    expect(screen.getByText("3 alertas")).toBeInTheDocument();
  });
});
