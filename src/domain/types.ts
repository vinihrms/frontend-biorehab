export type Status =
  | "PLANEJAMENTO"
  | "EM_ANDAMENTO"
  | "COLETA_ENCERRADA"
  | "ARQUIVADO";

export type Role =
  | "owner"
  | "study_admin"
  | "collector"
  | "interventionist"
  | "viewer";

export type DataType =
  | "numeric"
  | "integer"
  | "text"
  | "boolean"
  | "choice"
  | "calculated";

export type CandidateStatus =
  | "PENDENTE"
  | "CONTATADO"
  | "APROVADO"
  | "RECUSADO";

export type RecruitmentFieldType =
  | "text"
  | "numeric"
  | "boolean"
  | "choice"
  | "multi_choice";

export type ImportColumnTarget =
  | "ignorar"
  | "participante_codigo"
  | "participante_nome"
  | "participante_sexo"
  | "participante_nascimento"
  | "participante_telefone"
  | "visita_tipo"
  | "visita_data"
  | "variavel";

export interface RecordBase {
  id: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface User {
  id: number;
  nome: string;
  email: string;
  ra: string;
  isAdmin: boolean;
  canCreateStudy: boolean;
}

export interface UserSearchResult {
  id: number;
  nome: string;
  email: string;
  ra: string;
}

export interface Session {
  user: User;
  token: string;
}

export interface StudySummary {
  participacoesAtivas: number;
  visitasAtivas: number;
  candidatosPendentes: number;
  ultimaVisitaEm: string | null;
}

export interface Study extends RecordBase {
  nome: string;
  sigla: string;
  caae?: string | null;
  descricao: string | null;
  metaParticipantes: number | null;
  status: Status;
  estudoCego?: boolean;
  cegamentoQuebradoEm?: string | null;
  cegamentoQuebradoPorId?: number | null;
  anonimizadoEm?: string | null;
  anonimizadoPorId?: number | null;
  consortInscritos?: number;
  consortAprovados?: number;
  consortRecusados?: number;
  consortExpurgados?: number;
  ultimoExpurgoEm?: string | null;
  meuPapel?: Role | null;
  resumo?: StudySummary;
  variaveis?: Variable[];
  tipoVisitas?: VisitType[];
  participacoes?: Participation[];
  permissoes?: Permission[];
}

export interface DashboardCounters {
  estudosTotal: number;
  estudosPorStatus: Record<Status, number>;
  participantesBaseTotal: number;
  visitasUltimos7Dias: number;
  medicoesUltimos7Dias: number;
}

export interface DashboardPendingCandidateStudy {
  estudoId: number;
  sigla: string;
  nome: string;
  quantidade: number;
}

export interface DashboardRevealReadyStudy {
  estudoId: number;
  sigla: string;
  nome: string;
  status: Status;
}

export interface DashboardIncompleteStudy {
  estudoId: number;
  sigla: string;
  nome: string;
  faltaVariaveis: boolean;
  faltaTiposVisita: boolean;
}

export interface DashboardPendingReturnStudy {
  estudoId: number;
  sigla: string;
  nome: string;
  atrasados: number;
  naJanela: number;
}

export interface DashboardPendencies {
  usuariosPendentes: number | null;
  candidatosPendentesTotal: number;
  candidatosPorEstudo: DashboardPendingCandidateStudy[];
  estudosProntosParaRevelacao: DashboardRevealReadyStudy[];
  estudosPlanejamentoIncompletos: DashboardIncompleteStudy[];
  retornosPendentes?: DashboardPendingReturnStudy[];
}

export interface DashboardRecentVisit {
  visitaId: number;
  data: string;
  estudoId: number;
  estudoSigla: string;
  estudoNome: string;
  participanteId: number;
  participanteCodigo: string;
  tipoVisitaNome: string;
}

export interface DashboardData {
  contadores: DashboardCounters;
  pendencias: DashboardPendencies;
  atividadeRecente: {
    ultimasVisitas: DashboardRecentVisit[];
  };
}

export interface Participant extends RecordBase {
  nome?: string | null;
  telefone?: string | null;
  sexo: "MASCULINO" | "FEMININO" | "OUTRO";
  nascimento: string;
}

export interface Participation extends RecordBase {
  estudoId: number;
  participanteId?: number | null;
  codigo: string;
  sexoCongelado?: "MASCULINO" | "FEMININO" | "OUTRO" | null;
  anonimizadoEm?: string | null;
  tcleVersao?: string | null;
  tcleAceitoEm?: string | null;
  tcleRevogadoEm?: string | null;
  tcleRevogadoPorId?: number | null;
  tcleMotivoRevogacao?: string | null;
  participante?: Participant | null;
}

export interface AuditLogEntry {
  id: number;
  estudoId: number | null;
  usuarioId: number | null;
  usuarioPapel: string | null;
  acao: string;
  entidade: string;
  entidadeId: number | null;
  metadados?: Record<string, unknown> | null;
  previousHash: string | null;
  entryHash: string;
  createdAt: string;
  usuario?: { id: number; nome: string } | null;
}

export interface AuditIntegrityReport {
  geradoEm: string;
  versaoRelatorio: string;
  estudo: {
    id: number;
    nome: string;
    sigla: string;
    caae?: string | null;
    status: Status;
    estudoCego: boolean;
    createdAt: string;
    cegamentoQuebradoEm: string | null;
    cegamentoQuebradoPorId: number | null;
  };
  integridadeLog: {
    integra: boolean;
    totalEventos: number;
    primeiroEventoEm: string | null;
    ultimoEventoEm: string | null;
    eventoInconsistenteId: number | null;
  };
  integridadeCegamento: {
    estudoCego: boolean;
    revelacaoFinalEm: string | null;
    ultimaColetaEm: string | null;
    coletaAnteriorARevelacao: boolean;
    quebrasEmergenciais: {
      total: number;
      registros: Array<{
        participacaoCodigo: string;
        quebradoEm: string;
        motivoQuebra: string | null;
      }>;
    };
    conflitoPapeisDetectado: boolean;
    permissoesAtuais: Array<{
      usuarioId: number;
      papel: Role;
      createdAt: string;
      updatedAt: string;
      usuario: { id: number; nome: string };
    }>;
    historicoPermissoes: Array<{
      id: number;
      data: string;
      acao: string;
      atorId: number | null;
      atorPapel: string | null;
      usuarioAlvoId: number | null;
      papelAnterior: string | null;
      papelNovo: string | null;
    }>;
    transicoesStatus: Array<{
      id: number;
      data: string;
      usuarioId: number | null;
      de: string | null;
      para: string | null;
    }>;
  };
  conformidadeLgpd: {
    criptografiaEmRepouso: {
      ativa: boolean;
      algoritmo: string;
      versaoChave: string;
    };
    totalParticipacoesAtivas: number;
    exportacoes: Array<{
      id: number;
      data: string;
      usuarioId: number | null;
      usuarioPapel: string | null;
      formato: string | null;
      layout: string | null;
      incluirParticipantes: boolean;
      incluirDataNascimento: boolean;
      incluirGrupo: boolean;
      linhas: number | null;
      sha256: string | null;
    }>;
    tcle: {
      totalParticipacoes: number;
      comAceiteTcle: number;
      pendentesTcle: number;
      revogadosTcle: number;
    } | null;
    anonimizacao: {
      anonimizado: boolean;
      anonimizadoEm: string | null;
    };
    consort?: {
      inscritos: number;
      aprovados: number;
      recusados: number;
      expurgados: number;
      ultimoExpurgoEm: string | null;
    } | null;
  };
}

export type VisitStatus = "RASCUNHO" | "CONCLUIDA" | "VERIFICADA";

export interface Variable extends RecordBase {
  nome: string;
  unidade: string | null;
  dataType: DataType;
  options: string | null;
  optionsList?: string[];
  allowMultiple?: boolean;
  ordem?: number;
  formula?: string | null;
  formulaLegivel?: string | null;
  casasDecimais?: number | null;
  obrigatoria?: boolean;
  valorMin?: string | number | null;
  valorMax?: string | number | null;
  bloqueioLimite?: boolean;
  catalogoVariavelId?: number | null;
  estudoId: number;
}

export interface VisitType extends RecordBase {
  nome: string;
  descricao: string | null;
  ordem?: number;
  diaAlvo?: number | null;
  toleranciaDias?: number | null;
  catalogoTipoVisitaId?: number | null;
  estudoId: number;
}

export interface Visit extends RecordBase {
  data: string;
  notes: string | null;
  status?: VisitStatus;
  verificadaPorId?: number | null;
  verificadaEm?: string | null;
  tipoVisitaId: number;
  participacaoEstudoId: number;
  idadeAnosCongelada?: number | null;
  tipoVisita?: VisitType;
  medicoes?: Array<{ id: number; variavelId: number }>;
}

export interface Measurement extends RecordBase {
  visitaId: number;
  variavelId: number;
  valorNum: string | number | null;
  valorText: string | null;
  valorOpcoes?: string[];
  foraDaFaixa?: boolean;
  alertaFaixa?: string | null;
  medicoesCalculadas?: Measurement[];
  variavel: Variable;
}

export type FollowupWindowStatus =
  | "SEM_AGENDA"
  | "REALIZADA_NO_PRAZO"
  | "REALIZADA_FORA_JANELA"
  | "FUTURA"
  | "NA_JANELA"
  | "ATRASADA";

export type CellCompletenessState =
  | "VERIFICADA"
  | "COMPLETA"
  | "INCOMPLETA"
  | "PENDENTE";

export interface FollowupCell {
  tipoVisitaId: number;
  visitaId: number | null;
  data: string | null;
  statusVisita: VisitStatus | null;
  estadoCompletude: CellCompletenessState;
  medicoesPreenchidas: number;
  medicoesEsperadas: number;
  obrigatoriasPreenchidas: number;
  obrigatoriasEsperadas: number;
  medicoesForaDaFaixa: number;
  dataPrevista: string | null;
  janelaInicio: string | null;
  janelaFim: string | null;
  statusJanela: FollowupWindowStatus;
  diasDiferenca: number | null;
}

export interface FollowupRow {
  participacaoId: number;
  participanteId: number | null;
  codigo: string;
  nome: string | null;
  tcleRevogado: boolean;
  anonimizado: boolean;
  celulas: FollowupCell[];
}

export interface FollowupAlert {
  participacaoId: number;
  participanteId: number | null;
  codigo: string;
  nome: string | null;
  tipoVisitaId: number;
  tipoVisitaNome: string;
  dataPrevista: string;
  janelaInicio: string;
  janelaFim: string;
  statusJanela: "ATRASADA" | "NA_JANELA";
  diasDiferenca: number;
}

export interface StudyFollowupResponse {
  estudo: {
    id: number;
    nome: string;
    sigla: string;
    status: Status;
  };
  resumo: {
    totalParticipantesAtivos: number;
    totalVisitasEsperadas: number;
    totalVisitasRegistradas: number;
    visitasCompletas: number;
    visitasVerificadas: number;
    visitasIncompletas: number;
    visitasPendentes: number;
    taxaCompletudePercent: number;
    medicoesForaDaFaixa: number;
    retornosAtrasados: number;
    retornosProximos: number;
  };
  variaveisColetaveisTotal: number;
  variaveisObrigatoriasTotal: number;
  tiposVisita: Array<{
    id: number;
    nome: string;
    ordem: number;
    diaAlvo: number | null;
    toleranciaDias: number | null;
  }>;
  matriz: FollowupRow[];
  alertasRetorno: FollowupAlert[];
}

export interface Permission extends RecordBase {
  usuarioId: number;
  estudoId: number;
  papel: Role;
  usuario: Pick<User, "nome" | "email" | "ra">;
}

export interface PendingUser extends RecordBase {
  nome: string;
  email: string;
  ra: string;
  isActive: boolean;
}

export interface StudyGroup extends RecordBase {
  estudoId: number;
  nome: string;
  descricaoMetodo: string | null;
}

export interface GroupAllocation extends RecordBase {
  estudoId?: number;
  participacaoEstudoId: number;
  grupoEstudoId: number;
  observacoes?: string | null;
  quebradoEm?: string | null;
  quebradoPorId?: number | null;
  quebradoPorNome?: string | null;
  motivoQuebra?: string | null;
  grupoEstudo?: StudyGroup;
  grupo?: StudyGroup;
  participacaoEstudo?: Participation;
  participacao?: Participation;
}

export interface AllocationsResponse {
  estudoCego: boolean;
  cegamentoQuebradoEm: string | null;
  visibilidade: "COMPLETA" | "PARCIAL_EMERGENCIAL" | string;
  alocacoes: GroupAllocation[];
}

export interface InterventionRecord extends RecordBase {
  participacaoEstudoId: number;
  data: string;
  notas: string | null;
}

export interface CatalogVariable extends RecordBase {
  nome: string;
  unidade: string | null;
  dataType: DataType;
  options: string | null;
  optionsList?: string[];
  allowMultiple?: boolean;
}

export interface CatalogVisitType extends RecordBase {
  nome: string;
  descricao: string | null;
}

export interface ConsortMetrics {
  inscritos: number;
  aprovados: number;
  recusados: number;
  expurgados: number;
  ultimoExpurgoEm: string | null;
  ativosPorStatus: Record<CandidateStatus, number>;
}

export interface RecruitmentField {
  id: string;
  label: string;
  tipo: RecruitmentFieldType;
  obrigatorio: boolean;
  opcoes?: string[];
}

export interface RecruitmentForm {
  id?: number;
  estudoId?: number;
  tokenPublico: string;
  ativo: boolean;
  titulo: string;
  descricao?: string | null;
  estudoCaae?: string | null;
  tcleVersao?: string | null;
  tcleTexto?: string | null;
  tcleUrl?: string | null;
  camposTriagem: RecruitmentField[];
  estudo?: {
    id: number;
    nome: string;
    sigla: string;
    descricao?: string | null;
  };
}

export interface StudyCandidate extends RecordBase {
  estudoId: number;
  nome: string;
  telefone: string | null;
  email?: string | null;
  sexo: "MASCULINO" | "FEMININO" | "OUTRO";
  nascimento: string;
  tcleVersao?: string | null;
  tcleAceitoEm?: string | null;
  respostasTriagem?: Record<string, unknown>;
  status: CandidateStatus;
  notasContato?: string | null;
  participanteId?: number | null;
  participacaoEstudoId?: number | null;
  participacaoId?: number | null;
  convertidoEm?: string | null;
  convertido?: boolean | null;
  participante?: { id: number } | null;
  participacaoEstudo?: { id: number } | null;
}

export interface ImportSuggestion {
  coluna: string;
  destino: ImportColumnTarget;
  variavelId?: number | null;
  tipoVisitaId?: number | null;
  confianca?: number;
}

export interface ImportSheetInfo {
  nome: string;
  totalLinhas?: number;
  colunas?: string[];
}

export interface ImportAnalysis {
  sessionId: string;
  abas?: Array<string | ImportSheetInfo>;
  abaSelecionada?: string;
  colunas: string[];
  totalLinhas: number;
  amostra: Record<string, unknown>[];
  sugestoesMapeamento?:
    | ImportSuggestion[]
    | Record<string, Partial<ImportSuggestion>>;
}

export interface ImportValidationError {
  linha: number;
  coluna?: string;
  valor?: unknown;
  mensagem: string;
}

export interface ImportValidationSummary {
  totalLinhasArquivo?: number;
  linhasValidas: number;
  linhasComErro: number;
  participantesNovosEstimados: number;
  participantesExistentesEncontrados?: number;
  visitasEstimadas: number;
  medicoesEstimadas: number;
  novasVariaveisCriar?: number;
  novosTiposVisitaCriar?: number;
}

export interface ImportValidationResult {
  valido?: boolean;
  resumo?: ImportValidationSummary;
  linhasValidas?: number;
  linhasComErro?: number;
  participantesNovosEstimados?: number;
  visitasEstimadas?: number;
  medicoesEstimadas?: number;
  erros: ImportValidationError[];
  totalErros?: number;
  avisos?: ImportValidationError[];
  totalAvisos?: number;
}

export interface ImportLog {
  id: number;
  createdAt: string;
  nomeArquivo?: string;
  arquivo?: string;
  layout?: string;
  status?: string;
  linhasProcessadas?: number;
  linhasImportadas?: number;
  linhasIgnoradas?: number;
  linhasComErro?: number;
  participantesCriados?: number;
  visitasCriadas?: number;
  medicoesCriadas?: number;
  usuarioNome?: string;
  usuario?: { id?: number; nome: string };
}

export const statusLabels: Record<Status, string> = {
  PLANEJAMENTO: "Planejamento",
  EM_ANDAMENTO: "Em andamento",
  COLETA_ENCERRADA: "Coleta encerrada",
  ARQUIVADO: "Arquivado",
};

export const visitStatusLabels: Record<VisitStatus, string> = {
  RASCUNHO: "Rascunho",
  CONCLUIDA: "Concluída",
  VERIFICADA: "Verificada",
};

export const typeLabels: Record<DataType, string> = {
  numeric: "Número decimal",
  integer: "Número inteiro",
  boolean: "Sim / Não",
  text: "Texto / Resposta aberta",
  choice: "Lista de opções",
  calculated: "Calculada (fórmula)",
};

export const roleLabels: Record<Role, string> = {
  owner: "Responsável",
  study_admin: "Administrador do projeto",
  collector: "Coletor (avaliador)",
  interventionist: "Intervencionista",
  viewer: "Visualizador",
};

export const candidateStatusLabels: Record<CandidateStatus, string> = {
  PENDENTE: "Pendente",
  CONTATADO: "Contatado",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
};

export const recruitmentFieldTypeLabels: Record<RecruitmentFieldType, string> = {
  text: "Texto livre",
  numeric: "Número",
  boolean: "Sim / Não",
  choice: "Escolha única",
  multi_choice: "Múltipla escolha",
};

export const sexLabels = {
  MASCULINO: "Masculino",
  FEMININO: "Feminino",
  OUTRO: "Outro",
};

export const active = <T extends { deletedAt?: string | null }>(
  rows: T[] = [],
) => rows.filter((row) => !row.deletedAt);

export const dateOnly = (value: string) => value.slice(0, 10);

export function formatDate(value?: string | null) {
  if (!value) return "—";
  const [y, m, d] = dateOnly(value).split("-");
  return `${d}/${m}/${y}`;
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function parseOptionsList(
  raw?: string | string[] | null,
): string[] {
  if (Array.isArray(raw))
    return raw.map((item) => String(item).trim()).filter(Boolean);
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed))
        return parsed.map((item) => String(item).trim()).filter(Boolean);
    } catch {
      // Fallback para lista separada por vírgula/quebra de linha
    }
  }
  return trimmed
    .split(/[,\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function variableOptions(
  variable: Pick<Variable, "optionsList" | "options">,
): string[] {
  if (Array.isArray(variable.optionsList)) {
    return variable.optionsList.map((item) => item.trim()).filter(Boolean);
  }
  return parseOptionsList(variable.options);
}

export function sortByOrder<T extends { id: number; ordem?: number }>(
  items: T[] = [],
): T[] {
  return [...items].sort(
    (a, b) => (a.ordem ?? Number.MAX_SAFE_INTEGER) - (b.ordem ?? Number.MAX_SAFE_INTEGER) || a.id - b.id,
  );
}
