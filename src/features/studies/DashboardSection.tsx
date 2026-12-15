import { Link } from "react-router";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  LoaderCircle,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useResource } from "../../lib/query";
import {
  formatDate,
  statusLabels,
  type DashboardData,
  type Study,
} from "../../domain/types";

function StatusSummary({ data }: { data: DashboardData }) {
  const s = data.contadores.estudosPorStatus;
  const parts = [
    `${s.EM_ANDAMENTO} em andamento`,
    `${s.PLANEJAMENTO} planejamento`,
    s.COLETA_ENCERRADA > 0
      ? `${s.COLETA_ENCERRADA} encerrado${s.COLETA_ENCERRADA > 1 ? "s" : ""}`
      : null,
    s.ARQUIVADO > 0
      ? `${s.ARQUIVADO} arquivado${s.ARQUIVADO > 1 ? "s" : ""}`
      : null,
  ].filter(Boolean);

  return <span className="kpi-sub">{parts.join(" · ")}</span>;
}

export function DashboardSection({ studies }: { studies: Study[] }) {
  const dashboard = useResource<DashboardData>("/dashboard");

  if (dashboard.isPending) {
    return (
      <div className="dashboard-loading" role="status">
        <LoaderCircle size={18} className="animate-spin" />
        Carregando indicadores do painel…
      </div>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="stats-grid">
        {[
          {
            label: "Estudos acessíveis",
            value: studies.length,
            icon: <BookOpen />,
          },
          {
            label: "Em andamento",
            value: studies.filter((s) => s.status === "EM_ANDAMENTO").length,
            icon: <Users />,
          },
          {
            label: "Em planejamento",
            value: studies.filter((s) => s.status === "PLANEJAMENTO").length,
            icon: <SlidersHorizontal />,
          },
        ].map((s) => (
          <div className="stat" key={s.label}>
            <span className="stat-icon">{s.icon}</span>
            <div>
              <p className="muted">{s.label}</p>
              <strong>{s.value}</strong>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const data = dashboard.data;
  const { contadores, pendencias, atividadeRecente } = data;
  const hasPendingUsers =
    pendencias.usuariosPendentes !== null && pendencias.usuariosPendentes > 0;

  const pendingReturns = pendencias.retornosPendentes ?? [];

  const pendencyGroups =
    (hasPendingUsers ? 1 : 0) +
    pendencias.candidatosPorEstudo.length +
    pendencias.estudosProntosParaRevelacao.length +
    pendencias.estudosPlanejamentoIncompletos.length +
    pendingReturns.length;

  return (
    <div className="dashboard-overview">
      <div className="dashboard-kpi-grid">
        <div className="stat stat-kpi">
          <span className="stat-icon">
            <BookOpen />
          </span>
          <div className="stat-body">
            <p className="muted">Estudos acessíveis</p>
            <strong>{contadores.estudosTotal}</strong>
            <StatusSummary data={data} />
          </div>
        </div>

        <div className="stat stat-kpi">
          <span className="stat-icon">
            <Users />
          </span>
          <div className="stat-body">
            <p className="muted">Base de participantes</p>
            <strong>{contadores.participantesBaseTotal}</strong>
            <span className="kpi-sub">voluntários ativos na base</span>
          </div>
        </div>

        <div className="stat stat-kpi">
          <span className="stat-icon">
            <CalendarDays />
          </span>
          <div className="stat-body">
            <p className="muted">Visitas (7 dias)</p>
            <strong>{contadores.visitasUltimos7Dias}</strong>
            <span className="kpi-sub">avaliações na última semana</span>
          </div>
        </div>

        <div className="stat stat-kpi">
          <span className="stat-icon stat-icon-teal">
            <Activity />
          </span>
          <div className="stat-body">
            <p className="muted">Medições (7 dias)</p>
            <strong>{contadores.medicoesUltimos7Dias}</strong>
            <span className="kpi-sub">registros coletados na semana</span>
          </div>
        </div>
      </div>

      <div className="dashboard-panels">
        <section className="panel dashboard-panel">
          <div className="section-heading mb-4">
            <div>
              <h2>
                Pendências acionáveis{" "}
                <span className="count">{pendencyGroups}</span>
              </h2>
              <p className="muted text-xs mt-1">
                Ações prioritárias nos estudos e filas do seu escopo.
              </p>
            </div>
          </div>

          {pendencyGroups === 0 ? (
            <div className="dashboard-calm-state">
              <CheckCircle2 size={20} />
              <span>
                Nenhuma pendência imediata — seus estudos e filas estão em dia.
              </span>
            </div>
          ) : (
            <ul className="dashboard-list">
              {hasPendingUsers && (
                <li>
                  <Link to="/usuarios/pendentes" className="dashboard-list-item">
                    <div className="dashboard-item-main">
                      <span className="dashboard-item-icon warn">
                        <UserCheck size={16} />
                      </span>
                      <div>
                        <strong>Aprovação de novos usuários</strong>
                        <p>
                          {pendencias.usuariosPendentes === 1
                            ? "1 cadastro aguardando liberação"
                            : `${pendencias.usuariosPendentes} cadastros aguardando liberação`}
                        </p>
                      </div>
                    </div>
                    <span className="dashboard-item-meta">
                      <span className="badge badge-warn">
                        {pendencias.usuariosPendentes} pendente
                        {pendencias.usuariosPendentes === 1 ? "" : "s"}
                      </span>
                      <ArrowUpRight size={15} />
                    </span>
                  </Link>
                </li>
              )}

              {pendencias.candidatosPorEstudo.map((c) => (
                <li key={`cand-${c.estudoId}`}>
                  <Link
                    to={`/estudos/${c.estudoId}/recrutamento`}
                    className="dashboard-list-item"
                  >
                    <div className="dashboard-item-main">
                      <span className="dashboard-item-icon info">
                        <UserPlus size={16} />
                      </span>
                      <div>
                        <strong>
                          {c.sigla} · {c.nome}
                        </strong>
                        <p>Candidatos aguardando triagem e contato</p>
                      </div>
                    </div>
                    <span className="dashboard-item-meta">
                      <span className="badge badge-info">
                        {c.quantidade}{" "}
                        {c.quantidade === 1 ? "candidato" : "candidatos"}
                      </span>
                      <ArrowUpRight size={15} />
                    </span>
                  </Link>
                </li>
              ))}

              {pendencias.estudosProntosParaRevelacao.map((s) => (
                <li key={`rev-${s.estudoId}`}>
                  <Link
                    to={`/estudos/${s.estudoId}/intervencoes`}
                    className="dashboard-list-item"
                  >
                    <div className="dashboard-item-main">
                      <span className="dashboard-item-icon warn">
                        <EyeOff size={16} />
                      </span>
                      <div>
                        <strong>
                          {s.sigla} · {s.nome}
                        </strong>
                        <p>
                          Estudo cego ({statusLabels[s.status]}) pronto para
                          revelação
                        </p>
                      </div>
                    </div>
                    <span className="dashboard-item-meta">
                      <span className="badge badge-warn">Revelar</span>
                      <ArrowUpRight size={15} />
                    </span>
                  </Link>
                </li>
              ))}

              {pendingReturns.map((r) => (
                <li key={`ret-${r.estudoId}`}>
                  <Link
                    to={`/estudos/${r.estudoId}/acompanhamento`}
                    className="dashboard-list-item"
                  >
                    <div className="dashboard-item-main">
                      <span
                        className={`dashboard-item-icon ${r.atrasados > 0 ? "warn" : "info"}`}
                      >
                        <CalendarClock size={16} />
                      </span>
                      <div>
                        <strong>
                          {r.sigla} · {r.nome}
                        </strong>
                        <p>
                          Retornos previstos:{" "}
                          {[
                            r.atrasados > 0
                              ? `${r.atrasados} atrasado${r.atrasados > 1 ? "s" : ""}`
                              : null,
                            r.naJanela > 0
                              ? `${r.naJanela} na janela`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                    <span className="dashboard-item-meta">
                      <span
                        className={`badge ${r.atrasados > 0 ? "badge-danger" : "badge-warn"}`}
                      >
                        {r.atrasados + r.naJanela}{" "}
                        {r.atrasados + r.naJanela === 1 ? "alerta" : "alertas"}
                      </span>
                      <ArrowUpRight size={15} />
                    </span>
                  </Link>
                </li>
              ))}

              {pendencias.estudosPlanejamentoIncompletos.map((s) => {
                const target = s.faltaVariaveis
                  ? `/estudos/${s.estudoId}/variaveis`
                  : `/estudos/${s.estudoId}/tipos-visita`;
                const missing = [
                  s.faltaVariaveis && "sem variáveis",
                  s.faltaTiposVisita && "sem tipos de visita",
                ]
                  .filter(Boolean)
                  .join(" e ");

                return (
                  <li key={`inc-${s.estudoId}`}>
                    <Link to={target} className="dashboard-list-item">
                      <div className="dashboard-item-main">
                        <span className="dashboard-item-icon muted-icon">
                          <AlertCircle size={16} />
                        </span>
                        <div>
                          <strong>
                            {s.sigla} · {s.nome}
                          </strong>
                          <p>Planejamento incompleto: {missing}</p>
                        </div>
                      </div>
                      <span className="dashboard-item-meta">
                        <span className="badge status-PLANEJAMENTO">
                          Configurar
                        </span>
                        <ArrowUpRight size={15} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel dashboard-panel">
          <div className="section-heading mb-4">
            <div>
              <h2>Atividade recente de coleta</h2>
              <p className="muted text-xs mt-1">
                Últimas visitas de avaliação registradas nos seus estudos.
              </p>
            </div>
          </div>

          {atividadeRecente.ultimasVisitas.length === 0 ? (
            <div className="dashboard-calm-state">
              <ClipboardCheck size={20} />
              <span>Nenhuma visita registrada recentemente nos seus estudos.</span>
            </div>
          ) : (
            <ul className="dashboard-list">
              {atividadeRecente.ultimasVisitas.map((v) => (
                <li key={v.visitaId}>
                  <Link
                    to={`/estudos/${v.estudoId}/participantes/visitas/${v.participanteId}`}
                    className="dashboard-list-item"
                  >
                    <div className="dashboard-item-main">
                      <span className="code">{v.participanteCodigo}</span>
                      <div>
                        <strong>{v.tipoVisitaNome}</strong>
                        <p>
                          {v.estudoSigla} · {v.estudoNome}
                        </p>
                      </div>
                    </div>
                    <span className="dashboard-item-meta">
                      <span className="muted text-xs">
                        {formatDate(v.data)}
                      </span>
                      <ArrowUpRight size={15} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
