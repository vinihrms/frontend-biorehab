import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../features/auth/Auth";
import { AppRoutes } from "../App";
import { storeSession } from "../lib/api";

const session = {
  token: "fixture-token",
  user: {
    id: 1,
    nome: "Ana Silva",
    email: "ana@example.com",
    ra: "123456",
    isAdmin: true,
    canCreateStudy: false,
  },
};

const study = {
  id: 7,
  nome: "Dor no joelho",
  sigla: "DJ",
  descricao: "Estudo longitudinal",
  status: "EM_ANDAMENTO",
  metaParticipantes: 70,
  estudoCego: false,
  cegamentoQuebradoEm: null,
  createdAt: "2026-08-10T00:00:00Z",
  variaveis: [],
  tipoVisitas: [],
};

const participant = {
  id: 42,
  nome: "Maria Souza",
  telefone: "45999999999",
  sexo: "FEMININO",
  nascimento: "2000-04-03T00:00:00Z",
};

const participation = {
  id: 99,
  estudoId: 7,
  participanteId: 42,
  codigo: "DJ-001",
  participante: participant,
  createdAt: "2026-09-20T00:00:00Z",
};

const variable = {
  id: 4,
  nome: "Dor presente",
  dataType: "boolean",
  options: null,
  unidade: null,
  estudoId: 7,
  ordem: 0,
};

const visit = {
  id: 9,
  participacaoEstudoId: 99,
  tipoVisitaId: 3,
  data: "2026-09-20T00:00:00Z",
  notes: "",
  tipoVisita: { id: 3, nome: "Baseline" },
};

let requests: {
  url: string;
  method: string;
  body: Record<string, unknown> | FormData | undefined;
}[];

function mockApi(overrides: Record<string, unknown> = {}) {
  requests = [];
  const routes: Record<string, unknown> = {
    "/api/auth/me": { id: 1, isAdmin: true, canCreateStudy: false },
    "/api/auth/login": session,
    "/api/auth/cadastro": { id: 2 },
    "/api/estudos": [study],
    "/api/estudos/7": study,
    "/api/estudos/7/permissoes": [],
    "/api/estudos/7/participantes": [participation],
    "/api/estudos/7/participantes/42": participation,
    "/api/estudos/7/variaveis": [variable],
    "/api/estudos/7/tipos-visita": [{ id: 3, nome: "Baseline", ordem: 0 }],
    "/api/participacoes/99/visitas": [visit],
    "/api/visitas/9/medicoes": [],
    "/api/visitas/9/medicoes/excluidas": [],
    ...overrides,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options: RequestInit = {}) => {
      const parsedBody =
        options.body instanceof FormData
          ? options.body
          : options.body
            ? JSON.parse(String(options.body))
            : undefined;
      requests.push({
        url,
        method: options.method || "GET",
        body: parsedBody,
      });
      if (!(url in routes))
        return new Response(
          JSON.stringify({
            success: false,
            error: { message: "Rota inesperada: " + url },
          }),
          { status: 404 },
        );
      return new Response(
        JSON.stringify({ success: true, data: routes[url] }),
        { headers: { "Content-Type": "application/json" } },
      );
    }),
  );
}

