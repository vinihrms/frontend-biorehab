import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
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

const studyPlanning = {
  id: 7,
  nome: "Estudo Biomecânica",
  sigla: "BIO",
  descricao: "Teste",
  status: "PLANEJAMENTO",
  estudoCego: true,
  cegamentoQuebradoEm: null,
  metaParticipantes: 40,
  createdAt: "2026-08-10T00:00:00Z",
};

const studyRunning = {
  ...studyPlanning,
  status: "EM_ANDAMENTO",
};

let calls: { url: string; method: string; body?: unknown }[];

function mockApi(overrides: Record<string, unknown> = {}) {
  calls = [];
  const routes: Record<string, unknown> = {
    "/api/auth/me": { id: 1, isAdmin: true, canCreateStudy: true },
    "/api/estudos": [studyPlanning],
    "/api/estudos/7": studyPlanning,
    "/api/estudos/7/permissoes": [],
    "/api/estudos/7/variaveis": [
      {
        id: 10,
        estudoId: 7,
        nome: "Massa Corporal",
        unidade: "kg",
        dataType: "numeric",
        options: null,
        ordem: 0,
      },
      {
        id: 11,
        estudoId: 7,
        nome: "Estatura",
        unidade: "m",
        dataType: "numeric",
        options: null,
        ordem: 1,
      },
    ],
    "/api/estudos/7/tipos-visita": [
      { id: 3, estudoId: 7, nome: "Baseline", descricao: "Inicial", ordem: 0 },
    ],
    "/api/estudos/7/variaveis/reordenar": { ok: true },
    "/api/estudos/7/variaveis/importar": {
      criadas: [{ id: 20, nome: "Força" }],
      ignoradas: ["Massa Corporal"],
    },
    "/api/catalogo/variaveis": [
      {
        id: 100,
        nome: "Força",
        unidade: "N",
        dataType: "numeric",
        options: null,
      },
    ],
    "/api/catalogo/tipos-visita": [
      { id: 200, nome: "Pós-intervenção", descricao: "Após 8 semanas" },
    ],
    ...overrides,
  };

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method || "GET";
      const body =
        init.body instanceof FormData
          ? init.body
          : init.body
            ? JSON.parse(String(init.body))
            : undefined;
      calls.push({ url, method, body });
      if (url in routes) {
        return new Response(
          JSON.stringify({ success: true, data: routes[url] }),
          { headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: { message: `Unexpected ${method} ${url}` },
        }),
        { status: 404 },
      );
    }),
  );
}

