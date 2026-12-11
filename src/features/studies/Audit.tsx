import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { Brand, Empty, QueryState, UnioesteLogo } from "../../components/ui";
import {
  formatDate,
  roleLabels,
  statusLabels,
  type AuditIntegrityReport,
  type AuditLogEntry,
} from "../../domain/types";
import { useResource } from "../../lib/query";
import { useStudy } from "./Studies";

const ACTION_LABELS: Record<string, string> = {
  EXPORT_DATASET: "Exportação de dataset",
  BLINDING_EMERGENCY_BREAK: "Quebra emergencial de cegamento",
  BLINDING_FULL_REVEAL: "Revelação final do cegamento",
  STUDY_STATUS_CHANGED: "Mudança de status do estudo",
  PERMISSION_GRANTED: "Permissão concedida",
  PERMISSION_UPDATED: "Permissão alterada",
  PERMISSION_REVOKED: "Permissão revogada",
  CANDIDATE_CONVERTED: "Candidato convertido em participante",
  CLINICAL_VISIT_UPDATED: "Visita clínica editada",
  CLINICAL_VISIT_DELETED: "Visita clínica excluída",
  CLINICAL_VISIT_RESTORED: "Visita clínica restaurada",
  CLINICAL_MEASUREMENT_UPDATED: "Medição editada",
  CLINICAL_MEASUREMENT_DELETED: "Medição excluída",
  CLINICAL_MEASUREMENT_RESTORED: "Medição restaurada",
  INTERVENTION_UPDATED: "Intervenção editada",
  INTERVENTION_DELETED: "Intervenção excluída",
  TCLE_ACCEPTED: "Aceite de TCLE registrado",
  TCLE_REVOKED: "Revogação de TCLE registrada",
  STUDY_ANONYMIZED: "Estudo anonimizado irreversivelmente",
  CANDIDATES_PURGED: "Expurgo automático de candidatos",
};

interface PaginatedAuditResponse {
  total: number;
  page: number;
  limit: number;
  items: AuditLogEntry[];
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(date);
}

