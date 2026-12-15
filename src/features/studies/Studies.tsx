import { useId, useState } from "react";
import {
  Link,
  useNavigate,
  useOutletContext,
  useParams,
  NavLink,
  Outlet,
} from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Info,
  Layers,
  LoaderCircle,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
} from "lucide-react";
import {
  Badge,
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  PageTitle,
  QueryState,
  UnioesteLogo,
} from "../../components/ui";
import { useResource, useWrite } from "../../lib/query";
import { ApiError, request } from "../../lib/api";
import { useAuth } from "../auth/Auth";
import { DashboardSection } from "./DashboardSection";
import { studySchema } from "../../domain/schemas";
import {
  active,
  formatDate,
  roleLabels,
  statusLabels,
  type Participation,
  type Permission,
  type Role,
  type Status,
  type Study,
  type Variable,
  type VisitType,
} from "../../domain/types";

interface StudyFormValues {
  nome: string;
  sigla: string;
  caae: string;
  descricao: string;
  metaParticipantes: string;
  estudoCego: boolean;
}

const ALLOWED_STATUS_TRANSITIONS: Record<Status, Status[]> = {
  PLANEJAMENTO: ["EM_ANDAMENTO", "ARQUIVADO"],
  EM_ANDAMENTO: ["COLETA_ENCERRADA"],
  COLETA_ENCERRADA: ["ARQUIVADO"],
  ARQUIVADO: [],
};

export function StudyForm({
  study,
  onDone,
}: {
  study?: Study;
  onDone: () => void;
}) {
  const id = useId();
  const mutation = useWrite();
  const [error, setFailure] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<StudyFormValues>({
    resolver: zodResolver(studySchema) as never,
    defaultValues: study
      ? {
          nome: study.nome,
          sigla: study.sigla,
          caae: study.caae || "",
          descricao: study.descricao || "",
          metaParticipantes: String(study.metaParticipantes ?? ""),
          estudoCego: Boolean(study.estudoCego),
        }
      : {
          nome: "",
          sigla: "",
          caae: "",
          descricao: "",
          metaParticipantes: "",
          estudoCego: false,
        },
  });

  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (v) => {
        setFailure(null);
        try {
          await mutation.mutateAsync({
            path: study ? `/estudos/${study.id}` : "/estudos",
            method: study ? "PATCH" : "POST",
            body: {
              nome: v.nome,
              sigla: v.sigla,
              ...(v.caae.trim() !== ""
                ? { caae: v.caae.trim() }
                : study
                  ? { caae: null }
                  : {}),
              descricao: v.descricao,
              metaParticipantes:
                v.metaParticipantes === ""
                  ? undefined
                  : Number(v.metaParticipantes),
              estudoCego: Boolean(v.estudoCego),
            },
          });
          onDone();
        } catch (e) {
          setFailure(e);
          if (e instanceof ApiError) {
            e.details?.forEach((d) => {
              if (
                [
                  "nome",
                  "sigla",
                  "caae",
                  "descricao",
                  "metaParticipantes",
                  "estudoCego",
                ].includes(d.field)
              ) {
                setError(d.field as keyof StudyFormValues, {
                  message: d.message,
                });
              }
            });
          }
        }
      })}
    >
      <div className="form-fields">
        <div className="field">
          <label htmlFor={`${id}-nome`}>Nome do estudo</label>
          <input
            id={`${id}-nome`}
            placeholder="Ex.: Dor no joelho"
            disabled={isSubmitting}
            aria-invalid={!!errors.nome}
            {...register("nome")}
          />
          <span className={errors.nome ? "field-error" : "field-help"}>
            {errors.nome?.message || ""}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`${id}-sigla`}>Sigla</label>
          <input
            id={`${id}-sigla`}
            placeholder="Ex.: DJ1"
            disabled={isSubmitting}
            aria-invalid={!!errors.sigla}
            {...register("sigla")}
          />
          <span className={errors.sigla ? "field-error" : "field-help"}>
            {errors.sigla?.message || "Até 10 caracteres, sem hífen."}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`${id}-caae`}>CAAE / Registro CEP (opcional)</label>
          <input
            id={`${id}-caae`}
            placeholder="Ex.: 12345678.9.0000.0107"
            disabled={isSubmitting}
            aria-invalid={!!errors.caae}
            {...register("caae")}
          />
          <span className={errors.caae ? "field-error" : "field-help"}>
            {errors.caae?.message ||
              "Número do protocolo na Plataforma Brasil / Comitê de Ética."}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`${id}-descricao`}>Descrição</label>
          <textarea
            id={`${id}-descricao`}
            rows={3}
            disabled={isSubmitting}
            aria-invalid={!!errors.descricao}
            {...register("descricao")}
          />
          <span className={errors.descricao ? "field-error" : "field-help"}>
            {errors.descricao?.message || ""}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`${id}-meta`}>Meta de participantes (opcional)</label>
          <input
            id={`${id}-meta`}
            type="number"
            disabled={isSubmitting}
            aria-invalid={!!errors.metaParticipantes}
            {...register("metaParticipantes")}
          />
          <span
            className={errors.metaParticipantes ? "field-error" : "field-help"}
          >
            {errors.metaParticipantes?.message ||
              "Quantidade de participantes esperada."}
          </span>
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            disabled={isSubmitting}
            {...register("estudoCego")}
          />
          <span>
            <strong>Estudo aleatorizado / cego</strong> — protege as alocações
            de grupo e sessões de intervenção até a revelação oficial.
          </span>
        </label>
      </div>

      <ErrorNotice error={error} />
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={isSubmitting}
          onClick={onDone}
        >
          Cancelar
        </button>
        <button className="btn" disabled={isSubmitting}>
          {isSubmitting ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : null}
          {study ? "Salvar alterações" : "Criar estudo"}
          {!isSubmitting && <ArrowRight size={16} />}
        </button>
      </div>
    </form>
  );
}