function mount(path: string) {
  storeSession(adminSession);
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

describe("funcionalidades v2 BioRehabLab", () => {
  it("reordena variáveis mesmo com estudo EM_ANDAMENTO", async () => {
    mockApi({ "/api/estudos/7": studyRunning });
    mount("/estudos/7/variaveis");
    const user = userEvent.setup();
    const downBtn = await screen.findByRole("button", {
      name: "Descer Massa Corporal",
    });
    await user.click(downBtn);
    await waitFor(() =>
      expect(
        calls.find(
          (c) =>
            c.method === "PATCH" &&
            c.url === "/api/estudos/7/variaveis/reordenar",
        )?.body,
      ).toEqual({
        itens: [
          { id: 11, ordem: 0 },
          { id: 10, ordem: 1 },
        ],
      }),
    );
  });

  it("cria variável calculada usando chips de fórmula e importa do catálogo exibindo resumo", async () => {
    mockApi();
    mount("/estudos/7/variaveis");
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Adicionar variável" }),
    );
    await user.type(screen.getByLabelText("Nome da variável"), "IMC");
    await user.type(screen.getByLabelText("Unidade (opcional)"), "kg/m²");
    await user.selectOptions(
      screen.getByLabelText("Tipo de dado"),
      "calculated",
    );
    await user.click(screen.getByRole("button", { name: "+ Massa Corporal" }));
    await user.click(screen.getByRole("button", { name: "/" }));
    await user.click(screen.getByRole("button", { name: "+ Estatura" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(
        calls.find(
          (c) => c.method === "POST" && c.url === "/api/estudos/7/variaveis",
        )?.body,
      ).toEqual({
        nome: "IMC",
        unidade: "kg/m²",
        dataType: "calculated",
        formula: "{v:10} / {v:11}",
        casasDecimais: 2,
      }),
    );

    await user.click(
      screen.getByRole("button", { name: /Importar variáveis/i }),
    );
    await user.click(await screen.findByLabelText("Selecionar Força"));
    await user.click(
      screen.getByRole("button", { name: "Importar selecionadas" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /1 variável\(is\) importada\(s\).*Massa Corporal/,
    );
  });

  it("executa wizard de importação de planilhas em 3 etapas com FormData", async () => {
    mockApi({
      "/api/estudos/7": studyRunning,
      "/api/estudos/7/importacao/analisar": {
        sessionId: "sess-1",
        abas: ["Dados", "Notas"],
        abaSelecionada: "Dados",
        colunas: ["Codigo", "Massa"],
        totalLinhas: 2,
        amostra: [{ Codigo: "BIO-001", Massa: 70 }],
        sugestoesMapeamento: [
          { coluna: "Codigo", destino: "participante_codigo" },
          { coluna: "Massa", destino: "variavel", variavelId: 10 },
        ],
      },
      "/api/estudos/7/importacao/validar": {
        linhasValidas: 2,
        linhasComErro: 0,
        participantesNovosEstimados: 1,
        visitasEstimadas: 2,
        medicoesEstimadas: 2,
        erros: [],
      },
      "/api/estudos/7/importacao/confirmar": { ok: true },
    });
    mount("/estudos/7/importacao");
    const user = userEvent.setup();

    const fileInput = await screen.findByLabelText(
      /Selecione o arquivo/i,
    );
    const csvFile = new File(["Codigo,Massa\nBIO-001,70"], "coleta.csv", {
      type: "text/csv",
    });
    await user.upload(fileInput, csvFile);
    await user.click(
      screen.getByRole("button", { name: /Analisar planilha/i }),
    );

    expect(
      await screen.findByRole("heading", { name: "Mapeamento de colunas" }),
    ).toBeInTheDocument();
    expect(
      calls.find((c) => c.url === "/api/estudos/7/importacao/analisar")?.body,
    ).toBeInstanceOf(FormData);

    await user.click(
      screen.getByRole("button", { name: /Validar planilha/i }),
    );
    expect(
      await screen.findByRole("heading", { name: /pré-validação/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Confirmar importação/i }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Importação concluída com sucesso!",
      }),
    ).toBeInTheDocument();
  });

  it("exibe opções avançadas de exportação sem aviso de protótipo e alerta de estudo cego", async () => {
    mockApi();
    mount("/estudos/7/exportacao");
    const user = userEvent.setup();

    expect(
      await screen.findByRole("button", { name: /Exportar Excel/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Protótipo:/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/estudo cego ainda não revelado/i),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText(/CSV \(\.csv\)/i));
    expect(screen.getByText(/Ponto e vírgula/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Exportar CSV/i }),
    ).toBeInTheDocument();
  });

  it("permite admin gerenciar Catálogo Oficial em /catalogo", async () => {
    mockApi();
    mount("/catalogo");
    const user = userEvent.setup();

    expect(
      await screen.findByRole("heading", { name: "Catálogo Oficial" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Força")).toBeInTheDocument();

    await user.click(
      screen.getByRole("tab", { name: "Tipos de Visita do Catálogo" }),
    );
    expect(await screen.findByText("Pós-intervenção")).toBeInTheDocument();
  });

  it("desabilita botão de conversão após converter candidato e quando já possui participanteId", async () => {
    mockApi({
      "/api/estudos/7": studyRunning,
      "/api/estudos/7/recrutamento": {
        id: 1,
        estudoId: 7,
        tokenPublico: "tok123",
        ativo: true,
        titulo: "Recrutamento",
        camposTriagem: [],
      },
      "/api/estudos/7/candidatos": [
        {
          id: 10,
          estudoId: 7,
          nome: "Maria Nova",
          telefone: null,
          email: "maria@example.com",
          sexo: "FEMININO",
          nascimento: "1992-03-15",
          status: "PENDENTE",
          createdAt: "2026-11-20T10:00:00Z",
        },
        {
          id: 11,
          estudoId: 7,
          nome: "João Já Convertido",
          telefone: null,
          email: null,
          sexo: "MASCULINO",
          nascimento: "1990-01-10",
          status: "APROVADO",
          participanteId: 55,
          createdAt: "2026-11-19T10:00:00Z",
        },
      ],
      "/api/estudos/7/candidatos/10/converter": {
        participante: { id: 56 },
        participacaoEstudo: { id: 88 },
      },
    });

    mount("/estudos/7/recrutamento");
    const user = userEvent.setup();

    const convertBtn = await screen.findByRole("button", {
      name: "Converter em participante",
    });
    const alreadyConvertedBtns = screen.getAllByRole("button", {
      name: "Já convertido",
    });
    expect(alreadyConvertedBtns).toHaveLength(1);
    expect(alreadyConvertedBtns[0]).toBeDisabled();

    await user.click(convertBtn);
    const confirmBtns = await screen.findAllByRole("button", {
      name: "Converter em participante",
    });
    await user.click(confirmBtns[confirmBtns.length - 1]);

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "POST" &&
            c.url === "/api/estudos/7/candidatos/10/converter",
        ),
      ).toBe(true),
    );

    await waitFor(() => {
      const disabledBtns = screen.getAllByRole("button", {
        name: "Já convertido",
      });
      expect(disabledBtns).toHaveLength(2);
      disabledBtns.forEach((btn) => expect(btn).toBeDisabled());
    });
    expect(
      screen.queryByRole("button", { name: "Converter em participante" }),
    ).not.toBeInTheDocument();
  });

  it("sugere cadastro já existente na conversão de candidato e envia participanteId ao vincular", async () => {
    mockApi({
      "/api/estudos/7": studyRunning,
      "/api/estudos/7/recrutamento": {
        id: 1,
        estudoId: 7,
        tokenPublico: "tok123",
        ativo: true,
        titulo: "Recrutamento",
        camposTriagem: [],
      },
      "/api/participantes": [
        {
          id: 88,
          nome: "João Silva Completo",
          telefone: "45999112233",
          sexo: "MASCULINO",
          nascimento: "1995-05-10",
        },
      ],
      "/api/estudos/7/candidatos": [
        {
          id: 12,
          estudoId: 7,
          nome: "João",
          telefone: "45999112233",
          email: null,
          sexo: "MASCULINO",
          nascimento: "1995-05-10",
          status: "PENDENTE",
          createdAt: "2026-11-20T10:00:00Z",
        },
      ],
      "/api/estudos/7/candidatos/12/converter": {
        candidato: { id: 12, participanteId: 88, status: "APROVADO" },
        participacao: { id: 300, codigo: "BIO-001" },
      },
    });

    mount("/estudos/7/recrutamento");
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Converter em participante" }),
    );

    expect(
      await screen.findByText(/Possível cadastro já existente encontrado/i),
    ).toBeInTheDocument();
    expect(screen.getByText("João Silva Completo")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Usar este cadastro/i }),
    );
    await user.click(
      screen.getByRole("button", { name: "Vincular participante existente" }),
    );

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "POST" &&
            c.url === "/api/estudos/7/candidatos/12/converter" &&
            (c.body as { participanteId?: number })?.participanteId === 88,
        ),
      ).toBe(true),
    );
  });
});
