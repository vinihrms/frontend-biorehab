import { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  LoaderCircle,
  Upload,
} from "lucide-react";
import { Empty, ErrorNotice, QueryState } from "../../components/ui";
import {
  formatDate,
  sortByOrder,
  typeLabels,
  type DataType,
  type ImportAnalysis,
  type ImportColumnTarget,
  type ImportLog,
  type ImportSuggestion,
  type ImportValidationResult,
  type Variable,
  type VisitType,
} from "../../domain/types";
import { downloadImportTemplate, request } from "../../lib/api";
import { useResource, useWrite } from "../../lib/query";
import { useStudy } from "./Studies";

interface ColumnMappingDraft {
  coluna: string;
  destino: ImportColumnTarget;
  variavelId: string; // numeric id or "__new__" or ""
  novaVariavelNome: string;
  novaVariavelTipo: Exclude<DataType, "calculated">;
  novaVariavelUnidade: string;
  tipoVisitaId: string; // numeric id or "__new__" or ""
  novoTipoVisitaNome: string;
}

const targetLabels: Record<ImportColumnTarget, string> = {
  ignorar: "Ignorar coluna",
  participante_codigo: "Código do participante",
  participante_nome: "Nome do participante",
  participante_sexo: "Sexo do participante",
  participante_nascimento: "Data de nascimento",
  participante_telefone: "Telefone do participante",
  visita_tipo: "Tipo de visita",
  visita_data: "Data da visita",
  variavel: "Variável (medição)",
};

function getSheetName(
  sheet: string | { nome: string } | undefined,
): string {
  if (!sheet) return "";
  return typeof sheet === "string" ? sheet : sheet.nome;
}

function getValidationStats(validation: ImportValidationResult) {
  const resumo = validation.resumo;
  return {
    linhasValidas: resumo?.linhasValidas ?? validation.linhasValidas ?? 0,
    linhasComErro: resumo?.linhasComErro ?? validation.linhasComErro ?? 0,
    participantesNovosEstimados:
      resumo?.participantesNovosEstimados ??
      validation.participantesNovosEstimados ??
      0,
    visitasEstimadas:
      resumo?.visitasEstimadas ?? validation.visitasEstimadas ?? 0,
    medicoesEstimadas:
      resumo?.medicoesEstimadas ?? validation.medicoesEstimadas ?? 0,
    novasVariaveisCriar: resumo?.novasVariaveisCriar ?? 0,
    novosTiposVisitaCriar: resumo?.novosTiposVisitaCriar ?? 0,
  };
}

function findSuggestion(
  analysis: ImportAnalysis,
  coluna: string,
): Partial<ImportSuggestion> | undefined {
  const sug = analysis.sugestoesMapeamento;
  if (!sug) return undefined;
  if (Array.isArray(sug)) {
    return sug.find((item) => item.coluna === coluna);
  }
  return sug[coluna];
}