function StudyCard({ study }: { study: Study }) {
  const summary = study.resumo;
  const progressPct =
    summary && study.metaParticipantes
      ? Math.min(
          100,
          Math.round(
            (summary.participacoesAtivas / study.metaParticipantes) * 100,
          ),
        )
      : null;

  return (
    <article className="study-card">
      <div className="flex justify-between items-center gap-3">
        <span className="study-symbol">
          <BookOpen size={23} />
        </span>
        <div className="actions">
          {study.meuPapel && (
            <span className="badge badge-role">
              {roleLabels[study.meuPapel]}
            </span>
          )}
          {study.estudoCego && (
            <span
              className={`badge ${study.cegamentoQuebradoEm ? "badge-info" : "badge-warn"}`}
            >
              <EyeOff size={12} />
              {study.cegamentoQuebradoEm ? "Revelado" : "Cego"}
            </span>
          )}
          <Badge status={study.status} />
        </div>
      </div>
      <p className="eyebrow mt-6">{study.sigla}</p>
      <h2 className="mt-2">{study.nome}</h2>
      <p className="study-description">
        {study.descricao || "Este estudo ainda não possui descrição."}
      </p>
      {summary && summary.candidatosPendentes > 0 && (
        <Link
          to={`/estudos/${study.id}/recrutamento`}
          className="study-pending-link"
        >
          <UserPlus size={13} />
          {summary.candidatosPendentes === 1
            ? "1 candidato pendente"
            : `${summary.candidatosPendentes} candidatos pendentes`}
        </Link>
      )}
      {summary && study.metaParticipantes ? (
        <div className="study-progress">
          <div className="study-progress-header">
            <span>Participantes</span>
            <strong>
              {summary.participacoesAtivas} / {study.metaParticipantes} ·{" "}
              {progressPct}%
            </strong>
          </div>
          <progress
            max={study.metaParticipantes}
            value={summary.participacoesAtivas}
            aria-label={`Progresso de participantes de ${study.nome}`}
          />
        </div>
      ) : null}
      <div className="study-counts">
        <span>
          <SlidersHorizontal size={15} />
          {active(study.variaveis).length} variáveis
        </span>
        <span>
          <CalendarDays size={15} />
          {active(study.tipoVisitas).length} tipos de visita
        </span>
        {summary && !study.metaParticipantes && (
          <span>
            <Users size={15} />
            {summary.participacoesAtivas} participantes
          </span>
        )}
        {summary && (
          <span>
            <FileSpreadsheet size={15} />
            {summary.visitasAtivas} visitas
          </span>
        )}
      </div>
      <div className="card-bottom">
        <span className="muted text-xs">
          {summary?.ultimaVisitaEm
            ? `Última coleta em ${formatDate(summary.ultimaVisitaEm)}`
            : `Criado em ${formatDate(study.createdAt)}`}
        </span>
        <Link to={`/estudos/${study.id}`} className="text-link">
          Detalhes <ArrowUpRight size={17} />
        </Link>
      </div>
    </article>
  );
}

