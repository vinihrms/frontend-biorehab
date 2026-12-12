import { useEffect, useId, useMemo, useState } from "react";
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Autocomplete, normalizeSearch } from "../../components/Autocomplete";
import {
  Brand,
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  QueryState,
  UnioesteLogo,
} from "../../components/ui";
import { publicCandidateSchema } from "../../domain/schemas";
import {
  active,
  candidateStatusLabels,
  dateOnly,
  formatDate,
  parseOptionsList,
  recruitmentFieldTypeLabels,
  sexLabels,
  type CandidateStatus,
  type ConsortMetrics,
  type Participant,
  type RecruitmentField,
  type RecruitmentFieldType,
  type RecruitmentForm,
  type StudyCandidate,
} from "../../domain/types";
import { ApiError, request } from "../../lib/api";
import { useResource, useWrite } from "../../lib/query";
import { useStudy } from "../studies/Studies";

const statusBadgeClass: Record<CandidateStatus, string> = {
  PENDENTE: "badge-warn",
  CONTATADO: "badge-info",
  APROVADO: "badge-success",
  RECUSADO: "badge-danger",
};

function formatAnswer(val: unknown): string {
  if (val == null || val === "") return "—";
  if (typeof val === "boolean") return val ? "Sim" : "Não";
  if (Array.isArray(val)) return val.join("; ");
  return String(val);
}

function isCandidateConverted(c: StudyCandidate): boolean {
  return Boolean(
    c.participacaoEstudoId != null ||
      c.participanteId != null ||
      c.participacaoId != null ||
      c.convertidoEm != null ||
      c.convertido === true ||
      c.participante != null ||
      c.participacaoEstudo != null,
  );
}

function onlyDigits(val?: string | null): string {
  return (val || "").replace(/\D/g, "");
}

function findPossibleParticipantMatches(
  candidate: StudyCandidate,
  participants: Participant[],
): Array<{ participant: Participant; reasons: string[]; score: number }> {
  const candName = normalizeSearch(candidate.nome);
  const candFirstToken = candName.split(/\s+/)[0] || "";
  const candPhone = onlyDigits(candidate.telefone);
  const candBirth = candidate.nascimento ? dateOnly(candidate.nascimento) : "";

  const matches: Array<{
    participant: Participant;
    reasons: string[];
    score: number;
  }> = [];

  for (const p of participants) {
    const pName = normalizeSearch(p.nome || "");
    const pPhone = onlyDigits(p.telefone);
    const pBirth = p.nascimento ? dateOnly(p.nascimento) : "";

    const reasons: string[] = [];
    let score = 0;

    if (candPhone.length >= 10 && pPhone === candPhone) {
      reasons.push("mesmo telefone");
      score += 4;
    }
    if (candBirth && pBirth === candBirth) {
      reasons.push("mesma data de nascimento");
      score += 3;
    }
    if (
      candName.length >= 3 &&
      (pName === candName ||
        pName.startsWith(`${candName} `) ||
        candName.startsWith(`${pName} `) ||
        (candFirstToken.length >= 3 &&
          (pName === candFirstToken || pName.startsWith(`${candFirstToken} `))))
    ) {
      reasons.push("nome compatível");
      score += pName === candName ? 3 : 2;
    }

    if (score > 0) {
      matches.push({ participant: p, reasons, score });
    }
  }

  return matches
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.participant.nome || "").localeCompare(b.participant.nome || ""),
    )
    .slice(0, 5);
}

