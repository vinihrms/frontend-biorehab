import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { Empty, QueryState } from "../../components/ui";
import {
  formatDate,
  visitStatusLabels,
  type CellCompletenessState,
  type FollowupCell,
  type FollowupRow,
  type StudyFollowupResponse,
} from "../../domain/types";
import { useResource } from "../../lib/query";
import { useStudy } from "./Studies";

type MatrixFilter = "all" | "incomplete" | "overdue" | "out_of_range";

function completenessBadgeClass(state: CellCompletenessState): string {
  switch (state) {
    case "VERIFICADA":
      return "badge-success";
    case "COMPLETA":
      return "badge-info";
    case "INCOMPLETA":
      return "badge-warn";
    default:
      return "";
  }
}

function completenessLabel(state: CellCompletenessState): string {
  switch (state) {
    case "VERIFICADA":
      return "Verificada";
    case "COMPLETA":
      return "Completa";
    case "INCOMPLETA":
      return "Incompleta";
    default:
      return "Pendente";
  }
}

function participantVisitLink(studyId: number, row: Pick<FollowupRow, "participacaoId" | "participanteId">): string {
  if (row.participanteId != null) {
    return `/estudos/${studyId}/participantes/visitas/${row.participanteId}`;
  }
  return `/estudos/${studyId}/participantes/visitas/p/${row.participacaoId}`;
}

function windowHint(cell: FollowupCell): string | null {
  if (cell.statusJanela === "ATRASADA" && cell.dataPrevista) {
    const atraso = cell.diasDiferenca !== null ? Math.abs(cell.diasDiferenca) : 0;
    return `Atrasada (${atraso}d · prev. ${formatDate(cell.dataPrevista)})`;
  }
  if (cell.statusJanela === "NA_JANELA" && cell.dataPrevista) {
    return `Na janela (prev. ${formatDate(cell.dataPrevista)})`;
  }
  if (cell.statusJanela === "REALIZADA_FORA_JANELA" && cell.dataPrevista) {
    return `Fora da janela (prev. ${formatDate(cell.dataPrevista)})`;
  }
  if (cell.statusJanela === "FUTURA" && cell.dataPrevista) {
    return `Prevista: ${formatDate(cell.dataPrevista)}`;
  }
  return null;
}