export function StudiesPage({
  dashboard = false,
  exporting = false,
}: {
  dashboard?: boolean;
  exporting?: boolean;
}) {
  const { session } = useAuth();
  const [trash, setTrash] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [create, setCreate] = useState(false);
  const canCreate = Boolean(
    session?.user.isAdmin || session?.user.canCreateStudy,
  );
  const query = useResource<Study[]>(`/estudos${trash ? "/excluidos" : ""}`);
  const studies = query.data || [];
  const rows = studies.filter(
    (s) =>
      `${s.nome} ${s.sigla}`.toLowerCase().includes(search.toLowerCase()) &&
      (!filter || s.status === filter),
  );
  return (
    <>
      <PageTitle
        title={
          dashboard ? "Visão geral" : exporting ? "Exportações" : "Estudos"
        }
        description={
          dashboard
            ? `Olá, ${session?.user.nome.split(" ")[0] || "pesquisador"}. Vamos continuar sua pesquisa?`
            : exporting
              ? "Selecione um estudo para preparar seus dados para análise."
              : "Acompanhe suas pesquisas, da preparação à coleta."
        }
        actions={
          !exporting &&
          canCreate && (
            <button className="btn" onClick={() => setCreate(true)}>
              <Plus size={18} />
              Criar estudo
            </button>
          )
        }
      />
      <QueryState query={query}>
        {dashboard && (
          <>
            <section className="welcome-banner">
              <div>
                <p className="eyebrow">
                  UNIOESTE · BIOREHAB LAB · CONHECIMENTO QUE TRANSFORMA
                </p>
                <h2>
                  Da primeira pergunta
                  <br />à próxima descoberta.
                </h2>
                <p>Seus estudos, participantes e coletas em um só lugar.</p>
              </div>
              <div className="banner-logo-card">
                <UnioesteLogo className="banner-unioeste-logo" />
              </div>
            </section>
            <DashboardSection studies={studies} />
          </>
        )}
        <div className="section-heading">
          <h2>
            {dashboard
              ? "Seus estudos"
              : trash
                ? "Estudos excluídos"
                : "Todas as pesquisas"}{" "}
            <span className="count">{rows.length}</span>
          </h2>
          {!dashboard && !exporting && (
            <button className="btn secondary" onClick={() => setTrash(!trash)}>
              {trash ? "Ver ativos" : "Excluídos"}
            </button>
          )}
        </div>
        <div className="filter-row">
          <div className="searchbox">
            <Search size={18} />
            <input
              aria-label="Buscar estudos"
              placeholder="Buscar por nome ou sigla…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="Filtrar por status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Todos os status</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {rows.length === 0 ? (
          <Empty
            title={
              trash
                ? "Nenhum estudo excluído"
                : search || filter
                  ? "Nenhum estudo corresponde à busca"
                  : "Seu próximo estudo começa aqui"
            }
          >
            {trash
              ? "Estudos excluídos que você gerencia aparecerão aqui."
              : canCreate
                ? "Crie um estudo para definir variáveis e iniciar a coleta."
                : "Os estudos compartilhados com você aparecerão aqui."}
          </Empty>
        ) : (
          <div className="cards-grid">
            {rows.map((s) =>
              trash ? (
                <article className="study-card" key={s.id}>
                  <h2>{s.nome}</h2>
                  <p className="muted mb-4">
                    {s.sigla} · Excluído em {formatDate(s.deletedAt)}
                  </p>
                  <ConfirmAction
                    path={`/estudos/${s.id}/restaurar`}
                    method="PATCH"
                    label="Restaurar"
                    description="Este estudo voltará à lista de ativos."
                  />
                </article>
              ) : exporting ? (
                <article className="study-card" key={s.id}>
                  <Badge status={s.status} />
                  <h2 className="my-4">{s.nome}</h2>
                  <Link className="btn" to={`/estudos/${s.id}/exportacao`}>
                    Preparar exportação <ArrowUpRight size={16} />
                  </Link>
                </article>
              ) : (
                <StudyCard key={s.id} study={s} />
              ),
            )}
          </div>
        )}
      </QueryState>
      {create && (
        <Modal title="Criar estudo" onClose={() => setCreate(false)}>
          <StudyForm onDone={() => setCreate(false)} />
        </Modal>
      )}
    </>
  );
}


