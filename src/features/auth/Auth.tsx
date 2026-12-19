import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { LoaderCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Brand,
  ErrorNotice,
  SchemaForm,
  UnioesteLogo,
} from "../../components/ui";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../../domain/schemas";
import type { Session } from "../../domain/types";
import {
  ApiError,
  notifyServerLogout,
  readSession,
  request,
  storeSession,
  UNAUTHORIZED_EVENT,
} from "../../lib/api";

const Context = createContext<{
  session: Session | null;
  loading: boolean;
  error: unknown;
  login: (s: Session) => void;
  logout: () => void;
  retry: () => void;
}>(null!);
export const useAuth = () => useContext(Context);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession);
  const [loading, setLoading] = useState(!!session);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const client = useQueryClient();
  const clearLocalSession = () => {
    storeSession(null);
    setSession(null);
    setLoading(false);
    setError(null);
    void client.cancelQueries();
    client.clear();
  };
  const logout = () => {
    const activeToken = readSession()?.token;
    clearLocalSession();
    void notifyServerLogout(activeToken);
  };
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, clearLocalSession);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, clearLocalSession);
  });
  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    request<{ id: number; isAdmin: boolean; canCreateStudy?: boolean }>(
      "/auth/me",
      {
        signal: controller.signal,
      },
    )
      .then((me) => {
        if (me.id !== session.user.id) {
          logout();
          return;
        }
        const nextCanCreate = Boolean(me.canCreateStudy);
        if (
          me.isAdmin !== session.user.isAdmin ||
          nextCanCreate !== Boolean(session.user.canCreateStudy)
        ) {
          const next = {
            ...session,
            user: {
              ...session.user,
              isAdmin: me.isAdmin,
              canCreateStudy: nextCanCreate,
            },
          };
          storeSession(next);
          setSession(next);
        }
        setLoading(false);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) clearLocalSession();
        else {
          setError(e);
          setLoading(false);
        }
      });
    return () => controller.abort();
    // A session is revalidated when its token changes, not on every user-field update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, attempt]);
  return (
    <Context.Provider
      value={{
        session,
        loading,
        error,
        login: (s) => {
          const normalized = {
            ...s,
            user: {
              ...s.user,
              canCreateStudy: Boolean(s.user.canCreateStudy),
            },
          };
          client.clear();
          storeSession(normalized);
          setSession(normalized);
        },
        logout,
        retry: () => setAttempt((v) => v + 1),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function Protected() {
  const auth = useAuth();
  const location = useLocation();
  if (!auth.session)
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  if (auth.loading)
    return (
      <div className="loading" role="status">
        Validando sua sessão…
      </div>
    );
  if (auth.error)
    return (
      <div className="standalone">
        <ErrorNotice error={auth.error} />
        <button className="btn" onClick={auth.retry}>
          Tentar novamente
        </button>
        <button className="btn secondary" onClick={auth.logout}>
          Voltar ao login
        </button>
      </div>
    );
  return <Outlet />;
}
export function AuthPage({ register = false }: { register?: boolean }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [created, setCreated] = useState(false);
  const rawFrom = (location.state as { from?: unknown } | null)?.from;
  const safeFrom =
    typeof rawFrom === "string" &&
    rawFrom.startsWith("/") &&
    !rawFrom.startsWith("//")
      ? rawFrom
      : "/";
  if (auth.session) return <Navigate to={safeFrom} replace />;
  const fields = [
    ...(register
      ? [
          {
            name: "nome",
            label: "Nome completo",
            placeholder: "Nome Sobrenome",
            autoComplete: "name",
          },
        ]
      : []),
    {
      name: "email",
      label: "Endereço de email",
      type: "email",
      placeholder: "nome@unioeste.br",
      autoComplete: "email",
    },
    ...(register
      ? [
          {
            name: "ra",
            label: "Registro acadêmico (RA)",
            placeholder: "123456",
          },
        ]
      : []),
    {
      name: "password",
      label: "Senha",
      type: "password",
      autoComplete: register ? "new-password" : "current-password",
      help: register ? "Use pelo menos 8 caracteres, com letras e números." : "",
    },
  ];
  return (
    <div className="auth-background">
      <div className="auth-card">
        <div className="auth-brand-header">
          <Brand showSubtitle />
          <UnioesteLogo className="auth-unioeste-logo" />
        </div>
        {created ? (
          <>
            <div className="success-mark">✓</div>
            <h1>Cadastro recebido</h1>
            <p className="muted my-5">
              Sua conta aguarda aprovação de um administrador. Assim que for
              aprovada, você poderá entrar com seu email e senha.
            </p>
            <Link className="btn" to="/login">
              Voltar ao login
            </Link>
          </>
        ) : (
          <>
            <p className="eyebrow mt-8">PESQUISA EM MOVIMENTO</p>
            <h1>{register ? "Crie sua conta" : "Bem-vindo de volta"}</h1>
            <p className="muted mb-7">
              {register
                ? "Faça parte da sua equipe de pesquisa."
                : "Acesse seus estudos e continue suas coletas."}
            </p>
            <SchemaForm
              key={String(register)}
              schema={register ? registerSchema : loginSchema}
              fields={fields}
              submitLabel={register ? "Criar conta" : "Entrar"}
              onSubmit={async (values) => {
                if (register) {
                  const res = await request<{
                    id: number;
                    email?: string;
                    requiresEmailVerification?: boolean;
                  }>("/auth/cadastro", {
                    method: "POST",
                    body: values,
                    public: true,
                  });
                  if (res?.requiresEmailVerification) {
                    const targetEmail = String(res.email || values.email || "");
                    navigate(
                      `/verificar-email?email=${encodeURIComponent(targetEmail)}`,
                      {
                        replace: true,
                        state: {
                          email: targetEmail,
                          justRegistered: true,
                        },
                      },
                    );
                    return;
                  }
                  setCreated(true);
                } else {
                  try {
                    const s = await request<Session>("/auth/login", {
                      method: "POST",
                      body: values,
                      public: true,
                    });
                    auth.login(s);
                    navigate(safeFrom, { replace: true });
                  } catch (e) {
                    if (e instanceof ApiError && e.code === "EMAIL_NOT_VERIFIED") {
                      const targetEmail = String(values.email || "");
                      navigate(
                        `/verificar-email?email=${encodeURIComponent(targetEmail)}`,
                        {
                          state: {
                            email: targetEmail,
                            fromLogin: true,
                          },
                        },
                      );
                      return;
                    }
                    throw e;
                  }
                }
              }}
            />
            {!register && (
              <p className="auth-switch mt-4">
                <Link to="/esqueci-senha">Esqueci minha senha</Link>
              </p>
            )}
            <p className="auth-switch">
              {register ? "Já tem uma conta?" : "Ainda não tem uma conta?"}{" "}
              <Link to={register ? "/login" : "/cadastro"}>
                {register ? "Fazer login" : "Criar conta"}
              </Link>
            </p>
          </>
        )}
        <p className="auth-footer">
          UNIOESTE · BIOREHAB LAB · COLETA E GESTÃO CIENTÍFICA
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  return (
    <div className="auth-background">
      <div className="auth-card">
        <div className="auth-brand-header">
          <Brand showSubtitle />
          <UnioesteLogo className="auth-unioeste-logo" />
        </div>
        {sentMessage ? (
          <>
            <div className="success-mark">✓</div>
            <h1>Verifique seu e-mail</h1>
            <p className="muted my-5">{sentMessage}</p>
            <p className="notice">
              <span>
                Usa e-mail <strong>@unioeste.br</strong>? Caso não apareça na
                caixa de entrada ou no Lixo Eletrônico, verifique a{" "}
                <a
                  href="https://security.microsoft.com/quarantine"
                  target="_blank"
                  rel="noreferrer"
                  className="text-link"
                >
                  Quarentena da Microsoft
                </a>{" "}
                e clique em <strong>Liberar</strong>.
              </span>
            </p>
            <Link className="btn" to="/login">
              Voltar ao login
            </Link>
          </>
        ) : (
          <>
            <p className="eyebrow mt-8">RECUPERAÇÃO DE ACESSO</p>
            <h1>Esqueci minha senha</h1>
            <p className="muted mb-7">
              Informe o e-mail da sua conta para receber um link de redefinição
              de senha (válido por 30 minutos).
            </p>
            <SchemaForm
              schema={forgotPasswordSchema}
              fields={[
                {
                  name: "email",
                  label: "Endereço de email",
                  type: "email",
                  placeholder: "nome@unioeste.br",
                  autoComplete: "email",
                },
              ]}
              submitLabel="Enviar link de redefinição"
              onSubmit={async (values) => {
                const res = await request<{ message?: string }>(
                  "/auth/esqueci-senha",
                  {
                    method: "POST",
                    body: values,
                    public: true,
                  },
                );
                setSentMessage(
                  res?.message ||
                    "Se o e-mail estiver cadastrado e ativo, enviaremos as instruções para redefinir sua senha.",
                );
              }}
            />
            <p className="auth-switch">
              Lembrou a senha? <Link to="/login">Voltar ao login</Link>
            </p>
          </>
        )}
        <p className="auth-footer">
          UNIOESTE · BIOREHAB LAB · COLETA E GESTÃO CIENTÍFICA
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get("token") || "").trim();
  const [status, setStatus] = useState<"checking" | "valid" | "invalid" | "done">(
    token ? "checking" : "invalid",
  );

  useEffect(() => {
    if (!token) {
      setStatus("invalid");
      return;
    }
    const controller = new AbortController();
    setStatus("checking");
    request<{ valid: boolean }>(
      `/auth/redefinir-senha/validar?token=${encodeURIComponent(token)}`,
      { public: true, signal: controller.signal },
    )
      .then((res) => {
        setStatus(res?.valid ? "valid" : "invalid");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("invalid");
      });
    return () => controller.abort();
  }, [token]);

  return (
    <div className="auth-background">
      <div className="auth-card">
        <div className="auth-brand-header">
          <Brand showSubtitle />
          <UnioesteLogo className="auth-unioeste-logo" />
        </div>
        {status === "checking" ? (
          <div className="loading" role="status">
            <LoaderCircle className="animate-spin" /> Validando link de
            redefinição…
          </div>
        ) : status === "invalid" ? (
          <>
            <p className="eyebrow mt-8">LINK INVÁLIDO OU EXPIRADO</p>
            <h1>Não foi possível validar o link</h1>
            <p className="muted my-5">
              Este link de redefinição de senha expirou ou já foi utilizado.
              Solicite um novo link para continuar.
            </p>
            <div className="actions">
              <Link className="btn" to="/esqueci-senha">
                Solicitar novo link
              </Link>
              <Link className="btn secondary" to="/login">
                Voltar ao login
              </Link>
            </div>
          </>
        ) : status === "done" ? (
          <>
            <div className="success-mark">✓</div>
            <h1>Senha redefinida!</h1>
            <p className="muted my-5">
              Sua nova senha foi salva com sucesso e sessões anteriores foram
              encerradas por segurança.
            </p>
            <Link className="btn" to="/login">
              Ir para o login
            </Link>
          </>
        ) : (
          <>
            <p className="eyebrow mt-8">NOVA SENHA</p>
            <h1>Redefinir senha</h1>
            <p className="muted mb-7">
              Escolha uma nova senha para acessar sua conta no BioRehab Lab.
            </p>
            <SchemaForm
              schema={resetPasswordSchema}
              fields={[
                {
                  name: "password",
                  label: "Nova senha",
                  type: "password",
                  autoComplete: "new-password",
                  help: "Use pelo menos 8 caracteres, com letras e números.",
                },
                {
                  name: "confirmPassword",
                  label: "Confirmar nova senha",
                  type: "password",
                  autoComplete: "new-password",
                },
              ]}
              submitLabel="Salvar nova senha"
              onSubmit={async (values) => {
                await request("/auth/redefinir-senha", {
                  method: "POST",
                  body: { token, password: values.password },
                  public: true,
                });
                setStatus("done");
              }}
            />
          </>
        )}
        <p className="auth-footer">
          UNIOESTE · BIOREHAB LAB · COLETA E GESTÃO CIENTÍFICA
        </p>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const state = (location.state as {
    email?: string;
    justRegistered?: boolean;
    fromLogin?: boolean;
  } | null) ?? {};
  const initialEmail = (
    searchParams.get("email") ||
    state.email ||
    ""
  ).trim();

  const [emailInput, setEmailInput] = useState(initialEmail);
  const [verified, setVerified] = useState(false);
  const [awaitingAdmin, setAwaitingAdmin] = useState(true);
  const [resendCooldown, setResendCooldown] = useState(
    state.justRegistered ? 60 : 0,
  );
  const [resendPending, setResendPending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resendError, setResendError] = useState<unknown>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const handleResend = async () => {
    const target = emailInput.trim();
    if (!target) {
      setResendError(new Error("Informe seu e-mail para reenviar o código."));
      return;
    }
    setResendPending(true);
    setResendError(null);
    setResendNotice(null);
    try {
      const res = await request<{ cooldownSeconds?: number }>(
        "/auth/reenviar-verificacao",
        {
          method: "POST",
          body: { email: target },
          public: true,
        },
      );
      setResendNotice(
        "Novo código de 6 dígitos enviado! Confira sua caixa de entrada e spam.",
      );
      setResendCooldown(res?.cooldownSeconds ?? 60);
    } catch (e) {
      setResendError(e);
    } finally {
      setResendPending(false);
    }
  };

  return (
    <div className="auth-background">
      <div className="auth-card">
        <div className="auth-brand-header">
          <Brand showSubtitle />
          <UnioesteLogo className="auth-unioeste-logo" />
        </div>
        {verified ? (
          <>
            <div className="success-mark">✓</div>
            <h1>E-mail confirmado!</h1>
            <p className="muted my-5">
              {awaitingAdmin
                ? "Seu endereço de e-mail foi validado com sucesso. Agora sua conta foi encaminhada para aprovação de um administrador — você receberá um e-mail assim que o acesso for liberado."
                : "Seu endereço de e-mail já está confirmado e sua conta está ativa."}
            </p>
            <Link className="btn" to="/login">
              Voltar ao login
            </Link>
          </>
        ) : (
          <>
            <p className="eyebrow mt-8">VERIFICAÇÃO EM 2 ETAPAS</p>
            <h1>Confirme seu e-mail</h1>
            <p className="muted mb-5">
              {state.fromLogin
                ? "Sua conta ainda precisa confirmar o endereço de e-mail antes da liberação. Digite o código de 6 dígitos recebido ou solicite um novo código."
                : "Enviamos um código de 6 dígitos para o seu e-mail. Após confirmar, sua solicitação seguirá para aprovação de um administrador."}
            </p>
            <p className="notice">
              <span>
                Usa e-mail <strong>@unioeste.br</strong>? Caso não encontre na
                caixa de entrada ou no Lixo Eletrônico, confira a{" "}
                <a
                  href="https://security.microsoft.com/quarantine"
                  target="_blank"
                  rel="noreferrer"
                  className="text-link"
                >
                  Quarentena da Microsoft
                </a>{" "}
                e libere a mensagem do BioRehab Lab.
              </span>
            </p>
            <SchemaForm
              schema={verifyEmailSchema}
              initial={{ email: initialEmail, codigo: "" }}
              fields={[
                {
                  name: "email",
                  label: "Endereço de email",
                  type: "email",
                  placeholder: "nome@unioeste.br",
                  autoComplete: "email",
                },
                {
                  name: "codigo",
                  label: "Código de 6 dígitos",
                  placeholder: "000000",
                  help: "Válido por 15 minutos (máximo de 5 tentativas).",
                },
              ]}
              submitLabel="Confirmar código"
              onSubmit={async (values) => {
                setEmailInput(String(values.email || ""));
                const res = await request<{
                  verified: boolean;
                  awaitingAdminApproval?: boolean;
                }>("/auth/verificar-email", {
                  method: "POST",
                  body: {
                    email: String(values.email || "").trim(),
                    codigo: String(values.codigo || "").trim(),
                  },
                  public: true,
                });
                setAwaitingAdmin(res?.awaitingAdminApproval !== false);
                setVerified(true);
              }}
            />
            {resendNotice && (
              <p className="notice success" role="status">
                {resendNotice}
              </p>
            )}
            <ErrorNotice error={resendError} />
            <div className="auth-switch">
              Não recebeu o código?{" "}
              <button
                type="button"
                className="text-link"
                disabled={resendPending || resendCooldown > 0}
                onClick={handleResend}
              >
                {resendPending
                  ? "Reenviando…"
                  : resendCooldown > 0
                    ? `Reenviar em ${resendCooldown}s`
                    : "Reenviar código"}
              </button>
            </div>
            <p className="auth-switch">
              <Link to="/login">Voltar ao login</Link>
            </p>
          </>
        )}
        <p className="auth-footer">
          UNIOESTE · BIOREHAB LAB · COLETA E GESTÃO CIENTÍFICA
        </p>
      </div>
    </div>
  );
}
