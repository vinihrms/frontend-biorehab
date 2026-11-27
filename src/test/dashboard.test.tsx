import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AuthProvider } from "../features/auth/Auth";
import { storeSession } from "../lib/api";
import type { DashboardData, Study } from "../domain/types";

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

const researcherSession = {
  token: "res-token",
  user: {
    id: 5,
    nome: "Carlos Coletor",
    email: "carlos@example.com",
    ra: "654321",
    isAdmin: false,
    canCreateStudy: false,
  },
};

const enrichedStudy: Study = {
  id: 7,
  nome: "Dor no joelho",
  sigla: "DJ",
  descricao: "Estudo longitudinal",
  status: "EM_ANDAMENTO",
  metaParticipantes: 70,
  estudoCego: true,
  cegamentoQuebradoEm: null,
  meuPapel: "collector",
  resumo: {
    participacoesAtivas: 42,
    visitasAtivas: 118,
    candidatosPendentes: 5,
    ultimaVisitaEm: "2026-11-26T00:00:00.000Z",
  },
  createdAt: "2026-08-10T00:00:00Z",
  variaveis: [],
  tipoVisitas: [],
};

const adminDashboard: DashboardData = {
  contadores: {
    estudosTotal: 8,
    estudosPorStatus: {
      PLANEJAMENTO: 2,
      EM_ANDAMENTO: 3,
      COLETA_ENCERRADA: 2,
      ARQUIVADO: 1,
    },
    participantesBaseTotal: 142,
    visitasUltimos7Dias: 19,
    medicoesUltimos7Dias: 154,
  },
  pendencias: {
    usuariosPendentes: 3,
    candidatosPendentesTotal: 5,
    candidatosPorEstudo: [
      {
        estudoId: 7,
        sigla: "DJ",
        nome: "Dor no joelho",
        quantidade: 5,
      },
    ],
    estudosProntosParaRevelacao: [
      {
        estudoId: 12,
        sigla: "LOM",
        nome: "Lombalgia Crônica",
        status: "COLETA_ENCERRADA",
      },
    ],
    estudosPlanejamentoIncompletos: [
      {
        estudoId: 15,
        sigla: "OMB",
        nome: "Reabilitação de Ombro",
        faltaVariaveis: true,
        faltaTiposVisita: false,
      },
    ],
  },
  atividadeRecente: {
    ultimasVisitas: [
      {
        visitaId: 88,
        data: "2026-11-26T00:00:00.000Z",
        estudoId: 7,
        estudoSigla: "DJ",
        estudoNome: "Dor no joelho",
        participanteId: 42,
        participanteCodigo: "DJ-001",
        tipoVisitaNome: "Reavaliação 30 dias",
      },
    ],
  },
};

function mockApi(
  routes: Record<string, unknown>,
  failDashboard = false,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (failDashboard && url === "/api/dashboard") {
        return new Response(
          JSON.stringify({
            success: false,
            error: { message: "Not found" },
          }),
          { status: 404 },
        );
      }
      if (url in routes) {
        return new Response(
          JSON.stringify({ success: true, data: routes[url] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: { message: `Unexpected GET ${url}` },
        }),
        { status: 404 },
      );
    }),
  );
}

function mount(path: string, session = adminSession) {
  storeSession(session);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("dashboard e cards enriquecidos de estudo", () => {
  it("renderiza indicadores, pendências acionáveis e atividade recente de GET /api/dashboard para admin", async () => {
    mockApi({
      "/api/auth/me": { id: 1, isAdmin: true, canCreateStudy: true },
      "/api/dashboard": adminDashboard,
      "/api/estudos": [enrichedStudy],
    });

    mount("/", adminSession);

    expect(await screen.findByText("142")).toBeInTheDocument();
    expect(screen.getByText("19")).toBeInTheDocument();
    expect(screen.getByText("154")).toBeInTheDocument();
    expect(
      screen.getByText("3 em andamento · 2 planejamento · 2 encerrados · 1 arquivado"),
    ).toBeInTheDocument();

    const pendingUsersLink = screen.getByRole("link", {
      name: /Aprovação de novos usuários/i,
    });
    expect(pendingUsersLink).toHaveAttribute("href", "/usuarios/pendentes");
    expect(pendingUsersLink).toHaveTextContent("3 pendentes");

    const candidatesLink = screen.getByRole("link", {
      name: /DJ · Dor no joelho.*5 candidatos/i,
    });
    expect(candidatesLink).toHaveAttribute("href", "/estudos/7/recrutamento");

    const revealLink = screen.getByRole("link", {
      name: /LOM · Lombalgia Crônica/i,
    });
    expect(revealLink).toHaveAttribute("href", "/estudos/12/intervencoes");

    const incompleteLink = screen.getByRole("link", {
      name: /OMB · Reabilitação de Ombro/i,
    });
    expect(incompleteLink).toHaveAttribute("href", "/estudos/15/variaveis");

    const visitLink = screen.getByRole("link", {
      name: /DJ-001.*Reavaliação 30 dias/i,
    });
    expect(visitLink).toHaveAttribute(
      "href",
      "/estudos/7/participantes/visitas/42",
    );
    expect(visitLink).toHaveTextContent("26/11/2026");
  });

  it("oculta usuários pendentes para não-admin e exibe barra de progresso, papel e resumo no card", async () => {
    mockApi({
      "/api/auth/me": { id: 5, isAdmin: false, canCreateStudy: false },
      "/api/dashboard": {
        ...adminDashboard,
        pendencias: {
          usuariosPendentes: null,
          candidatosPendentesTotal: 0,
          candidatosPorEstudo: [],
          estudosProntosParaRevelacao: [],
          estudosPlanejamentoIncompletos: [],
        },
        atividadeRecente: { ultimasVisitas: [] },
      },
      "/api/estudos": [enrichedStudy],
    });

    mount("/", researcherSession);

    expect(
      await screen.findByText(/Nenhuma pendência imediata/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Aprovação de novos usuários/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Nenhuma visita registrada recentemente/i),
    ).toBeInTheDocument();

    expect(screen.getByText("Coletor (avaliador)")).toBeInTheDocument();
    expect(screen.getByText("42 / 70 · 60%")).toBeInTheDocument();
    expect(screen.getByText("118 visitas")).toBeInTheDocument();
    expect(screen.getByText("Última coleta em 26/11/2026")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "5 candidatos pendentes" }),
    ).toHaveAttribute("href", "/estudos/7/recrutamento");
  });

  it("mantém fallback retrocompatível se /api/dashboard falhar e se Study não tiver resumo", async () => {
    const legacyStudy: Study = {
      id: 9,
      nome: "Estudo Legado",
      sigla: "LEG",
      descricao: null,
      metaParticipantes: null,
      status: "PLANEJAMENTO",
      createdAt: "2026-08-01T00:00:00Z",
      variaveis: [],
      tipoVisitas: [],
    };
    mockApi(
      {
        "/api/auth/me": { id: 1, isAdmin: true, canCreateStudy: true },
        "/api/estudos": [legacyStudy],
      },
      true,
    );

    mount("/", adminSession);

    expect(
      await screen.findByRole("heading", { name: "Estudo Legado" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Estudos acessíveis")).toBeInTheDocument();
    expect(screen.getByText("Em planejamento")).toBeInTheDocument();
    expect(screen.getByText("Criado em 01/08/2026")).toBeInTheDocument();
  });
});