export function AuditPage() {
  const { study, manage } = useStudy();
  const [page, setPage] = useState(1);
  const [acao, setAcao] = useState("");

  const report = useResource<AuditIntegrityReport>(
    `/estudos/${study.id}/auditoria/relatorio`,
    manage,
  );
  const eventsPath = `/estudos/${study.id}/auditoria?page=${page}&limit=20${
    acao ? `&acao=${encodeURIComponent(acao)}` : ""
  }`;
  const events = useResource<PaginatedAuditResponse>(eventsPath, manage);

  if (!manage) {
    return (
      <Empty title="Acesso restrito">
        Apenas proprietários, co-administradores e administradores podem
        consultar o dossiê de auditoria e integridade do estudo.
      </Empty>
    );
  }

  const downloadJsonDossier = () => {
    if (!report.data) return;
    const blob = new Blob([JSON.stringify(report.data, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dossie-auditoria-${study.sigla.toLowerCase()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="audit-dossier">
      <div className="print-only print-dossier-header">
        <div>
          <Brand showSubtitle />
          <p className="muted text-xs mt-1">
            {study.nome} ({study.sigla})
            {study.caae ? ` · CAAE: ${study.caae}` : ""}
          </p>
        </div>
        <UnioesteLogo variant="full" />
      </div>
      <div className="section-heading">
        <div>
          <p className="eyebrow">EVIDÊNCIA CIENTÍFICA & LGPD</p>
          <h2>Dossiê de Auditoria e Integridade</h2>
          <p className="muted">
            Trilha append-only com encadeamento criptográfico (SHA-256) para
            comprovação ao CEP e revisão por pares.
          </p>
        </div>
        <div className="actions no-print">
          <button
            type="button"
            className="btn secondary"
            disabled={!report.data}
            onClick={downloadJsonDossier}
          >
            <Download size={16} />
            Baixar Dossiê (JSON)
          </button>
          <button
            type="button"
            className="btn"
            disabled={!report.data}
            onClick={() => window.print()}
          >
            <Printer size={16} />
            Imprimir / Salvar PDF
          </button>
        </div>
      </div>

      <QueryState query={report}>
        {report.data && (
          <>
            <section className="panel mb-6">
              <div className="section-heading">
                <div>
                  <h3>Metadados do Estudo</h3>
                  <p className="muted text-sm">
                    Dossiê gerado em {formatDateTime(report.data.geradoEm)}
                  </p>
                </div>
                <span
                  className={`badge ${
                    report.data.integridadeLog.integra
                      ? "badge-info"
                      : "badge-danger"
                  }`}
                >
                  {report.data.integridadeLog.integra ? (
                    <CheckCircle2 size={13} />
                  ) : (
                    <AlertTriangle size={13} />
                  )}
                  {report.data.integridadeLog.integra
                    ? "Cadeia de Auditoria Íntegra"
                    : `Inconsistência no evento #${report.data.integridadeLog.eventoInconsistenteId}`}
                </span>
              </div>

              <dl className="details-grid mt-4">
                <div>
                  <dt>Estudo</dt>
                  <dd>
                    {report.data.estudo.nome} ({report.data.estudo.sigla})
                  </dd>
                </div>
                <div>
                  <dt>CAAE / CEP</dt>
                  <dd>{report.data.estudo.caae || "Não informado"}</dd>
                </div>
                <div>
                  <dt>Status atual</dt>
                  <dd>{statusLabels[report.data.estudo.status]}</dd>
                </div>
                <div>
                  <dt>Eventos encadeados</dt>
                  <dd>{report.data.integridadeLog.totalEventos}</dd>
                </div>
              </dl>
            </section>

            <div className="stats-grid mb-6">
              <section className="panel">
                <div className="actions">
                  <ShieldCheck size={18} />
                  <h3>Integridade do Cegamento</h3>
                </div>
                <dl className="details-grid mt-4">
                  <div>
                    <dt>Protocolo</dt>
                    <dd>
                      {report.data.integridadeCegamento.estudoCego
                        ? "Estudo cego / aleatorizado"
                        : "Estudo aberto"}
                    </dd>
                  </div>
                  <div>
                    <dt>Quebras emergenciais</dt>
                    <dd>
                      {report.data.integridadeCegamento.quebrasEmergenciais.total}
                    </dd>
                  </div>
                  <div>
                    <dt>Coleta anterior à revelação</dt>
                    <dd>
                      {report.data.integridadeCegamento.coletaAnteriorARevelacao
                        ? "Comprovada"
                        : "Alerta cronológico"}
                    </dd>
                  </div>
                  <div>
                    <dt>Segregação de papéis</dt>
                    <dd>
                      {report.data.integridadeCegamento.conflitoPapeisDetectado
                        ? "Alternância detectada"
                        : "Sem conflitos collector/interventionist"}
                    </dd>
                  </div>
                  <div>
                    <dt>Última coleta registrada</dt>
                    <dd>
                      {formatDateTime(
                        report.data.integridadeCegamento.ultimaColetaEm,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Revelação final</dt>
                    <dd>
                      {formatDateTime(
                        report.data.integridadeCegamento.revelacaoFinalEm,
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="panel">
                <div className="actions">
                  <Lock size={18} />
                  <h3>Conformidade LGPD</h3>
                </div>
                <dl className="details-grid mt-4">
                  <div>
                    <dt>Criptografia em repouso</dt>
                    <dd>
                      {report.data.conformidadeLgpd.criptografiaEmRepouso
                        .algoritmo}{" "}
                      ({report.data.conformidadeLgpd.criptografiaEmRepouso.versaoChave})
                    </dd>
                  </div>
                  <div>
                    <dt>Participações ativas</dt>
                    <dd>
                      {report.data.conformidadeLgpd.totalParticipacoesAtivas}
                    </dd>
                  </div>
                  <div>
                    <dt>Exportações auditadas</dt>
                    <dd>{report.data.conformidadeLgpd.exportacoes.length}</dd>
                  </div>
                  {report.data.conformidadeLgpd.tcle && (
                    <div>
                      <dt>Cobertura de TCLE</dt>
                      <dd>
                        {report.data.conformidadeLgpd.tcle.comAceiteTcle}/
                        {report.data.conformidadeLgpd.tcle.totalParticipacoes}{" "}
                        aceito(s) ·{" "}
                        {report.data.conformidadeLgpd.tcle.pendentesTcle}{" "}
                        pendente(s) ·{" "}
                        {report.data.conformidadeLgpd.tcle.revogadosTcle}{" "}
                        revogado(s)
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Anonimização pós-guarda</dt>
                    <dd>
                      {report.data.conformidadeLgpd.anonimizacao.anonimizado
                        ? `Sim (${formatDate(report.data.conformidadeLgpd.anonimizacao.anonimizadoEm)})`
                        : "Não acionada"}
                    </dd>
                  </div>
                  {report.data.conformidadeLgpd.consort && (
                    <div>
                      <dt>Contadores CONSORT</dt>
                      <dd>
                        {report.data.conformidadeLgpd.consort.inscritos}{" "}
                        inscrito(s) ·{" "}
                        {report.data.conformidadeLgpd.consort.aprovados}{" "}
                        aprovado(s) ·{" "}
                        {report.data.conformidadeLgpd.consort.recusados}{" "}
                        recusado(s) ·{" "}
                        {report.data.conformidadeLgpd.consort.expurgados}{" "}
                        expurgado(s)
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            </div>

            {report.data.integridadeCegamento.quebrasEmergenciais.registros
              .length > 0 && (
              <section className="panel mb-6">
                <h3>Quebras Emergenciais Individuais</h3>
                <div className="table-wrap mt-4">
                  <table>
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Data/Hora</th>
                        <th>Motivo clínico</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.data.integridadeCegamento.quebrasEmergenciais.registros.map(
                        (q, i) => (
                          <tr key={`${q.participacaoCodigo}-${i}`}>
                            <td>
                              <span className="code">{q.participacaoCodigo}</span>
                            </td>
                            <td>{formatDateTime(q.quebradoEm)}</td>
                            <td>{q.motivoQuebra || "—"}</td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="panel mb-6">
              <h3>Exportações Auditadas (SHA-256)</h3>
              {report.data.conformidadeLgpd.exportacoes.length ? (
                <div className="table-wrap mt-4">
                  <table>
                    <thead>
                      <tr>
                        <th>Data/Hora</th>
                        <th>Papel</th>
                        <th>Formato</th>
                        <th>Linhas</th>
                        <th>Nasc. exato</th>
                        <th>SHA-256 do arquivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.data.conformidadeLgpd.exportacoes.map((exp) => (
                        <tr key={exp.id}>
                          <td>{formatDateTime(exp.data)}</td>
                          <td>
                            {exp.usuarioPapel
                              ? roleLabels[
                                  exp.usuarioPapel as keyof typeof roleLabels
                                ] || exp.usuarioPapel
                              : "—"}
                          </td>
                          <td>
                            {exp.formato?.toUpperCase()} ({exp.layout})
                          </td>
                          <td>{exp.linhas ?? "—"}</td>
                          <td>{exp.incluirDataNascimento ? "Sim" : "Não"}</td>
                          <td>
                            <code className="code" title={exp.sha256 || ""}>
                              {exp.sha256 ? `${exp.sha256.slice(0, 16)}…` : "—"}
                            </code>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted mt-3">
                  Nenhuma exportação registrada após a ativação da auditoria.
                </p>
              )}
            </section>
          </>
        )}
      </QueryState>

      <section className="panel">
        <div className="section-heading">
          <div>
            <h3>Trilha Completa de Eventos</h3>
            <p className="muted text-sm">
              Sem exposição de PII civil ou valores clínicos individuais.
            </p>
          </div>
          <label className="no-print">
            Ação{" "}
            <select
              aria-label="Filtrar eventos por ação"
              value={acao}
              onChange={(e) => {
                setAcao(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              {Object.entries(ACTION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <QueryState query={events}>
          {events.data?.items.length ? (
            <>
              <div className="table-wrap mt-4">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Data/Hora</th>
                      <th>Ação</th>
                      <th>Autor</th>
                      <th>Entidade</th>
                      <th>Hash (SHA-256)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.data.items.map((ev) => (
                      <tr key={ev.id}>
                        <td>{ev.id}</td>
                        <td>{formatDateTime(ev.createdAt)}</td>
                        <td>
                          <strong>{ACTION_LABELS[ev.acao] || ev.acao}</strong>
                        </td>
                        <td>
                          {ev.usuario?.nome || `Usuário #${ev.usuarioId ?? "—"}`}
                          {ev.usuarioPapel ? ` (${ev.usuarioPapel})` : ""}
                        </td>
                        <td>
                          {ev.entidade}
                          {ev.entidadeId ? ` #${ev.entidadeId}` : ""}
                        </td>
                        <td>
                          <code className="code" title={ev.entryHash}>
                            {ev.entryHash.slice(0, 14)}…
                          </code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="users-pagination no-print">
                <button
                  type="button"
                  className="btn small secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Anterior
                </button>
                <span className="muted text-sm">
                  Página {events.data.page} · {events.data.total} evento(s)
                </span>
                <button
                  type="button"
                  className="btn small secondary"
                  disabled={page * events.data.limit >= events.data.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </button>
              </div>
            </>
          ) : (
            <Empty title="Nenhum evento de auditoria registrado" />
          )}
        </QueryState>
      </section>
    </div>
  );
}