export interface StudyContext {
  study: Study;
  myRole: Role | null;
  manage: boolean;
  canLink: boolean;
  canCollect: boolean;
  isInterventionist: boolean;
  canReveal: boolean;
  permissions?: Permission[];
  collecting: boolean;
  planning: boolean;
}

export const useStudy = () => useOutletContext<StudyContext>();

export function StudyLayout() {
  const { studyId } = useParams();
  const id = Number(studyId);
  const valid = Number.isSafeInteger(id) && id > 0;
  const { session } = useAuth();
  const navigate = useNavigate();
  const query = useResource<Study>(`/estudos/${id}`, valid);
  const [edit, setEdit] = useState(false);
  const [status, setStatus] = useState(false);
  const [nextStatus, setNextStatus] = useState<Status>("PLANEJAMENTO");
  const write = useWrite();
  const isAdmin = !!session?.user.isAdmin;
  const roleFromStudy: Role | null =
    query.data?.meuPapel ??
    query.data?.permissoes?.find((p) => p.usuarioId === session?.user.id)
      ?.papel ??
    null;

  const canFetchPermissions =
    valid &&
    !!query.data &&
    (isAdmin ||
      roleFromStudy === "owner" ||
      roleFromStudy === "study_admin" ||
      roleFromStudy === null);

  const permissions = useQuery({
    queryKey: ["api", `/estudos/${id}/permissoes`],
    enabled: canFetchPermissions,
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await request<Permission[]>(`/estudos/${id}/permissoes`, {
          signal,
        });
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
  });

  const myRole: Role | null =
    permissions.data?.find((p) => p.usuarioId === session?.user.id)?.papel ??
    roleFromStudy;

  const manage = isAdmin || myRole === "owner" || myRole === "study_admin";
  const canLink =
    manage || myRole === "collector" || myRole === "interventionist";
  const canCollect = manage || myRole === "collector";
  const isInterventionist = myRole === "interventionist";
  const canReveal = isAdmin || myRole === "owner";

  const isBlindedActive = Boolean(
    query.data?.estudoCego && !query.data?.cegamentoQuebradoEm,
  );
  const showInterventionsTab =
    !isBlindedActive ||
    isInterventionist ||
    canReveal ||
    (manage && query.data?.status === "PLANEJAMENTO");

  if (!valid) return <Empty title="Estudo inválido" />;

  const studyNavGroups = [
    {
      title: "Visão & Coleta",
      items: [
        { path: "", label: "Informações", icon: Info },
        { path: "participantes", label: "Participantes", icon: Users },
        { path: "acompanhamento", label: "Acompanhamento", icon: CalendarClock },
        { path: "recrutamento", label: "Recrutamento", icon: UserPlus },
      ],
    },
    {
      title: "Protocolo",
      items: [
        { path: "variaveis", label: "Variáveis", icon: SlidersHorizontal },
        { path: "tipos-visita", label: "Tipos de visita", icon: CalendarDays },
        ...(showInterventionsTab
          ? [
              {
                path: "intervencoes",
                label: "Grupos e intervenções",
                icon: Layers,
              },
            ]
          : []),
      ],
    },
    {
      title: "Dados & Governança",
      items: [
        ...(manage
          ? [{ path: "importacao", label: "Importação", icon: FileSpreadsheet }]
          : []),
        { path: "exportacao", label: "Exportação", icon: Download },
        ...(manage
          ? [
              { path: "permissoes", label: "Permissões", icon: ShieldCheck },
              { path: "auditoria", label: "Auditoria", icon: ClipboardCheck },
            ]
          : []),
      ],
    },
  ].filter((g) => g.items.length > 0);

  return (
    <QueryState query={query}>
      {query.data && (
        <>
          <header className="study-hero">
            <div className="study-hero-top">
              <div className="study-breadcrumb">
                <Link to="/estudos" className="study-back-pill">
                  <ArrowLeft size={14} />
                  Estudos
                </Link>
                <ChevronRight size={14} className="muted" />
                <span className="code">{query.data.sigla}</span>
              </div>
              {manage && (
                <div className="actions">
                  {(() => {
                    const allowedNextStatuses =
                      ALLOWED_STATUS_TRANSITIONS[query.data!.status];
                    return (
                      <button
                        className="btn small secondary"
                        disabled={allowedNextStatuses.length === 0}
                        title={
                          allowedNextStatuses.length === 0
                            ? "Estudo arquivado é estado terminal"
                            : undefined
                        }
                        onClick={() => {
                          setNextStatus(
                            allowedNextStatuses[0] ?? query.data!.status,
                          );
                          write.reset();
                          setStatus(true);
                        }}
                      >
                        Atualizar status
                      </button>
                    );
                  })()}
                  <button
                    className="btn small secondary"
                    disabled={query.data.status !== "PLANEJAMENTO"}
                    title={
                      query.data.status !== "PLANEJAMENTO"
                        ? "Edição disponível em planejamento"
                        : undefined
                    }
                    onClick={() => setEdit(true)}
                  >
                    Editar
                  </button>
                  <ConfirmAction
                    path={`/estudos/${id}`}
                    onDone={() => navigate("/estudos")}
                  />
                </div>
              )}
            </div>

            <div className="study-hero-main">
              <div>
                <h1 className="study-hero-title">{query.data.nome}</h1>
                <div className="study-hero-badges">
                  <Badge status={query.data.status} />
                  {query.data.caae && (
                    <span className="badge badge-info">
                      CAAE: {query.data.caae}
                    </span>
                  )}
                  {query.data.estudoCego && (
                    <span
                      className={`badge ${query.data.cegamentoQuebradoEm ? "badge-success" : "badge-warn"}`}
                    >
                      {query.data.cegamentoQuebradoEm ? (
                        <>
                          <Eye size={12} /> Cegamento revelado
                        </>
                      ) : (
                        <>
                          <EyeOff size={12} /> Estudo cego
                        </>
                      )}
                    </span>
                  )}
                  {query.data.anonimizadoEm && (
                    <span className="badge">
                      <Lock size={12} /> Anonimizado
                    </span>
                  )}
                  {(myRole || isAdmin) && (
                    <span className="badge badge-role">
                      {myRole ? roleLabels[myRole] : "Administrador"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </header>

          <ErrorNotice error={permissions.error} />

          <nav className="study-nav-bar" aria-label="Seções do estudo">
            {studyNavGroups.map((group) => (
              <div className="study-nav-cluster" key={group.title}>
                <span className="study-nav-title">{group.title}</span>
                <div className="study-nav-pills">
                  {group.items.map(({ path, label, icon: Icon }) => (
                    <NavLink
                      key={path}
                      end={path === ""}
                      to={`/estudos/${id}${path ? `/${path}` : ""}`}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <Outlet
            context={
              {
                study: query.data,
                myRole,
                manage,
                canLink,
                canCollect,
                isInterventionist,
                canReveal,
                permissions: permissions.data || undefined,
                collecting: query.data.status === "EM_ANDAMENTO",
                planning: query.data.status === "PLANEJAMENTO",
              } satisfies StudyContext
            }
          />
          {edit && (
            <Modal title="Editar estudo" onClose={() => setEdit(false)}>
              <StudyForm study={query.data} onDone={() => setEdit(false)} />
            </Modal>
          )}
          {status && (
            <Modal
              title="Atualizar status"
              onClose={() => {
                if (!write.isPending) setStatus(false);
              }}
            >
              <p className="muted mb-5">
                A fase do estudo determina quando é possível configurar sua
                estrutura ou iniciar novas coletas.
              </p>
              <label className="field">
                Novo status
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as Status)}
                >
                  {ALLOWED_STATUS_TRANSITIONS[query.data.status].map((v) => (
                    <option value={v} key={v}>
                      {statusLabels[v]}
                    </option>
                  ))}
                </select>
              </label>
              <ErrorNotice error={write.error} />
              <div className="form-actions">
                <button
                  className="btn secondary"
                  onClick={() => setStatus(false)}
                >
                  Cancelar
                </button>
                <button
                  className="btn"
                  disabled={write.isPending}
                  onClick={() =>
                    write.mutate(
                      {
                        path: `/estudos/${id}/status`,
                        method: "PATCH",
                        body: { status: nextStatus },
                      },
                      { onSuccess: () => setStatus(false) },
                    )
                  }
                >
                  Confirmar mudança
                </button>
              </div>
            </Modal>
          )}
        </>
      )}
    </QueryState>
  );
}

export function StudyOverview() {
  const {
    study,
    permissions,
    myRole,
    manage,
    planning,
    isInterventionist,
    canReveal,
  } = useStudy();
  const variables = useResource<Variable[]>(`/estudos/${study.id}/variaveis`);
  const types = useResource<VisitType[]>(`/estudos/${study.id}/tipos-visita`);
  const participants = useResource<Participation[]>(
    `/estudos/${study.id}/participantes`,
  );
  const anonWrite = useWrite();
  const [anonModalOpen, setAnonModalOpen] = useState(false);
  const [confirmSigla, setConfirmSigla] = useState("");
  const isBlindedActive = Boolean(
    study.estudoCego && !study.cegamentoQuebradoEm,
  );
  const showInterventions =
    !isBlindedActive || isInterventionist || canReveal || (manage && planning);
  const canAnonymize =
    study.status === "ARQUIVADO" && !study.anonimizadoEm && canReveal;
  return (
    <>
      <div className="overview-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>Sobre a pesquisa</h2>
            <div className="actions">
              {study.anonimizadoEm && (
                <span className="badge badge-info">
                  <Lock size={12} />
                  Anonimizado
                </span>
              )}
              {study.estudoCego && (
                <span
                  className={`badge ${study.cegamentoQuebradoEm ? "badge-info" : "badge-warn"}`}
                >
                  <EyeOff size={12} />
                  {study.cegamentoQuebradoEm
                    ? "Cegamento revelado"
                    : "Estudo cego ativo"}
                </span>
              )}
              <Badge status={study.status} />
            </div>
          </div>
          <p className="muted whitespace-pre-wrap">
            {study.descricao || "Descrição não informada."}
          </p>
          <dl className="details-grid">
            <div>
              <dt>Sigla</dt>
              <dd>{study.sigla}</dd>
            </div>
            <div>
              <dt>CAAE / CEP</dt>
              <dd>{study.caae || "Não informado"}</dd>
            </div>
            <div>
              <dt>Meta de participantes</dt>
              <dd>{study.metaParticipantes ?? "Não definida"}</dd>
            </div>
            <div>
              <dt>Cegamento</dt>
              <dd>
                {study.estudoCego
                  ? study.cegamentoQuebradoEm
                    ? `Revelado em ${formatDate(study.cegamentoQuebradoEm)}`
                    : "Sim — ativo (alocações protegidas)"
                  : "Não (estudo aberto)"}
              </dd>
            </div>
            {myRole && (
              <div>
                <dt>Seu papel</dt>
                <dd>{roleLabels[myRole]}</dd>
              </div>
            )}
            <div>
              <dt>Criado em</dt>
              <dd>{formatDate(study.createdAt)}</dd>
            </div>
            <div>
              <dt>Última atualização</dt>
              <dd>{formatDate(study.updatedAt)}</dd>
            </div>
            <div>
              <dt>Anonimização LGPD</dt>
              <dd>
                {study.anonimizadoEm
                  ? `Irreversível executada em ${formatDate(study.anonimizadoEm)}`
                  : study.status === "ARQUIVADO"
                    ? "Disponível após arquivamento (não acionada)"
                    : "Disponível após arquivamento"}
              </dd>
            </div>
            {permissions?.find((p) => p.papel === "owner") && (
              <div>
                <dt>Responsável</dt>
                <dd>
                  {permissions.find((p) => p.papel === "owner")?.usuario.nome}
                </dd>
              </div>
            )}
          </dl>
        </section>
        <section className="panel">
          <p className="eyebrow">ACOMPANHAMENTO</p>
          <h2 className="my-3">Participantes</h2>
          <QueryState query={participants}>
            <strong className="big-number">{participants.data?.length}</strong>
            <p className="muted">participantes vinculados</p>
            {study.metaParticipantes && (
              <>
                <progress
                  className="mt-5"
                  max={study.metaParticipantes}
                  value={participants.data?.length || 0}
                />
                <p className="muted text-sm mt-2">
                  Meta de {study.metaParticipantes} participantes
                </p>
              </>
            )}
          </QueryState>
          <Link className="text-link mt-6" to="participantes">
            Ver participantes <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>
      {canAnonymize && (
        <section className="panel panel-danger mb-6">
          <div className="section-heading">
            <div>
              <p className="eyebrow">GOVERNANÇA LGPD · PÓS-GUARDA</p>
              <h3>Anonimização irreversível do estudo</h3>
              <p className="muted mt-2">
                Como o estudo está arquivado, você pode remover vínculos civis
                (nome, telefone, data de nascimento exata e fila de candidatos),
                congelando sexo e idade em anos nas visitas clínicas para fins
                científicos. Participantes vinculados a outros estudos ativos
                serão preservados nesses estudos.
              </p>
            </div>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                setConfirmSigla("");
                anonWrite.reset();
                setAnonModalOpen(true);
              }}
            >
              <Lock size={16} />
              Anonimizar estudo irreversivelmente
            </button>
          </div>
        </section>
      )}
      {anonModalOpen && (
        <Modal
          title="Confirmar anonimização irreversível"
          onClose={() => {
            if (!anonWrite.isPending) setAnonModalOpen(false);
          }}
        >
          <p className="notice error mb-4">
            Atenção: esta operação é irreversível. Serão congelados{" "}
            <strong>sexo</strong> e <strong>idade em anos</strong> por visita,
            removidos os candidatos de triagem e desvinculados os participantes
            civis deste estudo (excluindo registros órfãos sem outros estudos).
          </p>
          <ErrorNotice error={anonWrite.error} />
          <div className="field">
            <label htmlFor="confirmar-sigla-anonimizacao">
              Digite a sigla oficial do estudo (<strong>{study.sigla}</strong>)
              para confirmar
            </label>
            <input
              id="confirmar-sigla-anonimizacao"
              value={confirmSigla}
              onChange={(e) => setConfirmSigla(e.target.value)}
              placeholder={study.sigla}
            />
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => setAnonModalOpen(false)}
              disabled={anonWrite.isPending}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={
                anonWrite.isPending || confirmSigla.trim() !== study.sigla
              }
              onClick={() =>
                anonWrite.mutate(
                  {
                    path: `/estudos/${study.id}/anonimizar`,
                    method: "POST",
                    body: { confirmarSigla: confirmSigla.trim() },
                  },
                  { onSuccess: () => setAnonModalOpen(false) },
                )
              }
            >
              {anonWrite.isPending ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : null}
              Confirmar anonimização definitiva
            </button>
          </div>
        </Modal>
      )}
      <div className="stats-grid">
        <section className="panel">
          <h3>Dicionário de dados</h3>
          <QueryState query={variables}>
            <p className="muted mt-2">
              {variables.data?.length} variáveis disponíveis para coleta.
            </p>
          </QueryState>
          <Link to="variaveis" className="text-link mt-5">
            Ver variáveis <ArrowUpRight size={16} />
          </Link>
        </section>
        <section className="panel">
          <h3>Momentos da pesquisa</h3>
          <QueryState query={types}>
            <p className="muted mt-2">
              {types.data?.length} tipos de visita definidos.
            </p>
          </QueryState>
          <Link to="tipos-visita" className="text-link mt-5">
            Ver tipos de visita <ArrowUpRight size={16} />
          </Link>
        </section>
        {showInterventions && (
          <section className="panel">
            <h3>Grupos e intervenções</h3>
            <p className="muted mt-2">
              Gerencie grupos, métodos, alocações e o estado de cegamento.
            </p>
            <Link to="intervencoes" className="text-link mt-5">
              Abrir grupos e intervenções <ArrowUpRight size={16} />
            </Link>
          </section>
        )}
      </div>
    </>
  );
}