function mount(path: string) {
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

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

afterEach(() => vi.unstubAllGlobals());

describe("fluxos da aplicação", () => {
  it("redireciona uma rota protegida para login", async () => {
    mockApi();
    mount("/estudos");
    expect(
      await screen.findByRole("heading", { name: "Bem-vindo de volta" }),
    ).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it("faz login e mostra os estudos", async () => {
    mockApi();
    mount("/login");
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText("Endereço de email"),
      "ana@example.com",
    );
    await user.type(screen.getByLabelText("Senha"), "123456");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(
      await screen.findByRole("heading", { name: "Visão geral" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Dor no joelho" }),
    ).toBeInTheDocument();
    expect(requests.find((r) => r.url === "/api/auth/login")?.body).toEqual({
      email: "ana@example.com",
      password: "123456",
    });
  });

  it("apresenta conta inativa e permanece no login", async () => {
    requests = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "USER_INACTIVE",
                message: "Sua conta está inativa.",
              },
            }),
            { status: 403 },
          ),
      ),
    );
    mount("/login");
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText("Endereço de email"),
      "ana@example.com",
    );
    await user.type(screen.getByLabelText("Senha"), "123456");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sua conta está inativa.",
    );
    expect(
      screen.getByRole("heading", { name: "Bem-vindo de volta" }),
    ).toBeInTheDocument();
  });

  it("cadastro não autentica automaticamente e informa aprovação pendente", async () => {
    mockApi();
    mount("/cadastro");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nome completo"), "Ana Silva");
    await user.type(
      screen.getByLabelText("Endereço de email"),
      "ana@example.com",
    );
    await user.type(screen.getByLabelText("Registro acadêmico (RA)"), "123456");
    await user.type(screen.getByLabelText("Senha"), "Senha1234");
    await user.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(
      await screen.findByRole("heading", { name: "Cadastro recebido" }),
    ).toBeInTheDocument();
    expect(requests.some((r) => r.url === "/api/auth/login")).toBe(false);
    await user.click(screen.getByRole("link", { name: "Voltar ao login" }));
    expect(
      await screen.findByRole("heading", { name: "Bem-vindo de volta" }),
    ).toBeInTheDocument();
  });

  it("cria estudo convertendo meta em número e enviando estudoCego", async () => {
    mockApi();
    storeSession(session);
    mount("/estudos");
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Criar estudo" }),
    );
    await user.type(screen.getByLabelText("Nome do estudo"), "Nova pesquisa");
    await user.type(screen.getByLabelText("Sigla"), "NP");
    await user.type(
      screen.getByLabelText("Meta de participantes (opcional)"),
      "50",
    );
    await user.click(screen.getByRole("checkbox"));
    const buttons = screen.getAllByRole("button", { name: "Criar estudo" });
    await user.click(buttons[buttons.length - 1]);
    await waitFor(() =>
      expect(
        requests.find((r) => r.method === "POST" && r.url === "/api/estudos")
          ?.body,
      ).toEqual({
        nome: "Nova pesquisa",
        sigla: "NP",
        descricao: "",
        metaParticipantes: 50,
        estudoCego: true,
      }),
    );
  });

  it("habilita criar estudo para pesquisador com canCreateStudy mesmo sem isAdmin", async () => {
    const researcherSession = {
      token: "res-token",
      user: {
        id: 5,
        nome: "Carlos Mestrando",
        email: "carlos@example.com",
        ra: "654321",
        isAdmin: false,
        canCreateStudy: true,
      },
    };
    mockApi({
      "/api/auth/me": { id: 5, isAdmin: false, canCreateStudy: true },
    });
    storeSession(researcherSession);
    mount("/estudos");
    expect(
      await screen.findByRole("button", { name: "Criar estudo" }),
    ).toBeInTheDocument();
  });

  it("busca visitas pelo vínculo e salva booleano no endpoint da visita", async () => {
    mockApi();
    storeSession(session);
    mount("/estudos/7/participantes/visitas/42");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Medições" }));
    await user.click(await screen.findByRole("button", { name: "Coletar" }));
    await user.selectOptions(screen.getByLabelText("Valor"), "false");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(
        requests.find(
          (r) => r.method === "POST" && r.url === "/api/visitas/9/medicoes",
        )?.body,
      ).toEqual({ variavelId: 4, valorText: "false" }),
    );
    expect(
      requests.some((r) => r.url === "/api/participacoes/99/visitas"),
    ).toBe(true);
    expect(requests.some((r) => r.url.includes("/participacoes/42/"))).toBe(
      false,
    );
  });

  it("coleta múltipla escolha com valorOpcoes e exibe variável calculada como somente leitura", async () => {
    const multiVar = {
      id: 10,
      nome: "Regiões com dor",
      dataType: "choice",
      allowMultiple: true,
      options: null,
      optionsList: ["Joelho", "Quadril", "Lombar"],
      unidade: null,
      estudoId: 7,
      ordem: 0,
    };
    const calcVar = {
      id: 11,
      nome: "IMC",
      dataType: "calculated",
      options: null,
      formula: "{v:1} / ({v:2} * {v:2})",
      formulaLegivel: "[Massa] / ([Estatura] * [Estatura])",
      casasDecimais: 2,
      unidade: "kg/m²",
      estudoId: 7,
      ordem: 1,
    };
    mockApi({
      "/api/estudos/7/variaveis": [multiVar, calcVar],
      "/api/visitas/9/medicoes": [
        {
          id: 50,
          visitaId: 9,
          variavelId: 11,
          valorNum: 24.5,
          valorText: null,
          variavel: calcVar,
        },
      ],
    });
    storeSession(session);
    mount("/estudos/7/participantes/visitas/42");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Medições" }));
    expect(await screen.findByText("24.5")).toBeInTheDocument();
    expect(screen.getByText("Calculada automaticamente")).toBeInTheDocument();

    const collectBtns = screen.getAllByRole("button", { name: "Coletar" });
    expect(collectBtns).toHaveLength(1);
    await user.click(collectBtns[0]);
    await user.click(screen.getByLabelText("Joelho"));
    await user.click(screen.getByLabelText("Lombar"));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(
        requests.find(
          (r) => r.method === "POST" && r.url === "/api/visitas/9/medicoes",
        )?.body,
      ).toEqual({ variavelId: 10, valorOpcoes: ["Joelho", "Lombar"] }),
    );
  });

  it("bloqueia escrita em visitas e medições para papel interventionist", async () => {
    const intervSession = {
      token: "int-token",
      user: {
        id: 8,
        nome: "Pedro Intervencionista",
        email: "pedro@example.com",
        ra: "888888",
        isAdmin: false,
        canCreateStudy: false,
      },
    };
    mockApi({
      "/api/auth/me": { id: 8, isAdmin: false, canCreateStudy: false },
      "/api/estudos/7": {
        ...study,
        permissoes: [{ id: 1, usuarioId: 8, estudoId: 7, papel: "interventionist" }],
      },
      "/api/estudos/7/permissoes": [
        {
          id: 1,
          usuarioId: 8,
          estudoId: 7,
          papel: "interventionist",
          usuario: { nome: "Pedro", email: "pedro@example.com", ra: "888888" },
        },
      ],
    });
    storeSession(intervSession);
    mount("/estudos/7/participantes/visitas/42");
    await screen.findByRole("button", { name: "Medições" });
    expect(
      screen.queryByRole("button", { name: "Nova visita" }),
    ).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Medições" }));
    expect(await screen.findByText("Somente leitura")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Coletar" }),
    ).not.toBeInTheDocument();
  });

  it("protege alocações e grupos em estudo cego ativo para owner sem chamar /grupos e exibe botão de revelar quando encerrado", async () => {
    const blindStudy = {
      ...study,
      estudoCego: true,
      cegamentoQuebradoEm: null,
      status: "COLETA_ENCERRADA",
      meuPapel: "owner",
    };
    mockApi({
      "/api/estudos/7": blindStudy,
      "/api/estudos/7/alocacoes": {
        estudoCego: true,
        cegamentoQuebradoEm: null,
        visibilidade: "PARCIAL_EMERGENCIAL",
        alocacoes: [
          {
            id: 30,
            participacaoEstudoId: 99,
            grupoEstudoId: 1,
            quebradoEm: "2026-10-01T00:00:00Z",
            quebradoPorNome: "Ana Silva",
            motivoQuebra: "Evento adverso clínico",
            grupoEstudo: { id: 1, estudoId: 7, nome: "Grupo A", descricaoMetodo: "Protocolo A" },
          },
        ],
      },
    });
    storeSession(session);
    mount("/estudos/7/intervencoes");
    expect(
      await screen.findByText(/Estudo Cego Ativo — alocações protegidas/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/grupos e descrições dos métodos ficam protegidos/i),
    ).toBeInTheDocument();
    expect(await screen.findByText("Grupo A")).toBeInTheDocument();
    expect(screen.getByText("Evento adverso clínico")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Revelar cegamento do estudo/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Quebra emergencial individual/i }),
    ).toBeInTheDocument();
    expect(
      requests.some((r) => r.url === "/api/estudos/7/grupos"),
    ).toBe(false);
  });

  it("collector em estudo cego EM_ANDAMENTO usa meuPapel, vincula/coleta, oculta aba de intervenções e sem avisos de planejamento", async () => {
    const collectorSession = {
      token: "col-token",
      user: {
        id: 12,
        nome: "Carla Coletora",
        email: "carla@example.com",
        ra: "222222",
        isAdmin: false,
        canCreateStudy: false,
      },
    };
    const blindRunning = {
      ...study,
      status: "EM_ANDAMENTO",
      estudoCego: true,
      cegamentoQuebradoEm: null,
      meuPapel: "collector",
    };
    mockApi({
      "/api/auth/me": { id: 12, isAdmin: false, canCreateStudy: false },
      "/api/estudos/7": blindRunning,
    });
    storeSession(collectorSession);
    const user = userEvent.setup();
    mount("/estudos/7/participantes");

    expect(
      await screen.findByRole("button", { name: /Vincular participante/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Visitas e coleta" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Grupos e intervenções" }),
    ).not.toBeInTheDocument();
    expect(
      requests.some((r) => r.url === "/api/estudos/7/permissoes"),
    ).toBe(false);
    expect(requests.some((r) => r.url === "/api/estudos/7/grupos")).toBe(false);

    // Visitas e medições liberadas para collector
    await user.click(screen.getByRole("link", { name: "Visitas e coleta" }));
    expect(
      await screen.findByRole("button", { name: /Nova visita/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Medições" }));
    expect(
      await screen.findByRole("button", { name: "Coletar" }),
    ).toBeInTheDocument();

    // Sem aviso de planejamento em Variáveis e Tipos de visita
    await user.click(screen.getByRole("link", { name: "Variáveis" }));
    await screen.findByText("Dor presente");
    expect(
      screen.queryByText(/disponível apenas em planejamento/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Tipos de visita" }));
    await screen.findByText("Baseline");
    expect(
      screen.queryByText(/disponível apenas em planejamento/i),
    ).not.toBeInTheDocument();

    // Exportação oculta checkbox de grupo e envia campos separadorCsv e formatoMultiEscolha
    await user.click(screen.getByRole("link", { name: "Exportação" }));
    await screen.findByRole("button", { name: /Exportar Excel/i });
    expect(
      screen.queryByLabelText(/Incluir grupo de alocação/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/estudo cego ainda não revelado/i),
    ).toBeInTheDocument();
  });

  it("interventionist em estudo cego EM_ANDAMENTO vincula participantes, gerencia grupos/alocações e não vê avisos de planejamento", async () => {
    const intervSession = {
      token: "int-token",
      user: {
        id: 8,
        nome: "Pedro Intervencionista",
        email: "pedro@example.com",
        ra: "888888",
        isAdmin: false,
        canCreateStudy: false,
      },
    };
    const blindRunning = {
      ...study,
      status: "EM_ANDAMENTO",
      estudoCego: true,
      cegamentoQuebradoEm: null,
      meuPapel: "interventionist",
    };
    mockApi({
      "/api/auth/me": { id: 8, isAdmin: false, canCreateStudy: false },
      "/api/estudos/7": blindRunning,
      "/api/estudos/7/grupos": [
        { id: 1, estudoId: 7, nome: "Grupo Intervenção", descricaoMetodo: "Protocolo X" },
      ],
      "/api/estudos/7/alocacoes": {
        estudoCego: true,
        cegamentoQuebradoEm: null,
        visibilidade: "COMPLETA",
        alocacoes: [
          {
            id: 50,
            participacaoEstudoId: 99,
            grupoEstudoId: 1,
            grupoEstudo: {
              id: 1,
              estudoId: 7,
              nome: "Grupo Intervenção",
              descricaoMetodo: "Protocolo X",
            },
          },
        ],
      },
    });
    storeSession(intervSession);
    const user = userEvent.setup();
    mount("/estudos/7/participantes");

    expect(
      await screen.findByRole("button", { name: /Vincular participante/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Visitas (leitura)" }),
    ).toBeInTheDocument();
    expect(
      requests.some((r) => r.url === "/api/estudos/7/permissoes"),
    ).toBe(false);

    // Aba Grupos e intervenções visível com grupos, alocações e botões de ação
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Seções do estudo" }),
      ).getByRole("link", { name: "Grupos e intervenções" }),
    );
    expect((await screen.findAllByText("Protocolo X")).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getByRole("button", { name: /Alocar em lote/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Alterar grupo/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sessões/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/disponível enquanto o estudo está em planejamento/i),
    ).not.toBeInTheDocument();
  });

  it("viewer em estudo cego EM_ANDAMENTO vê tudo somente leitura sem aba de intervenções nem avisos de planejamento", async () => {
    const viewerSession = {
      token: "view-token",
      user: {
        id: 15,
        nome: "Vera Visualizadora",
        email: "vera@example.com",
        ra: "333333",
        isAdmin: false,
        canCreateStudy: false,
      },
    };
    const blindRunning = {
      ...study,
      status: "EM_ANDAMENTO",
      estudoCego: true,
      cegamentoQuebradoEm: null,
      meuPapel: "viewer",
    };
    mockApi({
      "/api/auth/me": { id: 15, isAdmin: false, canCreateStudy: false },
      "/api/estudos/7": blindRunning,
    });
    storeSession(viewerSession);
    const user = userEvent.setup();
    mount("/estudos/7/participantes");

    expect(
      await screen.findByRole("link", { name: "Visitas (leitura)" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Vincular participante/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Grupos e intervenções" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Visitas (leitura)" }));
    await screen.findByRole("button", { name: "Medições" });
    expect(
      screen.queryByRole("button", { name: /Nova visita/i }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Medições" }));
    expect(await screen.findByText("Somente leitura")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Coletar" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Variáveis" }));
    await screen.findByText("Dor presente");
    expect(
      screen.queryByText(/disponível apenas em planejamento/i),
    ).not.toBeInTheDocument();
  });

  it("envia separadorCsv e formatoMultiEscolha no endpoint de exportação", async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
      if (url === "/api/estudos/7/exportar") {
        requests.push({
          url,
          method: init.method || "POST",
          body: init.body ? JSON.parse(String(init.body)) : undefined,
        });
        return new Response("codigo;visita\nDJ-001;Baseline", {
          headers: { "Content-Type": "text/csv" },
        });
      }
      const routes: Record<string, unknown> = {
        "/api/auth/me": { id: 1, isAdmin: true, canCreateStudy: false },
        "/api/estudos/7": study,
        "/api/estudos/7/permissoes": [],
        "/api/estudos/7/variaveis": [variable],
        "/api/estudos/7/tipos-visita": [{ id: 3, nome: "Baseline", ordem: 0 }],
      };
      return new Response(
        JSON.stringify({ success: true, data: routes[url] }),
        { headers: { "Content-Type": "application/json" } },
      );
    });
    requests = [];
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock"),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );

    storeSession(session);
    const user = userEvent.setup();
    mount("/estudos/7/exportacao");

    await user.click(await screen.findByLabelText(/CSV \(\.csv\)/i));
    await user.click(screen.getByLabelText(/Vírgula \(,\)/i));
    await user.click(screen.getByLabelText(/Colunas binárias/i));
    await user.click(screen.getByRole("button", { name: /Exportar CSV/i }));

    await waitFor(() =>
      expect(
        requests.find((r) => r.url === "/api/estudos/7/exportar")?.body,
      ).toEqual({
        formato: "csv",
        separadorCsv: ",",
        layout: "long",
        formatoMultiEscolha: "binario",
        incluirParticipantes: false,
        incluirGrupo: true,
        incluirVisitas: [],
        incluirVariaveis: [],
      }),
    );
  });

  it("permite inscrição pública em /recrutamento/:token sem autenticação", async () => {
    mockApi({
      "/api/public/recrutamento/tok123": {
        tokenPublico: "tok123",
        ativo: true,
        titulo: "Voluntários Dor no Joelho",
        descricao: "Participe da nossa pesquisa.",
        camposTriagem: [
          {
            id: "dor_meses",
            label: "Possui dor há mais de 3 meses?",
            tipo: "boolean",
            obrigatorio: true,
          },
        ],
      },
      "/api/public/recrutamento/tok123/inscricoes": { id: 55 },
    });
    mount("/recrutamento/tok123");
    const user = userEvent.setup();
    expect(
      await screen.findByRole("heading", {
        name: "Voluntários Dor no Joelho",
      }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Nome completo"), "Lucas Voluntário");
    await user.type(
      screen.getByLabelText("Data de nascimento"),
      "1995-05-10",
    );
    await user.selectOptions(
      screen.getByLabelText(/Possui dor há mais de 3 meses/i),
      "true",
    );
    await user.click(
      screen.getByLabelText(/Li e aceito o Termo de Consentimento/i),
    );
    await user.click(screen.getByRole("button", { name: /Enviar inscrição/i }));
    expect(
      await screen.findByRole("heading", { name: "Inscrição enviada!" }),
    ).toBeInTheDocument();
    expect(
      requests.find(
        (r) => r.url === "/api/public/recrutamento/tok123/inscricoes",
      )?.body,
    ).toEqual({
      nome: "Lucas Voluntário",
      telefone: null,
      email: null,
      sexo: "FEMININO",
      nascimento: "1995-05-10",
      aceiteTcle: true,
      respostasTriagem: { dor_meses: true },
    });
  });

  it("edita visita preservando tipo sem enviá-lo no PATCH", async () => {
    mockApi({ "/api/participacoes/99/visitas/9": visit });
    storeSession(session);
    mount("/estudos/7/participantes/visitas/42");
    const user = userEvent.setup();
    await screen.findByRole("button", { name: "Medições" });
    const buttons = screen.getAllByRole("button", { name: "Editar" });
    await user.click(buttons[buttons.length - 1]);
    await user.type(
      await screen.findByLabelText("Observações (opcional)"),
      "Retorno",
    );
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(
        requests.find(
          (r) =>
            r.method === "PATCH" && r.url === "/api/participacoes/99/visitas/9",
        )?.body,
      ).toEqual({ data: "2026-09-20", notes: "Retorno" }),
    );
  });
});