export function FollowupPage() {
  const { study } = useStudy();
  const [filter, setFilter] = useState<MatrixFilter>("all");
  const [search, setSearch] = useState("");

  const query = useResource<StudyFollowupResponse>(
    `/estudos/${study.id}/acompanhamento`,
  );

  const filteredRows = useMemo(() => {
    const rows = query.data?.matriz ?? [];
    const term = search.trim().toLocaleLowerCase("pt-BR");

    return rows.filter((row) => {
      if (term) {
        const hay = `${row.codigo} ${row.nome || ""}`.toLocaleLowerCase("pt-BR");
        if (!hay.includes(term)) return false;
      }

      if (filter === "incomplete") {
        return row.celulas.some(
          (c) =>
            c.estadoCompletude === "INCOMPLETA" ||
            c.estadoCompletude === "PENDENTE",
        );
      }
      if (filter === "overdue") {
        return row.celulas.some(
          (c) =>
            c.statusJanela === "ATRASADA" || c.statusJanela === "NA_JANELA",
        );
      }
      if (filter === "out_of_range") {
        return row.celulas.some((c) => c.medicoesForaDaFaixa > 0);
      }
      return true;
    });
  }, [query.data, filter, search]);

  return (
    <QueryState query={query}>
      {query.data && (
        <>
          <div className="dashboard-kpi-grid mb-6">
            <div className="stat stat-kpi">
              <span className="stat-icon stat-icon-teal">
                <ClipboardCheck />
              </span>
              <div className="stat-body">
                <p className="muted">Completude das medições</p>
                <strong>{query.data.resumo.taxaCompletudePercent}%</strong>
                <span className="kpi-sub">
                  {query.data.resumo.totalVisitasRegistradas}/
                  {query.data.resumo.totalVisitasEsperadas} visita(s) registrada(s)
                </span>
              </div>
            </div>

            <div className="stat stat-kpi">
              <span className="stat-icon">
                <ShieldCheck />
              </span>
              <div className="stat-body">
                <p className="muted">Completas / Verificadas</p>
                <strong>
                  {query.data.resumo.visitasCompletas}{" "}
                  <span className="muted text-sm font-normal">
                    ({query.data.resumo.visitasVerificadas} verif.)
                  </span>
                </strong>
                <span className="kpi-sub">
                  {query.data.resumo.visitasIncompletas} incompleta(s) ·{" "}
                  {query.data.resumo.visitasPendentes} pendente(s)
                </span>
              </div>
            </div>

            <div className="stat stat-kpi">
              <span className="stat-icon">
                <AlertTriangle />
              </span>
              <div className="stat-body">
                <p className="muted">Medições fora da faixa</p>
                <strong>{query.data.resumo.medicoesForaDaFaixa}</strong>
                <span className="kpi-sub">
                  {query.data.variaveisObrigatoriasTotal} variável(is) obrigatória(s)
                </span>
              </div>
            </div>

            <div className="stat stat-kpi">
              <span className="stat-icon">
                <CalendarClock />
              </span>
              <div className="stat-body">
                <p className="muted">Alertas de retorno</p>
                <strong>
                  {query.data.resumo.retornosAtrasados +
                    query.data.resumo.retornosProximos}
                </strong>
                <span className="kpi-sub">
                  {query.data.resumo.retornosAtrasados} atrasado(s) ·{" "}
                  {query.data.resumo.retornosProximos} na janela
                </span>
              </div>
            </div>
          </div>

          {query.data.alertasRetorno.length > 0 && (
            <section className="panel mb-6">
              <div className="section-heading mb-4">
                <div>
                  <h2>
                    Alertas de janela de retorno{" "}
                    <span className="count">
                      {query.data.alertasRetorno.length}
                    </span>
                  </h2>
                  <p className="muted text-xs mt-1">
                    Participantes com visita prevista próxima ou em atraso com
                    base no protocolo D+N configurado em Tipos de visita.
                  </p>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Participante</th>
                      <th>Momento</th>
                      <th>Data prevista</th>
                      <th>Janela</th>
                      <th>Situação</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {query.data.alertasRetorno.map((alerta) => (
                      <tr
                        key={`${alerta.participacaoId}-${alerta.tipoVisitaId}`}
                      >
                        <td>
                          <span className="code">{alerta.codigo}</span>
                          {alerta.nome && (
                            <span className="ml-2 font-medium">
                              {alerta.nome}
                            </span>
                          )}
                        </td>
                        <td>
                          <strong>{alerta.tipoVisitaNome}</strong>
                        </td>
                        <td>{formatDate(alerta.dataPrevista)}</td>
                        <td className="muted text-xs">
                          {formatDate(alerta.janelaInicio)} a{" "}
                          {formatDate(alerta.janelaFim)}
                        </td>
                        <td>
                          {alerta.statusJanela === "ATRASADA" ? (
                            <span className="badge badge-danger">
                              <Clock size={12} />
                              Atrasada ({Math.abs(alerta.diasDiferenca)}d)
                            </span>
                          ) : (
                            <span className="badge badge-warn">
                              <CalendarClock size={12} />
                              Na janela (
                              {alerta.diasDiferenca === 0
                                ? "hoje"
                                : alerta.diasDiferenca > 0
                                  ? `em ${alerta.diasDiferenca}d`
                                  : `${Math.abs(alerta.diasDiferenca)}d após alvo`}
                              )
                            </span>
                          )}
                        </td>
                        <td>
                          <Link
                            className="btn small secondary"
                            to={participantVisitLink(study.id, alerta)}
                          >
                            Abrir coleta
                            <ArrowUpRight size={14} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="panel">
            <div className="section-heading mb-4">
              <div>
                <h2>Matriz de completude (Participante × Visita)</h2>
                <p className="muted text-xs mt-1">
                  Clique em qualquer célula para abrir as visitas e medições do
                  participante.
                </p>
              </div>
              <div className="followup-filters">
                <input
                  aria-label="Filtrar participante na matriz"
                  placeholder="Buscar por código ou nome…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  aria-label="Filtrar estado da matriz"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as MatrixFilter)}
                >
                  <option value="all">Todos os participantes</option>
                  <option value="incomplete">Com dados pendentes</option>
                  <option value="overdue">Com retorno próximo/atrasado</option>
                  <option value="out_of_range">Com valor fora da faixa</option>
                </select>
              </div>
            </div>

            {query.data.tiposVisita.length === 0 ? (
              <Empty title="Nenhum tipo de visita configurado">
                Cadastre os momentos de avaliação na aba Tipos de visita para
                acompanhar a completude da coleta.
              </Empty>
            ) : filteredRows.length === 0 ? (
              <Empty title="Nenhum participante encontrado para este filtro" />
            ) : (
              <>
                <div className="matrix-legend mb-3" aria-label="Legenda da matriz">
                  <span className="badge badge-success">Verificada</span>
                  <span className="badge badge-info">Completa</span>
                  <span className="badge badge-warn">Incompleta</span>
                  <span className="badge">Pendente</span>
                  <span className="badge badge-danger">
                    <AlertTriangle size={11} /> Fora da faixa / Atrasada
                  </span>
                </div>
                <div className="table-wrap">
                  <table className="matrix-table">
                    <thead>
                      <tr>
                        <th className="matrix-sticky-col">Participante</th>
                        {query.data.tiposVisita.map((tv) => (
                          <th key={tv.id}>
                            <div>{tv.nome}</div>
                            {tv.diaAlvo != null && (
                              <span className="muted text-xs font-normal">
                                D+{tv.diaAlvo}
                                {tv.toleranciaDias
                                  ? ` ±${tv.toleranciaDias}d`
                                  : ""}
                              </span>
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.map((row) => {
                        const target = participantVisitLink(study.id, row);
                        return (
                          <tr key={row.participacaoId}>
                            <td className="matrix-sticky-col">
                              <Link to={target} className="text-link">
                                <span className="code">{row.codigo}</span>
                                {row.nome && (
                                  <span className="ml-2">{row.nome}</span>
                                )}
                              </Link>
                              {row.tcleRevogado && (
                                <div className="mt-1">
                                  <span className="badge badge-danger">
                                    TCLE revogado
                                  </span>
                                </div>
                              )}
                            </td>
                            {row.celulas.map((cell) => {
                              const hint = windowHint(cell);
                              return (
                                <td key={cell.tipoVisitaId}>
                                  <Link
                                    to={target}
                                    className={`matrix-cell state-${cell.estadoCompletude} ${
                                      cell.statusJanela === "ATRASADA"
                                        ? "window-ATRASADA"
                                        : ""
                                    }`}
                                  >
                                    <div className="actions">
                                      <span
                                        className={`badge ${completenessBadgeClass(cell.estadoCompletude)}`}
                                      >
                                        {cell.estadoCompletude ===
                                          "VERIFICADA" && (
                                          <CheckCircle2 size={12} />
                                        )}
                                        {completenessLabel(
                                          cell.estadoCompletude,
                                        )}
                                      </span>
                                      {cell.medicoesForaDaFaixa > 0 && (
                                        <span
                                          className="badge badge-danger"
                                          title={`${cell.medicoesForaDaFaixa} medição(ões) fora da faixa esperada`}
                                        >
                                          <AlertTriangle size={11} />
                                          {cell.medicoesForaDaFaixa}
                                        </span>
                                      )}
                                    </div>
                                    <div className="muted text-xs mt-1">
                                      {cell.visitaId ? (
                                        <>
                                          {cell.medicoesPreenchidas}/
                                          {cell.medicoesEsperadas} var. ·{" "}
                                          {formatDate(cell.data)}
                                          {cell.statusVisita
                                            ? ` (${visitStatusLabels[cell.statusVisita]})`
                                            : ""}
                                        </>
                                      ) : (
                                        "Não registrada"
                                      )}
                                    </div>
                                    {hint && (
                                      <div
                                        className={`text-xs mt-1 ${
                                          cell.statusJanela === "ATRASADA"
                                            ? "field-error"
                                            : "muted"
                                        }`}
                                      >
                                        {hint}
                                      </div>
                                    )}
                                  </Link>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </QueryState>
  );
}
