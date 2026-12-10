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

const study = {
  id: 7,
  nome: "Dor no Joelho",
  sigla: "DJ",
  caae: "12345678.9.0000.0107",
  descricao: "Ensaio clínico",
  metaParticipantes: 30,
  status: "EM_ANDAMENTO",
  estudoCego: false,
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

describe("Onda 3A — Gestão Formal de TCLE no Frontend", () => {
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

  it("formulário público exibe TCLE e bloqueia envio sem aceite obrigatório", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/public/recrutamento/tok-tcle") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                tokenPublico: "tok-tcle",
                ativo: true,
                titulo: "Estudo Lombar",
                estudoCaae: "99887766.0.0000.0107",
                tcleVersao: "v2.0",
                tcleTexto: "Texto específico do TCLE aprovado pelo CEP.",
                tcleUrl: "https://unioeste.br/tcle.pdf",
                camposTriagem: [],
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: {} }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const user = userEvent.setup();
    mount("/recrutamento/tok-tcle");

    expect(
      await screen.findByText(/Texto específico do TCLE aprovado pelo CEP\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/TCLE v2\.0 · CAAE 99887766\.0\.0000\.0107/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ler documento completo do TCLE/i }),
    ).toHaveAttribute("href", "https://unioeste.br/tcle.pdf");

    await user.type(screen.getByLabelText("Nome completo"), "Ana Voluntária");
    await user.type(screen.getByLabelText("Data de nascimento"), "1994-07-20");
    await user.click(screen.getByRole("button", { name: /Enviar inscrição/i }));

    expect(
      await screen.findByText(/obrigatório aceitar o Termo de Consentimento/i),
    ).toBeInTheDocument();
  });

  it("StudyParticipants exibe status de TCLE e envia revogação com motivo", async () => {
    let revokeBody: unknown;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        if (url === "/api/estudos/7/participantes/42/tcle/revogar") {
          revokeBody = JSON.parse(String(init.body));
          return new Response(
            JSON.stringify({ success: true, data: { id: 99 } }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        const routes: Record<string, unknown> = {
          "/api/auth/me": ownerSession.user,
          "/api/estudos/7": study,
          "/api/estudos/7/permissoes": [
            {
              id: 1,
              usuarioId: 1,
              estudoId: 7,
              papel: "owner",
              usuario: { nome: "Prof", email: "owner@unioeste.br", ra: "111111" },
            },
          ],
          "/api/estudos/7/participantes": [
            {
              id: 99,
              estudoId: 7,
              participanteId: 42,
              codigo: "DJ-001",
              tcleVersao: "v1.0",
              tcleAceitoEm: "2026-09-10T00:00:00Z",
              tcleRevogadoEm: null,
              createdAt: "2026-09-10T00:00:00Z",
              participante: {
                id: 42,
                nome: "Carlos Silva",
                telefone: "45999998888",
                sexo: "MASCULINO",
                nascimento: "1990-01-01T00:00:00Z",
              },
            },
          ],
        };
        return new Response(
          JSON.stringify({ success: true, data: routes[url] ?? [] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    storeSession(ownerSession);
    const user = userEvent.setup();
    mount("/estudos/7/participantes");

    expect(await screen.findByText("Aceito (v1.0)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Revogar TCLE" }));
    await user.type(
      screen.getByLabelText("Motivo da revogação"),
      "Participante retirou consentimento por escrito.",
    );
    await user.click(
      screen.getByRole("button", { name: /Confirmar revogação do TCLE/i }),
    );

    await waitFor(() =>
      expect(revokeBody).toEqual({
        motivo: "Participante retirou consentimento por escrito.",
      }),
    );
  });

  it("CollectionPage exibe alerta e bloqueia criação/edição quando TCLE foi revogado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const routes: Record<string, unknown> = {
          "/api/auth/me": ownerSession.user,
          "/api/estudos/7": study,
          "/api/estudos/7/permissoes": [
            {
              id: 1,
              usuarioId: 1,
              estudoId: 7,
              papel: "owner",
              usuario: { nome: "Prof", email: "owner@unioeste.br", ra: "111111" },
            },
          ],
          "/api/estudos/7/participantes/42": {
            id: 99,
            estudoId: 7,
            participanteId: 42,
            codigo: "DJ-001",
            tcleVersao: "v1.0",
            tcleAceitoEm: "2026-09-10T00:00:00Z",
            tcleRevogadoEm: "2026-12-01T00:00:00Z",
            tcleMotivoRevogacao: "Desistência voluntária",
            createdAt: "2026-09-10T00:00:00Z",
            participante: {
              id: 42,
              nome: "Carlos Silva",
              telefone: null,
              sexo: "MASCULINO",
              nascimento: "1990-01-01T00:00:00Z",
            },
          },
          "/api/participacoes/99/visitas": [
            {
              id: 9,
              participacaoEstudoId: 99,
              tipoVisitaId: 3,
              data: "2026-09-20T00:00:00Z",
              notes: "",
              tipoVisita: { id: 3, nome: "Baseline" },
            },
          ],
          "/api/estudos/7/tipos-visita": [{ id: 3, nome: "Baseline", ordem: 0 }],
          "/api/estudos/7/variaveis": [
            { id: 1, nome: "EVA", dataType: "numeric", studyId: 7, ordem: 0 },
          ],
          "/api/visitas/9/medicoes": [],
          "/api/visitas/9/medicoes/excluidas": [],
        };
        return new Response(
          JSON.stringify({ success: true, data: routes[url] ?? [] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    storeSession(ownerSession);
    const user = userEvent.setup();
    mount("/estudos/7/participantes/visitas/42");

    expect(
      await screen.findByText(/Consentimento \(TCLE\) revogado/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Nova visita/i }),
    ).not.toBeInTheDocument();
    expect(
      screen
        .queryAllByRole("button", { name: "Editar" })
        .filter((b) => !b.hasAttribute("disabled")),
    ).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Medições" }));
    expect(await screen.findByText("TCLE revogado")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Coletar" }),
    ).not.toBeInTheDocument();
  });
});