export function RecruitmentPage() {
  const { study, manage, canLink, planning, collecting } = useStudy();
  const write = useWrite();

  const closed =
    study.status === "COLETA_ENCERRADA" || study.status === "ARQUIVADO";
  const canConfigure = manage && (planning || collecting);

  const formQuery = useQuery({
    queryKey: ["api", `/estudos/${study.id}/recrutamento`],
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await request<RecruitmentForm>(
          `/estudos/${study.id}/recrutamento`,
          { signal },
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });

  const [statusFilter, setStatusFilter] = useState<string>("");
  const candidatesQuery = useResource<StudyCandidate[]>(
    `/estudos/${study.id}/candidatos${statusFilter ? `?status=${statusFilter}` : ""}`,
  );
  const consortQuery = useQuery({
    queryKey: ["api", `/estudos/${study.id}/recrutamento/consort`],
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await request<ConsortMetrics>(
          `/estudos/${study.id}/recrutamento/consort`,
          { signal },
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });

  const [ativo, setAtivo] = useState(true);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tcleVersao, setTcleVersao] = useState("v1.0");
  const [tcleTexto, setTcleTexto] = useState("");
  const [tcleUrl, setTcleUrl] = useState("");
  const [campos, setCampos] = useState<
    Array<RecruitmentField & { opcoesText: string }>
  >([]);
  const [initialized, setInitialized] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [editCandidate, setEditCandidate] = useState<StudyCandidate | null>(
    null,
  );
  const [editStatus, setEditStatus] = useState<CandidateStatus>("PENDENTE");
  const [editNotes, setEditNotes] = useState("");
  const [viewAnswers, setViewAnswers] = useState<StudyCandidate | null>(null);
  const [convertedIds, setConvertedIds] = useState<string[]>([]);
  const [convertCandidate, setConvertCandidate] =
    useState<StudyCandidate | null>(null);
  const [convertMode, setConvertMode] = useState<"new" | "existing">("new");
  const [selectedParticipantId, setSelectedParticipantId] = useState("");
  const [autoKey, setAutoKey] = useState(0);

  const participantsQuery = useQuery({
    queryKey: ["api", "/participantes"],
    enabled: Boolean(convertCandidate),
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        const res = await request<Participant[]>("/participantes", { signal });
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  const activeParticipants = useMemo(
    () => active(participantsQuery.data),
    [participantsQuery.data],
  );

  const participantOptions = useMemo(
    () =>
      activeParticipants
        .filter((p) => Boolean(p.nome))
        .map((p) => ({
          value: String(p.id),
          label: p.nome || `Participante #${p.id}`,
          description: [
            `Nasc.: ${formatDate(p.nascimento)}`,
            p.telefone ? `Tel.: ${p.telefone}` : null,
            sexLabels[p.sexo],
          ]
            .filter(Boolean)
            .join(" · "),
        })),
    [activeParticipants],
  );

  const possibleMatches = useMemo(
    () =>
      convertCandidate
        ? findPossibleParticipantMatches(convertCandidate, activeParticipants)
        : [],
    [convertCandidate, activeParticipants],
  );

  const openConvertModal = (c: StudyCandidate) => {
    setConvertCandidate(c);
    setConvertMode("new");
    setSelectedParticipantId("");
    setAutoKey((k) => k + 1);
    write.reset();
  };

  useEffect(() => {
    if (formQuery.isPending) return;
    if (formQuery.data) {
      setAtivo(Boolean(formQuery.data.ativo));
      setTitulo(formQuery.data.titulo || study.nome);
      setDescricao(formQuery.data.descricao || "");
      setTcleVersao(formQuery.data.tcleVersao || "v1.0");
      setTcleTexto(formQuery.data.tcleTexto || "");
      setTcleUrl(formQuery.data.tcleUrl || "");
      setCampos(
        (formQuery.data.camposTriagem || []).map((c) => ({
          ...c,
          opcoesText: (c.opcoes || []).join(", "),
        })),
      );
      setInitialized(true);
    } else if (!initialized) {
      setAtivo(true);
      setTitulo(`Inscrição — ${study.nome}`);
      setDescricao(study.descricao || "");
      setTcleVersao("v1.0");
      setTcleTexto("");
      setTcleUrl("");
      setCampos([]);
      setInitialized(true);
    }
  }, [formQuery.data, formQuery.isPending, initialized, study.descricao, study.nome]);

  const publicUrl = formQuery.data?.tokenPublico
    ? `${window.location.origin}/recrutamento/${formQuery.data.tokenPublico}`
    : "";

  const addField = () => {
    setCampos((prev) => [
      ...prev,
      {
        id: `campo_${Date.now()}_${prev.length + 1}`,
        label: "",
        tipo: "text",
        obrigatorio: false,
        opcoes: [],
        opcoesText: "",
      },
    ]);
  };

  const updateField = (
    idx: number,
    patch: Partial<RecruitmentField & { opcoesText: string }>,
  ) => {
    setCampos((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeField = (idx: number) => {
    setCampos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    const camposTriagem: RecruitmentField[] = campos
      .filter((c) => c.label.trim().length > 0)
      .map((c) => ({
        id: c.id,
        label: c.label.trim(),
        tipo: c.tipo,
        obrigatorio: c.obrigatorio,
        ...(c.tipo === "choice" || c.tipo === "multi_choice"
          ? { opcoes: parseOptionsList(c.opcoesText) }
          : {}),
      }));
    await write.mutateAsync({
      path: `/estudos/${study.id}/recrutamento`,
      method: "PUT",
      body: {
        ativo,
        titulo: titulo.trim() || study.nome,
        descricao: descricao.trim() || undefined,
        tcleVersao: tcleVersao.trim() || "v1.0",
        tcleTexto: tcleTexto.trim() || null,
        tcleUrl: tcleUrl.trim() || null,
        camposTriagem,
      },
    });
    setSavedNotice("Formulário público salvo com sucesso.");
  };

  const copyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const fieldLabelMap = new Map(
    (formQuery.data?.camposTriagem || []).map((c) => [c.id, c.label]),
  );

  return (
    <>
      <section className="panel mb-6">
        <div className="section-heading">
          <div>
            <p className="eyebrow">DIVULGAÇÃO</p>
            <h2>Link público de recrutamento</h2>
            <p className="muted text-sm">
              Compartilhe um formulário público para interessados se inscreverem
              e responderem à triagem inicial.
            </p>
          </div>
          {canConfigure && formQuery.data?.tokenPublico && (
            <ConfirmAction
              path={`/estudos/${study.id}/recrutamento/regenerar-token`}
              method="POST"
              label="Regenerar link"
              description="O link público atual deixará de funcionar imediatamente e um novo endereço será gerado."
            />
          )}
        </div>

        <QueryState query={formQuery}>
          {publicUrl && (
            <div className="field mb-5">
              <label htmlFor="public-recruitment-url">
                Endereço público para divulgação
              </label>
              <div className="copy-box">
                <input
                  id="public-recruitment-url"
                  readOnly
                  value={publicUrl}
                />
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => void copyLink()}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? "Copiado!" : "Copiar link"}
                </button>
              </div>
            </div>
          )}

          {canConfigure ? (
            <form onSubmit={(e) => void handleSaveForm(e)}>
              <div className="form-fields">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={ativo}
                    onChange={(e) => setAtivo(e.target.checked)}
                  />
                  <strong>Formulário ativo</strong> — aceitando novas inscrições
                  públicas
                </label>

                <div className="field">
                  <label htmlFor="rec-titulo">Título do formulário</label>
                  <input
                    id="rec-titulo"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ex.: Voluntários para estudo de reabilitação"
                  />
                </div>

                <div className="field">
                  <label htmlFor="rec-descricao">
                    Descrição / orientações para o voluntário (opcional)
                  </label>
                  <textarea
                    id="rec-descricao"
                    rows={3}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                  />
                </div>

                <div className="panel">
                  <h3>Termo de Consentimento Livre e Esclarecido (TCLE)</h3>
                  <p className="muted text-xs mb-3">
                    Exibido com aceite obrigatório antes do envio da inscrição
                    pública (LGPD Art. 7º e 11).
                  </p>
                  <div className="form-fields">
                    <div className="option-grid">
                      <div className="field">
                        <label htmlFor="rec-tcle-versao">Versão do TCLE</label>
                        <input
                          id="rec-tcle-versao"
                          value={tcleVersao}
                          maxLength={30}
                          onChange={(e) => setTcleVersao(e.target.value)}
                          placeholder="v1.0"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="rec-tcle-url">
                          Link para PDF completo do TCLE (opcional)
                        </label>
                        <input
                          id="rec-tcle-url"
                          type="url"
                          value={tcleUrl}
                          maxLength={500}
                          onChange={(e) => setTcleUrl(e.target.value)}
                          placeholder="https://..."
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="rec-tcle-texto">
                        Texto / resumo do TCLE exibido ao voluntário (opcional)
                      </label>
                      <textarea
                        id="rec-tcle-texto"
                        rows={4}
                        value={tcleTexto}
                        onChange={(e) => setTcleTexto(e.target.value)}
                        placeholder="Descreva objetivos da pesquisa, finalidade dos dados clínicos e direitos de revogação pela LGPD..."
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="section-heading">
                    <div>
                      <h3>Perguntas de triagem</h3>
                      <p className="muted text-xs">
                        Além dos dados básicos (nome, telefone, email, sexo e
                        nascimento), adicione perguntas de elegibilidade.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn small secondary"
                      onClick={addField}
                    >
                      <Plus size={15} />
                      Adicionar pergunta
                    </button>
                  </div>

                  {campos.length === 0 ? (
                    <p className="muted text-sm">
                      Nenhuma pergunta de triagem extra adicionada.
                    </p>
                  ) : (
                    <div className="form-fields">
                      {campos.map((campo, idx) => (
                        <div className="panel" key={campo.id}>
                          <div className="section-heading">
                            <strong>Pergunta #{idx + 1}</strong>
                            <button
                              type="button"
                              className="btn small danger-ghost"
                              onClick={() => removeField(idx)}
                            >
                              <Trash2 size={14} />
                              Remover
                            </button>
                          </div>
                          <div className="form-fields">
                            <div className="field">
                              <label htmlFor={`campo-label-${idx}`}>
                                Enunciado da pergunta
                              </label>
                              <input
                                id={`campo-label-${idx}`}
                                placeholder="Ex.: Possui dor no joelho há mais de 3 meses?"
                                value={campo.label}
                                onChange={(e) =>
                                  updateField(idx, { label: e.target.value })
                                }
                              />
                            </div>
                            <div className="option-grid">
                              <div className="field">
                                <label htmlFor={`campo-tipo-${idx}`}>
                                  Tipo de resposta
                                </label>
                                <select
                                  id={`campo-tipo-${idx}`}
                                  value={campo.tipo}
                                  onChange={(e) =>
                                    updateField(idx, {
                                      tipo: e.target
                                        .value as RecruitmentFieldType,
                                    })
                                  }
                                >
                                  {Object.entries(
                                    recruitmentFieldTypeLabels,
                                  ).map(([val, lbl]) => (
                                    <option key={val} value={val}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <label className="checkbox mt-5">
                                <input
                                  type="checkbox"
                                  checked={campo.obrigatorio}
                                  onChange={(e) =>
                                    updateField(idx, {
                                      obrigatorio: e.target.checked,
                                    })
                                  }
                                />
                                Resposta obrigatória
                              </label>
                            </div>
                            {(campo.tipo === "choice" ||
                              campo.tipo === "multi_choice") && (
                              <div className="field">
                                <label htmlFor={`campo-opcoes-${idx}`}>
                                  Opções (separadas por vírgula)
                                </label>
                                <input
                                  id={`campo-opcoes-${idx}`}
                                  placeholder="Ex.: Direito, Esquerdo, Bilateral"
                                  value={campo.opcoesText}
                                  onChange={(e) =>
                                    updateField(idx, {
                                      opcoesText: e.target.value,
                                    })
                                  }
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <ErrorNotice error={write.error} />
              {savedNotice && (
                <p className="notice success" role="status">
                  {savedNotice}
                </p>
              )}
              <div className="form-actions">
                <button className="btn" disabled={write.isPending}>
                  {write.isPending ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <RefreshCw size={16} />
                  )}
                  Salvar configuração de recrutamento
                </button>
              </div>
            </form>
          ) : formQuery.data ? (
            <p className="muted">
              Status do formulário:{" "}
              <strong>{formQuery.data.ativo ? "Ativo" : "Inativo"}</strong> ·{" "}
              {formQuery.data.camposTriagem?.length || 0} pergunta(s) de
              triagem.
            </p>
          ) : (
            <p className="muted">
              O formulário público ainda não foi configurado por um responsável.
            </p>
          )}
        </QueryState>
      </section>

      <section className="panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">TRIAGEM</p>
            <h2>Fila de candidatos interessados</h2>
          </div>
          <label>
            Status{" "}
            <select
              aria-label="Filtrar candidatos por status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Todos</option>
              {Object.entries(candidateStatusLabels).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>
          </label>
        </div>

        {consortQuery.data && (
          <div className="panel mb-4">
            <p className="eyebrow">MÉTRICAS CONSORT (RETENÇÃO LGPD)</p>
            <dl className="consort-funnel">
              <div className="consort-metric">
                <dt>Total inscritos</dt>
                <dd>{consortQuery.data.inscritos}</dd>
              </div>
              <div className="consort-metric metric-success">
                <dt>Aprovados</dt>
                <dd>{consortQuery.data.aprovados}</dd>
              </div>
              <div className="consort-metric metric-warn">
                <dt>Recusados</dt>
                <dd>{consortQuery.data.recusados}</dd>
              </div>
              <div className="consort-metric metric-muted">
                <dt>Expurgados (retenção)</dt>
                <dd>
                  {consortQuery.data.expurgados}
                  {consortQuery.data.ultimoExpurgoEm
                    ? ` (último em ${formatDate(consortQuery.data.ultimoExpurgoEm)})`
                    : ""}
                </dd>
              </div>
            </dl>
          </div>
        )}

        <QueryState query={candidatesQuery}>
          {candidatesQuery.data?.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Candidato</th>
                    <th>Contato</th>
                    <th>Perfil</th>
                    <th>Status</th>
                    <th>Notas de contato</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {candidatesQuery.data.map((c) => {
                    const convertedKey = `${study.id}-${c.id}`;
                    const converted =
                      isCandidateConverted(c) ||
                      convertedIds.includes(convertedKey);
                    return (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.nome}</strong>
                          <p className="muted text-xs">
                            Inscrito em {formatDate(c.createdAt)}
                          </p>
                        </td>
                        <td>
                          <div>{c.telefone || "—"}</div>
                          {c.email && (
                            <div className="muted text-xs">{c.email}</div>
                          )}
                        </td>
                        <td>
                          <div>{sexLabels[c.sexo]}</div>
                          <div className="muted text-xs">
                            Nasc.: {formatDate(c.nascimento)}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${statusBadgeClass[c.status] || ""}`}
                          >
                            {candidateStatusLabels[c.status] || c.status}
                          </span>
                          {converted && (
                            <p className="muted text-xs mt-1">
                              Convertido em participante
                            </p>
                          )}
                        </td>
                        <td className="whitespace-pre-wrap">
                          {c.notasContato || "—"}
                        </td>
                        <td>
                          <div className="actions">
                            <button
                              className="btn small secondary"
                              onClick={() => setViewAnswers(c)}
                            >
                              Triagem
                            </button>
                            {canLink && !closed && (
                              <>
                                <button
                                  className="btn small secondary"
                                  onClick={() => {
                                    setEditCandidate(c);
                                    setEditStatus(c.status);
                                    setEditNotes(c.notasContato || "");
                                    write.reset();
                                  }}
                                >
                                  Atualizar
                                </button>
                                {collecting && c.status !== "RECUSADO" && (
                                  <button
                                    type="button"
                                    className="btn small"
                                    disabled={converted}
                                    title={
                                      converted
                                        ? "Candidato já convertido em participante"
                                        : undefined
                                    }
                                    onClick={() => openConvertModal(c)}
                                  >
                                    {converted
                                      ? "Já convertido"
                                      : "Converter em participante"}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Nenhum candidato encontrado">
              Quando voluntários se inscreverem pelo link público, eles
              aparecerão aqui para triagem.
            </Empty>
          )}
        </QueryState>
      </section>

      {convertCandidate && (
        <Modal
          wide
          title={`Converter candidato · ${convertCandidate.nome}`}
          onClose={() => {
            if (!write.isPending) setConvertCandidate(null);
          }}
        >
          <div className="form-fields">
            <div className="panel">
              <div className="text-sm">
                <strong>{convertCandidate.nome}</strong>
              </div>
              <p className="muted text-xs mt-1">
                {sexLabels[convertCandidate.sexo]} · Nasc.:{" "}
                {formatDate(convertCandidate.nascimento)}
                {convertCandidate.telefone
                  ? ` · Tel.: ${convertCandidate.telefone}`
                  : ""}
              </p>
            </div>

            {possibleMatches.length > 0 && (
              <div className="notice warning" style={{ marginBlock: 0 }}>
                <div className="w-full">
                  <strong>
                    Possível cadastro já existente encontrado no sistema:
                  </strong>
                  <ul className="mt-2 space-y-2">
                    {possibleMatches.map(({ participant: p, reasons }) => {
                      const isPicked =
                        convertMode === "existing" &&
                        selectedParticipantId === String(p.id);
                      return (
                        <li
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f0dfba]"
                        >
                          <div className="text-xs">
                            <strong className="text-sm">{p.nome}</strong>
                            <div>
                              Nasc.: {formatDate(p.nascimento)}
                              {p.telefone ? ` · Tel.: ${p.telefone}` : ""} ·{" "}
                              <em>{reasons.join(", ")}</em>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`btn small ${isPicked ? "" : "secondary"}`}
                            onClick={() => {
                              setConvertMode("existing");
                              setSelectedParticipantId(String(p.id));
                              setAutoKey((k) => k + 1);
                            }}
                          >
                            <Link2 size={14} />
                            {isPicked ? "Selecionado" : "Usar este cadastro"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            )}

            <fieldset>
              <legend>Como deseja vincular este candidato ao estudo?</legend>
              <div className="option-grid">
                <label
                  className={`option-card ${convertMode === "new" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="convert-mode"
                    checked={convertMode === "new"}
                    onChange={() => {
                      setConvertMode("new");
                      setSelectedParticipantId("");
                    }}
                  />
                  <div>
                    <strong>Criar novo participante</strong>
                    <p className="muted text-xs mt-1">
                      Cria um novo cadastro civil com os dados preenchidos no
                      formulário e vincula ao estudo.
                    </p>
                  </div>
                </label>
                <label
                  className={`option-card ${convertMode === "existing" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="convert-mode"
                    checked={convertMode === "existing"}
                    onChange={() => setConvertMode("existing")}
                  />
                  <div>
                    <strong>Vincular a participante existente</strong>
                    <p className="muted text-xs mt-1">
                      Reaproveita um cadastro já existente no sistema para
                      evitar duplicidade.
                    </p>
                  </div>
                </label>
              </div>
            </fieldset>

            {convertMode === "existing" && (
              <div className="field">
                <label htmlFor="convert-existing-participant">
                  Buscar participante já cadastrado
                </label>
                <Autocomplete
                  key={autoKey}
                  id="convert-existing-participant"
                  options={participantOptions}
                  value={selectedParticipantId}
                  onChange={setSelectedParticipantId}
                  onBlur={() => {}}
                  loading={participantsQuery.isPending}
                  placeholder="Digite pelo menos 2 caracteres do nome completo…"
                />
                <p className="field-help">
                  O cadastro civil existente será preservado, vinculando o
                  participante ao estudo com o TCLE aceito na inscrição.
                </p>
              </div>
            )}
          </div>

          <ErrorNotice error={write.error} />

          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={write.isPending}
              onClick={() => setConvertCandidate(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              disabled={
                write.isPending ||
                (convertMode === "existing" && !selectedParticipantId)
              }
              onClick={() => {
                const candidate = convertCandidate;
                const convertedKey = `${study.id}-${candidate.id}`;
                write.mutate(
                  {
                    path: `/estudos/${study.id}/candidatos/${candidate.id}/converter`,
                    method: "POST",
                    body:
                      convertMode === "existing"
                        ? { participanteId: Number(selectedParticipantId) }
                        : {},
                  },
                  {
                    onSuccess: () => {
                      setConvertedIds((prev) =>
                        prev.includes(convertedKey)
                          ? prev
                          : [...prev, convertedKey],
                      );
                      setConvertCandidate(null);
                    },
                  },
                );
              }}
            >
              {write.isPending
                ? "Processando…"
                : convertMode === "existing"
                  ? "Vincular participante existente"
                  : "Converter em participante"}
            </button>
          </div>
        </Modal>
      )}

      {viewAnswers && (
        <Modal
          title={`Respostas de triagem · ${viewAnswers.nome}`}
          onClose={() => setViewAnswers(null)}
        >
          {viewAnswers.respostasTriagem &&
          Object.keys(viewAnswers.respostasTriagem).length > 0 ? (
            <dl className="details-grid">
              {Object.entries(viewAnswers.respostasTriagem).map(
                ([key, val]) => (
                  <div key={key}>
                    <dt>{fieldLabelMap.get(key) || key}</dt>
                    <dd>{formatAnswer(val)}</dd>
                  </div>
                ),
              )}
            </dl>
          ) : (
            <p className="muted">Nenhuma resposta de triagem registrada.</p>
          )}
        </Modal>
      )}

      {editCandidate && (
        <Modal
          title={`Atualizar candidato · ${editCandidate.nome}`}
          onClose={() => {
            if (!write.isPending) setEditCandidate(null);
          }}
        >
          <div className="form-fields">
            <div className="field">
              <label htmlFor="cand-status">Status da triagem</label>
              <select
                id="cand-status"
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as CandidateStatus)
                }
              >
                {Object.entries(candidateStatusLabels).map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="cand-notes">Notas de contato</label>
              <textarea
                id="cand-notes"
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Ex.: Contato realizado via WhatsApp, agendada avaliação inicial."
              />
            </div>
          </div>
          <ErrorNotice error={write.error} />
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={write.isPending}
              onClick={() => setEditCandidate(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              disabled={write.isPending}
              onClick={() =>
                write.mutate(
                  {
                    path: `/estudos/${study.id}/candidatos/${editCandidate.id}`,
                    method: "PATCH",
                    body: {
                      status: editStatus,
                      notasContato: editNotes,
                    },
                  },
                  { onSuccess: () => setEditCandidate(null) },
                )
              }
            >
              {write.isPending ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

interface PublicCandidateValues {
  nome: string;
  telefone: string;
  email: string;
  sexo: "MASCULINO" | "FEMININO" | "OUTRO";
  nascimento: string;
  aceiteTcle: boolean;
}

export function PublicRecruitmentPage() {
  const { tokenPublico } = useParams();
  const id = useId();
  const [submitted, setSubmitted] = useState(false);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [triageError, setTriageError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);

  const formQuery = useQuery({
    queryKey: ["public", `/public/recrutamento/${tokenPublico}`],
    enabled: Boolean(tokenPublico),
    retry: false,
    queryFn: ({ signal }) =>
      request<RecruitmentForm>(`/public/recrutamento/${tokenPublico}`, {
        public: true,
        signal,
      }),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PublicCandidateValues>({
    resolver: zodResolver(publicCandidateSchema) as never,
    defaultValues: {
      nome: "",
      telefone: "",
      email: "",
      sexo: "FEMININO",
      nascimento: "",
      aceiteTcle: false,
    },
  });

  const toggleMulti = (fieldId: string, opt: string) => {
    setAnswers((prev) => {
      const current = Array.isArray(prev[fieldId])
        ? (prev[fieldId] as string[])
        : [];
      const next = current.includes(opt)
        ? current.filter((x) => x !== opt)
        : [...current, opt];
      return { ...prev, [fieldId]: next };
    });
  };

  const onSubmit = async (values: PublicCandidateValues) => {
    setTriageError(null);
    setSubmitError(null);
    const campos = formQuery.data?.camposTriagem || [];
    const respostasTriagem: Record<string, unknown> = {};
    for (const campo of campos) {
      const raw = answers[campo.id];
      if (campo.tipo === "multi_choice") {
        const list = Array.isArray(raw) ? raw : [];
        if (campo.obrigatorio && list.length === 0) {
          setTriageError(`Selecione ao menos uma opção em "${campo.label}".`);
          return;
        }
        respostasTriagem[campo.id] = list;
      } else if (campo.tipo === "boolean") {
        if (campo.obrigatorio && raw !== "true" && raw !== "false") {
          setTriageError(`Responda à pergunta obrigatória "${campo.label}".`);
          return;
        }
        if (raw === "true" || raw === "false") {
          respostasTriagem[campo.id] = raw === "true";
        }
      } else if (campo.tipo === "numeric") {
        const str = String(raw ?? "").trim();
        if (campo.obrigatorio && !str) {
          setTriageError(`Preencha o campo obrigatório "${campo.label}".`);
          return;
        }
        if (str) {
          const num = Number(str);
          if (!Number.isFinite(num)) {
            setTriageError(`Informe um número válido em "${campo.label}".`);
            return;
          }
          respostasTriagem[campo.id] = num;
        }
      } else {
        const str = String(raw ?? "").trim();
        if (campo.obrigatorio && !str) {
          setTriageError(`Preencha o campo obrigatório "${campo.label}".`);
          return;
        }
        if (str) respostasTriagem[campo.id] = str;
      }
    }

    try {
      await request(`/public/recrutamento/${tokenPublico}/inscricoes`, {
        method: "POST",
        public: true,
        body: {
          nome: values.nome,
          telefone: values.telefone.trim() || null,
          email: values.email.trim() || null,
          sexo: values.sexo,
          nascimento: values.nascimento,
          aceiteTcle: true,
          respostasTriagem,
        },
      });
      setSubmitted(true);
    } catch (e) {
      setSubmitError(e);
    }
  };

  return (
    <div className="auth-background">
      <div className="public-card">
        <div className="auth-brand-header">
          <Brand showSubtitle />
          <UnioesteLogo className="auth-unioeste-logo" />
        </div>
        {formQuery.isPending ? (
          <div className="loading" role="status">
            <LoaderCircle className="animate-spin" /> Carregando formulário…
          </div>
        ) : formQuery.error || !formQuery.data ? (
          <div className="mt-6">
            <h1>Formulário indisponível</h1>
            <p className="muted my-4">
              Este link de recrutamento não está ativo ou não foi encontrado.
            </p>
            <ErrorNotice error={formQuery.error} />
          </div>
        ) : submitted ? (
          <>
            <div className="success-mark">✓</div>
            <h1>Inscrição enviada!</h1>
            <p className="muted my-5">
              Obrigado pelo interesse em participar de{" "}
              <strong>{formQuery.data.titulo}</strong>. Nossa equipe de pesquisa
              analisará seus dados e entrará em contato em breve.
            </p>
          </>
        ) : (
          <>
            <p className="eyebrow mt-8">RECRUTAMENTO DE VOLUNTÁRIOS</p>
            <h1>{formQuery.data.titulo}</h1>
            {formQuery.data.descricao && (
              <p className="muted my-4 whitespace-pre-wrap">
                {formQuery.data.descricao}
              </p>
            )}

            <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-6">
              <div className="form-fields">
                <div className="field">
                  <label htmlFor={`${id}-nome`}>Nome completo</label>
                  <input
                    id={`${id}-nome`}
                    placeholder="Seu nome completo"
                    disabled={isSubmitting}
                    aria-invalid={!!errors.nome}
                    {...register("nome")}
                  />
                  <span className={errors.nome ? "field-error" : "field-help"}>
                    {errors.nome?.message || ""}
                  </span>
                </div>

                <div className="option-grid">
                  <div className="field">
                    <label htmlFor={`${id}-telefone`}>
                      Telefone / WhatsApp (opcional)
                    </label>
                    <input
                      id={`${id}-telefone`}
                      type="tel"
                      placeholder="Somente números com DDD"
                      disabled={isSubmitting}
                      aria-invalid={!!errors.telefone}
                      {...register("telefone")}
                    />
                    <span
                      className={errors.telefone ? "field-error" : "field-help"}
                    >
                      {errors.telefone?.message || "10 a 15 dígitos com DDD."}
                    </span>
                  </div>
                  <div className="field">
                    <label htmlFor={`${id}-email`}>Email (opcional)</label>
                    <input
                      id={`${id}-email`}
                      type="email"
                      placeholder="voce@exemplo.com"
                      disabled={isSubmitting}
                      aria-invalid={!!errors.email}
                      {...register("email")}
                    />
                    <span
                      className={errors.email ? "field-error" : "field-help"}
                    >
                      {errors.email?.message || ""}
                    </span>
                  </div>
                </div>

                <div className="option-grid">
                  <div className="field">
                    <label htmlFor={`${id}-sexo`}>Sexo</label>
                    <select
                      id={`${id}-sexo`}
                      disabled={isSubmitting}
                      {...register("sexo")}
                    >
                      {Object.entries(sexLabels).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`${id}-nascimento`}>
                      Data de nascimento
                    </label>
                    <input
                      id={`${id}-nascimento`}
                      type="date"
                      disabled={isSubmitting}
                      aria-invalid={!!errors.nascimento}
                      {...register("nascimento")}
                    />
                    <span
                      className={
                        errors.nascimento ? "field-error" : "field-help"
                      }
                    >
                      {errors.nascimento?.message || ""}
                    </span>
                  </div>
                </div>

                {formQuery.data.camposTriagem?.map((campo) => (
                  <div className="field" key={campo.id}>
                    <label htmlFor={`${id}-t-${campo.id}`}>
                      {campo.label}
                      {campo.obrigatorio ? " *" : ""}
                    </label>
                    {campo.tipo === "boolean" ? (
                      <select
                        id={`${id}-t-${campo.id}`}
                        value={String(answers[campo.id] ?? "")}
                        disabled={isSubmitting}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [campo.id]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Selecione…</option>
                        <option value="true">Sim</option>
                        <option value="false">Não</option>
                      </select>
                    ) : campo.tipo === "choice" ? (
                      <select
                        id={`${id}-t-${campo.id}`}
                        value={String(answers[campo.id] ?? "")}
                        disabled={isSubmitting}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [campo.id]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Selecione…</option>
                        {(campo.opcoes || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : campo.tipo === "multi_choice" ? (
                      <div>
                        {(campo.opcoes || []).map((opt) => (
                          <label className="checkbox" key={opt}>
                            <input
                              type="checkbox"
                              checked={
                                Array.isArray(answers[campo.id]) &&
                                (answers[campo.id] as string[]).includes(opt)
                              }
                              disabled={isSubmitting}
                              onChange={() => toggleMulti(campo.id, opt)}
                            />
                            {opt}
                          </label>
                        ))}
                      </div>
                    ) : campo.tipo === "numeric" ? (
                      <input
                        id={`${id}-t-${campo.id}`}
                        type="number"
                        step="any"
                        disabled={isSubmitting}
                        value={String(answers[campo.id] ?? "")}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [campo.id]: e.target.value,
                          }))
                        }
                      />
                    ) : (
                      <input
                        id={`${id}-t-${campo.id}`}
                        type="text"
                        disabled={isSubmitting}
                        value={String(answers[campo.id] ?? "")}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [campo.id]: e.target.value,
                          }))
                        }
                      />
                    )}
                  </div>
                ))}

                <div className="panel">
                  <p className="eyebrow">
                    CONSENTIMENTO LGPD · TCLE{" "}
                    {formQuery.data.tcleVersao || "v1.0"}
                    {formQuery.data.estudoCaae
                      ? ` · CAAE ${formQuery.data.estudoCaae}`
                      : ""}
                  </p>
                  <p className="muted text-sm mt-2 whitespace-pre-wrap">
                    {formQuery.data.tcleTexto ||
                      "Declaro que compreendi os objetivos desta triagem de pesquisa científica, autorizo o tratamento dos meus dados pessoais e de saúde exclusivamente para avaliação de elegibilidade e contato pela equipe do estudo, podendo revogar meu consentimento a qualquer momento."}
                  </p>
                  {formQuery.data.tcleUrl && (
                    <p className="mt-2">
                      <a
                        className="text-link"
                        href={formQuery.data.tcleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Ler documento completo do TCLE
                      </a>
                    </p>
                  )}
                  <label className="checkbox mt-3">
                    <input
                      type="checkbox"
                      disabled={isSubmitting}
                      aria-invalid={!!errors.aceiteTcle}
                      {...register("aceiteTcle")}
                    />
                    <span>
                      Li e aceito o Termo de Consentimento Livre e Esclarecido
                      (TCLE) *
                    </span>
                  </label>
                  {errors.aceiteTcle && (
                    <span className="field-error">
                      {errors.aceiteTcle.message}
                    </span>
                  )}
                </div>
              </div>

              {triageError && (
                <p role="alert" className="notice error">
                  {triageError}
                </p>
              )}
              <ErrorNotice error={submitError} />
              <div className="form-actions">
                <button className="btn" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <LoaderCircle size={17} className="animate-spin" />
                  ) : (
                    <UserPlus size={16} />
                  )}
                  Enviar inscrição
                  {!isSubmitting && <ArrowRight size={16} />}
                </button>
              </div>
            </form>
          </>
        )}
        <p className="auth-footer">BIOREHAB LAB · RECRUTAMENTO DE PESQUISA</p>
      </div>
    </div>
  );
}