export function ImportPage() {
  const { study, manage, collecting } = useStudy();
  const [tab, setTab] = useState<"wizard" | "logs">("wizard");
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null);
  const [aba, setAba] = useState("");
  const [layout, setLayout] = useState<"long" | "wide">("long");
  const [politicaConflito, setPoliticaConflito] = useState<
    "pular" | "atualizar"
  >("pular");
  const [pularLinhasInvalidas, setPularLinhasInvalidas] = useState(true);
  const [tipoVisitaPadraoId, setTipoVisitaPadraoId] = useState("");
  const [dataVisitaPadrao, setDataVisitaPadrao] = useState("");
  const [permitirCriarEstrutura, setPermitirCriarEstrutura] = useState(false);
  const [mappings, setMappings] = useState<ColumnMappingDraft[]>([]);

  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<ImportValidationResult | null>(
    null,
  );
  const [confirmed, setConfirmed] = useState<Record<string, unknown> | null>(
    null,
  );
  const [downloadingTemplate, setDownloadingTemplate] = useState<
    "long" | "wide" | null
  >(null);
  const [error, setError] = useState<unknown>(null);

  const handleDownloadTemplate = async (templateLayout: "long" | "wide") => {
    setError(null);
    setDownloadingTemplate(templateLayout);
    try {
      await downloadImportTemplate(study.id, templateLayout);
    } catch (e) {
      setError(e);
    } finally {
      setDownloadingTemplate(null);
    }
  };

  const variables = useResource<Variable[]>(
    `/estudos/${study.id}/variaveis`,
    manage,
  );
  const visitTypes = useResource<VisitType[]>(
    `/estudos/${study.id}/tipos-visita`,
    manage,
  );
  const logs = useResource<ImportLog[]>(
    `/estudos/${study.id}/importacao/logs`,
    manage && tab === "logs",
  );
  const write = useWrite();

  if (!manage) {
    return (
      <Empty title="Acesso restrito">
        Somente administradores e responsáveis pelo estudo podem importar
        planilhas.
      </Empty>
    );
  }

  const orderedVars = sortByOrder(variables.data).filter(
    (v) => v.dataType !== "calculated",
  );
  const orderedTypes = sortByOrder(visitTypes.data);

  const handleAnalyze = async () => {
    if (!file) return;
    setError(null);
    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("arquivo", file);
      const data = await request<ImportAnalysis>(
        `/estudos/${study.id}/importacao/analisar`,
        {
          method: "POST",
          body: formData,
        },
      );
      setAnalysis(data);
      setAba(data.abaSelecionada || getSheetName(data.abas?.[0]) || "");
      setMappings(
        data.colunas.map((col) => {
          const s = findSuggestion(data, col);
          return {
            coluna: col,
            destino: s?.destino || "ignorar",
            variavelId: s?.variavelId ? String(s.variavelId) : "",
            novaVariavelNome: col,
            novaVariavelTipo: "numeric",
            novaVariavelUnidade: "",
            tipoVisitaId: s?.tipoVisitaId ? String(s.tipoVisitaId) : "",
            novoTipoVisitaNome: "",
          };
        }),
      );
      setValidation(null);
      setConfirmed(null);
      setStep(2);
    } catch (e) {
      setError(e);
    } finally {
      setAnalyzing(false);
    }
  };

  const buildPayload = () => {
    const novasVariaveis: Array<{
      nome: string;
      dataType: Exclude<DataType, "calculated">;
      unidade?: string;
    }> = [];
    const novosTiposVisita: Array<{ nome: string }> = [];

    const mapeamento = mappings.map((m) => {
      const base: Record<string, unknown> = {
        coluna: m.coluna,
        destino: m.destino,
      };
      if (m.destino === "variavel") {
        if (m.variavelId === "__new__") {
          const nome = m.novaVariavelNome.trim() || m.coluna;
          base.novaVariavelNome = nome;
          if (!novasVariaveis.some((nv) => nv.nome === nome)) {
            novasVariaveis.push({
              nome,
              dataType: m.novaVariavelTipo,
              ...(m.novaVariavelUnidade.trim()
                ? { unidade: m.novaVariavelUnidade.trim() }
                : {}),
            });
          }
        } else if (m.variavelId) {
          base.variavelId = Number(m.variavelId);
        }

        if (layout === "wide") {
          if (m.tipoVisitaId === "__new__" && m.novoTipoVisitaNome.trim()) {
            const nome = m.novoTipoVisitaNome.trim();
            base.novoTipoVisitaNome = nome;
            if (!novosTiposVisita.some((nt) => nt.nome === nome)) {
              novosTiposVisita.push({ nome });
            }
          } else if (m.tipoVisitaId) {
            base.tipoVisitaId = Number(m.tipoVisitaId);
          }
        }
      }
      return base;
    });

    const createsStructure =
      permitirCriarEstrutura ||
      novasVariaveis.length > 0 ||
      novosTiposVisita.length > 0;

    return {
      sessionId: analysis?.sessionId,
      ...(aba ? { aba } : {}),
      layout,
      politicaConflito,
      pularLinhasInvalidas,
      ...(tipoVisitaPadraoId
        ? { tipoVisitaPadraoId: Number(tipoVisitaPadraoId) }
        : {}),
      ...(dataVisitaPadrao ? { dataVisitaPadrao } : {}),
      permitirCriarEstrutura: createsStructure,
      mapeamento,
      ...(novasVariaveis.length > 0 ? { novasVariaveis } : {}),
      ...(novosTiposVisita.length > 0 ? { novosTiposVisita } : {}),
    };
  };

  const handleValidate = async () => {
    setError(null);
    setValidating(true);
    try {
      const result = await request<ImportValidationResult>(
        `/estudos/${study.id}/importacao/validar`,
        {
          method: "POST",
          body: buildPayload(),
        },
      );
      setValidation(result);
      setStep(3);
    } catch (e) {
      setError(e);
    } finally {
      setValidating(false);
    }
  };

  const handleConfirm = async () => {
    setError(null);
    try {
      const result = (await write.mutateAsync({
        path: `/estudos/${study.id}/importacao/confirmar`,
        method: "POST",
        body: buildPayload(),
      })) as Record<string, unknown>;
      setConfirmed(result || {});
    } catch (e) {
      setError(e);
    }
  };

  const updateMapping = (
    idx: number,
    patch: Partial<ColumnMappingDraft>,
  ) => {
    setMappings((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const resetWizard = () => {
    setStep(1);
    setFile(null);
    setAnalysis(null);
    setValidation(null);
    setConfirmed(null);
    setError(null);
  };

  return (
    <>
      <div className="subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "wizard"}
          className={tab === "wizard" ? "active" : ""}
          onClick={() => setTab("wizard")}
        >
          <FileSpreadsheet size={15} className="inline mr-1" />
          Nova importação
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "logs"}
          className={tab === "logs" ? "active" : ""}
          onClick={() => setTab("logs")}
        >
          <History size={15} className="inline mr-1" />
          Histórico de importações
        </button>
      </div>

      {tab === "logs" ? (
        <section className="panel">
          <h2 className="mb-4">Histórico de importações</h2>
          <QueryState query={logs}>
            {logs.data?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Arquivo</th>
                      <th>Layout</th>
                      <th>Responsável</th>
                      <th>Resumo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.data.map((log) => (
                      <tr key={log.id}>
                        <td>{formatDate(log.createdAt)}</td>
                        <td>
                          <strong>
                            {log.nomeArquivo || log.arquivo || `Importação #${log.id}`}
                          </strong>
                        </td>
                        <td>{log.layout || "—"}</td>
                        <td>{log.usuarioNome || log.usuario?.nome || "—"}</td>
                        <td>
                          {[
                            log.participantesCriados != null
                              ? `${log.participantesCriados} participante(s)`
                              : null,
                            log.visitasCriadas != null
                              ? `${log.visitasCriadas} visita(s)`
                              : null,
                            log.medicoesCriadas != null
                              ? `${log.medicoesCriadas} medição(ões)`
                              : null,
                            log.linhasImportadas != null
                              ? `${log.linhasImportadas} linha(s)`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") ||
                            log.status ||
                            "Concluída"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Nenhuma importação registrada ainda" />
            )}
          </QueryState>
        </section>
      ) : (
        <section className="panel">
          <div className="wizard-steps" aria-label="Etapas da importação">
            {[
              [1, "1. Upload e análise"],
              [2, "2. Mapeamento interativo"],
              [3, "3. Validação e confirmação"],
            ].map(([n, label]) => (
              <span
                key={n}
                className={`wizard-step ${
                  step === n ? "active" : step > (n as number) ? "done" : ""
                }`}
              >
                {label}
              </span>
            ))}
          </div>

          <ErrorNotice error={error || write.error} />

          {step === 1 && (
            <>
              <h2>Enviar planilha de dados</h2>
              {!collecting && (
                <p className="notice warning mb-4">
                  A importação de dados só pode ser confirmada quando o estudo
                  está <strong>Em andamento</strong>.
                </p>
              )}
              <div className="notice">
                <div>
                  <strong>Orientações rápidas antes de enviar:</strong>
                  <ul className="mt-1 list-disc pl-5">
                    <li>Use apenas 1 linha de cabeçalho simples no topo.</li>
                    <li>
                      Remova rodapés de média, totais ou observações extras ao
                      final da tabela.
                    </li>
                    <li>
                      Inclua uma coluna identificadora do participante (código
                      ou nome).
                    </li>
                    <li>Formatos aceitos: Excel (.xlsx) ou CSV (.csv).</li>
                  </ul>
                  <div className="actions mt-3">
                    <button
                      type="button"
                      className="btn small secondary"
                      disabled={downloadingTemplate !== null}
                      onClick={() => void handleDownloadTemplate("long")}
                    >
                      {downloadingTemplate === "long" ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        <Download size={14} />
                      )}
                      Baixar modelo (Banco longo .xlsx)
                    </button>
                    <button
                      type="button"
                      className="btn small secondary"
                      disabled={downloadingTemplate !== null}
                      onClick={() => void handleDownloadTemplate("wide")}
                    >
                      {downloadingTemplate === "wide" ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        <Download size={14} />
                      )}
                      Baixar modelo (Banco largo .xlsx)
                    </button>
                  </div>
                </div>
              </div>

              <div className="field mt-5">
                <label htmlFor="import-file-input">
                  Selecione o arquivo (.xlsx ou .csv)
                </label>
                <input
                  id="import-file-input"
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={!file || analyzing}
                  onClick={() => void handleAnalyze()}
                >
                  {analyzing ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Upload size={16} />
                  )}
                  {analyzing ? "Analisando planilha…" : "Analisar planilha"}
                </button>
              </div>
            </>
          )}

          {step === 2 && analysis && (
            <>
              <div className="section-heading">
                <div>
                  <h2>Mapeamento de colunas</h2>
                  <p className="muted text-sm">
                    {analysis.totalLinhas} linha(s) encontrada(s) ·{" "}
                    {analysis.colunas.length} coluna(s). Revise as sugestões
                    automáticas abaixo.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setStep(1)}
                >
                  Trocar arquivo
                </button>
              </div>

              <div className="option-grid mb-5">
                {analysis.abas && analysis.abas.length > 1 && (
                  <div className="field">
                    <label htmlFor="import-aba">Aba da planilha</label>
                    <select
                      id="import-aba"
                      value={aba}
                      onChange={(e) => setAba(e.target.value)}
                    >
                      {analysis.abas.map((sheet) => {
                        const name = getSheetName(sheet);
                        return (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="import-layout">Layout da planilha</label>
                  <select
                    id="import-layout"
                    value={layout}
                    onChange={(e) =>
                      setLayout(e.target.value as "long" | "wide")
                    }
                  >
                    <option value="long">
                      Banco longo (1 linha por visita)
                    </option>
                    <option value="wide">
                      Banco largo (1 linha por participante)
                    </option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="import-conflict">Política de conflito</label>
                  <select
                    id="import-conflict"
                    value={politicaConflito}
                    onChange={(e) =>
                      setPoliticaConflito(
                        e.target.value as "pular" | "atualizar",
                      )
                    }
                  >
                    <option value="pular">
                      Pular medições já existentes
                    </option>
                    <option value="atualizar">
                      Atualizar medições já existentes
                    </option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="import-default-visit">
                    Tipo de visita padrão (opcional)
                  </label>
                  <select
                    id="import-default-visit"
                    value={tipoVisitaPadraoId}
                    onChange={(e) => setTipoVisitaPadraoId(e.target.value)}
                  >
                    <option value="">Usar coluna da planilha</option>
                    {orderedTypes.map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="import-default-date">
                    Data de visita padrão (opcional)
                  </label>
                  <input
                    id="import-default-date"
                    type="date"
                    value={dataVisitaPadrao}
                    onChange={(e) => setDataVisitaPadrao(e.target.value)}
                  />
                </div>
              </div>

              <div className="mb-5">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={pularLinhasInvalidas}
                    onChange={(e) => setPularLinhasInvalidas(e.target.checked)}
                  />
                  Ignorar linhas inválidas durante a importação
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={permitirCriarEstrutura}
                    onChange={(e) =>
                      setPermitirCriarEstrutura(e.target.checked)
                    }
                  />
                  Permitir criar novas variáveis ou tipos de visita diretamente
                  a partir desta planilha
                </label>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Coluna na planilha</th>
                      <th>Amostra</th>
                      <th>Destino</th>
                      <th>Configuração da variável</th>
                      {layout === "wide" && <th>Tipo de visita (wide)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {mappings.map((m, idx) => {
                      const samples = analysis.amostra
                        .slice(0, 2)
                        .map((row) => row[m.coluna])
                        .filter((v) => v != null && v !== "")
                        .map(String)
                        .join(", ");
                      return (
                        <tr key={m.coluna}>
                          <td>
                            <strong>{m.coluna}</strong>
                          </td>
                          <td className="muted text-xs">{samples || "—"}</td>
                          <td>
                            <select
                              aria-label={`Destino de ${m.coluna}`}
                              value={m.destino}
                              onChange={(e) =>
                                updateMapping(idx, {
                                  destino: e.target
                                    .value as ImportColumnTarget,
                                })
                              }
                            >
                              {Object.entries(targetLabels).map(
                                ([val, lbl]) => (
                                  <option key={val} value={val}>
                                    {lbl}
                                  </option>
                                ),
                              )}
                            </select>
                          </td>
                          <td>
                            {m.destino === "variavel" ? (
                              <div className="form-fields">
                                <select
                                  aria-label={`Variável para ${m.coluna}`}
                                  value={m.variavelId}
                                  onChange={(e) =>
                                    updateMapping(idx, {
                                      variavelId: e.target.value,
                                    })
                                  }
                                >
                                  <option value="">Selecione…</option>
                                  {orderedVars.map((v) => (
                                    <option key={v.id} value={String(v.id)}>
                                      {v.nome} ({typeLabels[v.dataType]})
                                    </option>
                                  ))}
                                  <option value="__new__">
                                    + Criar nova variável
                                  </option>
                                </select>
                                {m.variavelId === "__new__" && (
                                  <>
                                    <input
                                      aria-label={`Nome da nova variável para ${m.coluna}`}
                                      placeholder="Nome da nova variável"
                                      value={m.novaVariavelNome}
                                      onChange={(e) =>
                                        updateMapping(idx, {
                                          novaVariavelNome: e.target.value,
                                        })
                                      }
                                    />
                                    <select
                                      aria-label={`Tipo da nova variável para ${m.coluna}`}
                                      value={m.novaVariavelTipo}
                                      onChange={(e) =>
                                        updateMapping(idx, {
                                          novaVariavelTipo: e.target
                                            .value as Exclude<
                                            DataType,
                                            "calculated"
                                          >,
                                        })
                                      }
                                    >
                                      {(
                                        [
                                          "numeric",
                                          "integer",
                                          "text",
                                          "boolean",
                                          "choice",
                                        ] as const
                                      ).map((t) => (
                                        <option key={t} value={t}>
                                          {typeLabels[t]}
                                        </option>
                                      ))}
                                    </select>
                                    <input
                                      placeholder="Unidade (opcional)"
                                      value={m.novaVariavelUnidade}
                                      onChange={(e) =>
                                        updateMapping(idx, {
                                          novaVariavelUnidade: e.target.value,
                                        })
                                      }
                                    />
                                  </>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          {layout === "wide" && (
                            <td>
                              {m.destino === "variavel" ? (
                                <div className="form-fields">
                                  <select
                                    aria-label={`Tipo de visita para ${m.coluna}`}
                                    value={m.tipoVisitaId}
                                    onChange={(e) =>
                                      updateMapping(idx, {
                                        tipoVisitaId: e.target.value,
                                      })
                                    }
                                  >
                                    <option value="">Padrão</option>
                                    {orderedTypes.map((t) => (
                                      <option key={t.id} value={String(t.id)}>
                                        {t.nome}
                                      </option>
                                    ))}
                                    <option value="__new__">
                                      + Criar novo tipo de visita
                                    </option>
                                  </select>
                                  {m.tipoVisitaId === "__new__" && (
                                    <input
                                      placeholder="Nome do novo tipo de visita"
                                      value={m.novoTipoVisitaNome}
                                      onChange={(e) =>
                                        updateMapping(idx, {
                                          novoTipoVisitaNome: e.target.value,
                                        })
                                      }
                                    />
                                  )}
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setStep(1)}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={validating}
                  onClick={() => void handleValidate()}
                >
                  {validating ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : null}
                  {validating
                    ? "Validando planilha…"
                    : "Validar planilha (prévia)"}
                </button>
              </div>
            </>
          )}

          {step === 3 && validation && (
            <>
              {confirmed ? (
                <div className="empty">
                  <span className="empty-icon">
                    <CheckCircle2 size={28} />
                  </span>
                  <h3>Importação concluída com sucesso!</h3>
                  <p className="muted mt-2">
                    Os dados foram gravados no estudo e as variáveis calculadas
                    foram atualizadas.
                  </p>
                  <div className="actions justify-center mt-5">
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={resetWizard}
                    >
                      Importar outra planilha
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setTab("logs")}
                    >
                      Ver histórico
                    </button>
                  </div>
                </div>
              ) : (
                (() => {
                  const stats = getValidationStats(validation);
                  return (
                    <>
                      <h2>Relatório de pré-validação (dry-run)</h2>
                      <div className="stats-grid mt-5">
                        <div className="stat">
                          <div>
                            <p className="muted">Linhas válidas</p>
                            <strong>{stats.linhasValidas}</strong>
                          </div>
                        </div>
                        <div className="stat">
                          <div>
                            <p className="muted">Linhas com erro</p>
                            <strong>{stats.linhasComErro}</strong>
                          </div>
                        </div>
                        <div className="stat">
                          <div>
                            <p className="muted">Novos participantes estimados</p>
                            <strong>{stats.participantesNovosEstimados}</strong>
                          </div>
                        </div>
                        <div className="stat">
                          <div>
                            <p className="muted">Visitas estimadas</p>
                            <strong>{stats.visitasEstimadas}</strong>
                          </div>
                        </div>
                        <div className="stat">
                          <div>
                            <p className="muted">Medições estimadas</p>
                            <strong>{stats.medicoesEstimadas}</strong>
                          </div>
                        </div>
                      </div>

                      {(stats.novasVariaveisCriar > 0 ||
                        stats.novosTiposVisitaCriar > 0) && (
                        <p className="notice mt-4">
                          Ao confirmar, serão criados automaticamente{" "}
                          {[
                            stats.novasVariaveisCriar > 0
                              ? `${stats.novasVariaveisCriar} nova(s) variável(is)`
                              : null,
                            stats.novosTiposVisitaCriar > 0
                              ? `${stats.novosTiposVisitaCriar} novo(s) tipo(s) de visita`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" e ")}
                          .
                        </p>
                      )}

                      {validation.avisos && validation.avisos.length > 0 && (
                        <>
                          <h3 className="mb-3 mt-5">
                            Avisos de qualidade ({validation.totalAvisos ?? validation.avisos.length})
                          </h3>
                          <p className="muted text-xs mb-3">
                            Estes avisos não impedem a importação, mas merecem
                            conferência (valores fora da faixa esperada ou
                            variáveis obrigatórias ausentes).
                          </p>
                          <div className="table-wrap mb-5">
                            <table>
                              <thead>
                                <tr>
                                  <th>Linha</th>
                                  <th>Coluna</th>
                                  <th>Valor</th>
                                  <th>Aviso</th>
                                </tr>
                              </thead>
                              <tbody>
                                {validation.avisos.map((aviso, i) => (
                                  <tr
                                    key={`aviso-${aviso.linha}-${aviso.coluna}-${i}`}
                                  >
                                    <td>
                                      <strong>{aviso.linha}</strong>
                                    </td>
                                    <td>{aviso.coluna || "—"}</td>
                                    <td>
                                      {aviso.valor != null
                                        ? String(aviso.valor)
                                        : "—"}
                                    </td>
                                    <td>{aviso.mensagem}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}

                      {validation.erros?.length > 0 && (
                        <>
                          <h3 className="mb-3">
                            Erros encontrados ({validation.erros.length})
                          </h3>
                          <div className="table-wrap mb-5">
                            <table>
                              <thead>
                                <tr>
                                  <th>Linha</th>
                                  <th>Coluna</th>
                                  <th>Valor</th>
                                  <th>Mensagem</th>
                                </tr>
                              </thead>
                              <tbody>
                                {validation.erros.map((err, i) => (
                                  <tr key={`${err.linha}-${err.coluna}-${i}`}>
                                    <td>
                                      <strong>{err.linha}</strong>
                                    </td>
                                    <td>{err.coluna || "—"}</td>
                                    <td>
                                      {err.valor != null
                                        ? String(err.valor)
                                        : "—"}
                                    </td>
                                    <td>{err.mensagem}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}

                      {!collecting && (
                        <p className="notice warning">
                          Para confirmar e gravar os dados, o estudo precisa
                          estar com status <strong>Em andamento</strong>.
                        </p>
                      )}

                      <div className="form-actions">
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={write.isPending}
                          onClick={() => setStep(2)}
                        >
                          Ajustar mapeamento
                        </button>
                        <button
                          type="button"
                          className="btn"
                          disabled={
                            !collecting ||
                            stats.linhasValidas === 0 ||
                            write.isPending
                          }
                          onClick={() => void handleConfirm()}
                        >
                          {write.isPending ? (
                            <LoaderCircle size={16} className="animate-spin" />
                          ) : null}
                          {write.isPending
                            ? "Importando dados…"
                            : "Confirmar importação"}
                        </button>
                      </div>
                    </>
                  );
                })()
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
