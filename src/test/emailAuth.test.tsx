import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AuthProvider } from "../features/auth/Auth";
import { storeSession } from "../lib/api";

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

describe("Fluxos de E-mail — Redefinição de Senha, Código 6 Dígitos e Redirect Pós-Login", () => {
  afterEach(() => {
    storeSession(null);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("permite solicitar redefinição de senha a partir do link no login", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const method = init.method || "GET";
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ url, method, body });
        if (url === "/api/auth/esqueci-senha" && method === "POST") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                message:
                  "Se o e-mail estiver cadastrado e ativo, você receberá as instruções.",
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

    mount("/login");
    const user = userEvent.setup();

    await user.click(screen.getByRole("link", { name: "Esqueci minha senha" }));
    expect(
      await screen.findByRole("heading", { name: "Esqueci minha senha" }),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Endereço de email"),
      "prof@unioeste.br",
    );
    await user.click(
      screen.getByRole("button", { name: /Enviar link de redefinição/i }),
    );

    expect(
      await screen.findByRole("heading", { name: "Verifique seu e-mail" }),
    ).toBeInTheDocument();
    expect(calls).toContainEqual({
      url: "/api/auth/esqueci-senha",
      method: "POST",
      body: { email: "prof@unioeste.br" },
    });
  });

  it("valida token e redefine a senha em /redefinir-senha", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const method = init.method || "GET";
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ url, method, body });
        if (url.startsWith("/api/auth/redefinir-senha/validar")) {
          return new Response(
            JSON.stringify({ success: true, data: { valid: true } }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/auth/redefinir-senha" && method === "POST") {
          return new Response(
            JSON.stringify({ success: true, data: { reset: true } }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: {} }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const token = "a".repeat(64);
    mount(`/redefinir-senha?token=${token}`);
    const user = userEvent.setup();

    expect(
      await screen.findByRole("heading", { name: "Redefinir senha" }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("Nova senha"), "novaSenha123");
    await user.type(
      screen.getByLabelText("Confirmar nova senha"),
      "novaSenha123",
    );
    await user.click(
      screen.getByRole("button", { name: /Salvar nova senha/i }),
    );

    expect(
      await screen.findByRole("heading", { name: "Senha redefinida!" }),
    ).toBeInTheDocument();
    expect(calls).toContainEqual({
      url: "/api/auth/redefinir-senha",
      method: "POST",
      body: { token, password: "novaSenha123" },
    });
  });

  it("cadastro em 2 etapas redireciona para /verificar-email e valida código de 6 dígitos", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const method = init.method || "GET";
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ url, method, body });
        if (url === "/api/auth/cadastro" && method === "POST") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                id: 50,
                email: "aluno@unioeste.br",
                requiresEmailVerification: true,
              },
            }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/auth/verificar-email" && method === "POST") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                verified: true,
                alreadyVerified: false,
                awaitingAdminApproval: true,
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

    mount("/cadastro");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Nome completo"), "Aluno Novo");
    await user.type(
      screen.getByLabelText("Endereço de email"),
      "aluno@unioeste.br",
    );
    await user.type(screen.getByLabelText("Registro acadêmico (RA)"), "123456");
    await user.type(screen.getByLabelText("Senha"), "Senha123");
    await user.click(screen.getByRole("button", { name: /Criar conta/i }));

    expect(
      await screen.findByRole("heading", { name: "Confirme seu e-mail" }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("Código de 6 dígitos"), "482910");
    await user.click(screen.getByRole("button", { name: /Confirmar código/i }));

    expect(
      await screen.findByRole("heading", { name: "E-mail confirmado!" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/encaminhada para aprovação de um administrador/i),
    ).toBeInTheDocument();

    expect(calls).toContainEqual({
      url: "/api/auth/verificar-email",
      method: "POST",
      body: { email: "aluno@unioeste.br", codigo: "482910" },
    });
  });

  it("preserva link de destino vindo de e-mail (/estudos/7) após login quando deslogado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const method = init.method || "GET";
        if (url === "/api/auth/login" && method === "POST") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                token: "tok-123",
                user: {
                  id: 9,
                  nome: "Coletora Ana",
                  email: "ana@unioeste.br",
                  ra: "222222",
                  isAdmin: false,
                  canCreateStudy: false,
                },
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/auth/me") {
          return new Response(
            JSON.stringify({
              success: true,
              data: { id: 9, isAdmin: false, canCreateStudy: false },
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "/api/estudos/7") {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                id: 7,
                nome: "Estudo Biomecânica",
                sigla: "EB26",
                descricao: "Estudo destino do link de e-mail",
                metaParticipantes: 20,
                status: "EM_ANDAMENTO",
                estudoCego: false,
                meuPapel: "collector",
                createdAt: "2026-10-01T00:00:00Z",
                updatedAt: "2026-12-01T00:00:00Z",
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

    expect(
      await screen.findByRole("heading", { name: "Bem-vindo de volta" }),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Endereço de email"),
      "ana@unioeste.br",
    );
    await user.type(screen.getByLabelText("Senha"), "Senha123");
    await user.click(screen.getByRole("button", { name: /Entrar/i }));

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Estudo Biomecânica" }),
      ).toBeInTheDocument(),
    );
  });
});
