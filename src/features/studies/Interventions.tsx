import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Layers,
  Plus,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  QueryState,
  SchemaForm,
} from "../../components/ui";
import {
  emergencyUnblindSchema,
  groupSchema,
  interventionSchema,
} from "../../domain/schemas";
import {
  dateOnly,
  formatDate,
  today,
  type AllocationsResponse,
  type GroupAllocation,
  type InterventionRecord,
  type Participation,
  type StudyGroup,
} from "../../domain/types";
import { ApiError, request } from "../../lib/api";
import { useResource, useWrite } from "../../lib/query";
import { useStudy } from "./Studies";

function InterventionSessionsModal({
  participation,
  groupName,
  readOnly,
  onClose,
}: {
  participation: Participation;
  groupName?: string;
  readOnly: boolean;
  onClose: () => void;
}) {
  const path = `/participacoes/${participation.id}/intervencoes`;
  const query = useResource<InterventionRecord[]>(path);
  const [edit, setEdit] = useState<InterventionRecord | "new" | null>(null);
  const write = useWrite();

  return (
    <Modal
      title={`Sessões de intervenção · ${participation.codigo}`}
      wide
      onClose={onClose}
    >
      <div className="section-heading">
        <div>
          <h3>{participation.participante?.nome || participation.codigo}</h3>
          <p className="muted text-sm">
            Grupo: <strong>{groupName || "Não definido"}</strong>
          </p>
        </div>
        {!readOnly && !participation.tcleRevogadoEm && (
          <button className="btn small" onClick={() => setEdit("new")}>
            <Plus size={15} />
            Nova sessão
          </button>
        )}
      </div>
      {participation.tcleRevogadoEm && (
        <p className="notice error mb-4">
          Consentimento (TCLE) revogado em{" "}
          {formatDate(participation.tcleRevogadoEm)} — novas sessões de
          intervenção estão bloqueadas.
        </p>
      )}

      <QueryState query={query}>
        {query.data?.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Notas da sessão</th>
                  {!readOnly && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {query.data.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{formatDate(item.data)}</strong>
                    </td>
                    <td className="whitespace-pre-wrap">
                      {item.notas || "—"}
                    </td>
                    {!readOnly && (
                      <td>
                        <div className="actions">
                          <button
                            className="btn small secondary"
                            onClick={() => setEdit(item)}
                          >
                            Editar
                          </button>
                          <ConfirmAction
                            path={`${path}/${item.id}`}
                            description="A sessão de intervenção será excluída."
                          />
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Nenhuma sessão registrada">
            {readOnly
              ? "Este participante não possui sessões de intervenção registradas."
              : "Clique em Nova sessão para registrar a aplicação da intervenção."}
          </Empty>
        )}
      </QueryState>

      {edit && !readOnly && (
        <Modal
          title={edit === "new" ? "Nova sessão de intervenção" : "Editar sessão"}
          onClose={() => {
            if (!write.isPending) setEdit(null);
          }}
        >
          <SchemaForm
            schema={interventionSchema}
            fields={[
              { name: "data", label: "Data da sessão", type: "date" },
              {
                name: "notas",
                label: "Notas / protocolo aplicado (opcional)",
                type: "textarea",
              },
            ]}
            initial={
              edit === "new"
                ? { data: today(), notas: "" }
                : { data: dateOnly(edit.data), notas: edit.notas || "" }
            }
            onCancel={() => setEdit(null)}
            onSubmit={async (v) => {
              await write.mutateAsync({
                path: edit === "new" ? path : `${path}/${edit.id}`,
                method: edit === "new" ? "POST" : "PATCH",
                body: { data: v.data, notas: v.notas || undefined },
              });
              setEdit(null);
            }}
          />
        </Modal>
      )}
    </Modal>
  );
}

function BatchAllocationModal({
  studyId,
  participations,
  groups,
  existingMap,
  onClose,
}: {
  studyId: number;
  participations: Participation[];
  groups: StudyGroup[];
  existingMap: Map<number, GroupAllocation>;
  onClose: () => void;
}) {
  const [drafts, setDrafts] = useState<
    Record<number, { grupoEstudoId: string; observacoes: string }>
  >(() =>
    Object.fromEntries(
      participations.map((p) => {
        const current = existingMap.get(p.id);
        return [
          p.id,
          {
            grupoEstudoId: current ? String(current.grupoEstudoId) : "",
            observacoes: current?.observacoes || "",
          },
        ];
      }),
    ),
  );
  const write = useWrite();

  const handleSave = async () => {
    const alocacoes = Object.entries(drafts)
      .filter(([, val]) => val.grupoEstudoId !== "")
      .map(([partId, val]) => ({
        participacaoEstudoId: Number(partId),
        grupoEstudoId: Number(val.grupoEstudoId),
        ...(val.observacoes.trim()
          ? { observacoes: val.observacoes.trim() }
          : {}),
      }));
    if (alocacoes.length === 0) return;
    await write.mutateAsync({
      path: `/estudos/${studyId}/alocacoes/lote`,
      method: "POST",
      body: { alocacoes },
    });
    onClose();
  };

  return (
    <Modal
      title="Alocação em lote"
      wide
      onClose={() => {
        if (!write.isPending) onClose();
      }}
    >
      <p className="muted mb-4">
        Defina os grupos de alocação de múltiplos participantes de uma só vez.
        Linhas sem grupo selecionado não serão enviadas.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Participante</th>
              <th>Grupo</th>
              <th>Observações (opcional)</th>
            </tr>
          </thead>
          <tbody>
            {participations.map((p) => (
              <tr key={p.id}>
                <td>
                  <span className="code">{p.codigo}</span>
                  <div className="mt-1">
                    <strong>{p.participante?.nome || p.codigo}</strong>
                  </div>
                </td>
                <td>
                  <select
                    aria-label={`Grupo de ${p.codigo}`}
                    value={drafts[p.id]?.grupoEstudoId || ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [p.id]: {
                          ...prev[p.id],
                          grupoEstudoId: e.target.value,
                        },
                      }))
                    }
                  >
                    <option value="">Não alocar</option>
                    {groups.map((g) => (
                      <option key={g.id} value={String(g.id)}>
                        {g.nome}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    aria-label={`Observações de ${p.codigo}`}
                    placeholder="Opcional"
                    value={drafts[p.id]?.observacoes || ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [p.id]: {
                          ...prev[p.id],
                          observacoes: e.target.value,
                        },
                      }))
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ErrorNotice error={write.error} />
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={write.isPending}
          onClick={onClose}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="btn"
          disabled={
            write.isPending ||
            Object.values(drafts).every((d) => !d.grupoEstudoId)
          }
          onClick={() => void handleSave()}
        >
          {write.isPending ? "Salvando…" : "Salvar alocações em lote"}
        </button>
      </div>
    </Modal>
  );
}

export function InterventionsPage() {
  const { study, manage, planning, collecting, isInterventionist, canReveal } =
    useStudy();
  const write = useWrite();

  const [editGroup, setEditGroup] = useState<StudyGroup | "new" | null>(null);
  const [allocating, setAllocating] = useState<Participation | null>(null);
  const [allocGroupId, setAllocGroupId] = useState("");
  const [allocNotes, setAllocNotes] = useState("");
  const [batchOpen, setBatchOpen] = useState(false);
  const [sessionsTarget, setSessionsTarget] = useState<{
    participation: Participation;
    groupName?: string;
  } | null>(null);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revealConfirmText, setRevealConfirmText] = useState("");
  const [revealChecked, setRevealChecked] = useState(false);

  const isBlindedActive = Boolean(
    study.estudoCego && !study.cegamentoQuebradoEm,
  );
  const isRevealed = Boolean(study.estudoCego && study.cegamentoQuebradoEm);
  const canViewGroups =
    !isBlindedActive || isInterventionist || (manage && planning);
  const shouldFetchAllocations =
    !isBlindedActive || isInterventionist || canReveal;

  const groupsPath = `/estudos/${study.id}/grupos`;
  const groups = useQuery({
    queryKey: ["api", groupsPath],
    enabled: canViewGroups,
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await request<StudyGroup[]>(groupsPath, { signal });
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
  });
  const participants = useResource<Participation[]>(
    `/estudos/${study.id}/participantes`,
  );

  const allocationsQuery = useQuery({
    queryKey: ["api", `/estudos/${study.id}/alocacoes`],
    enabled: shouldFetchAllocations,
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await request<AllocationsResponse>(
          `/estudos/${study.id}/alocacoes`,
          { signal },
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
  });

  const hasInterventionWriteRole =
    (!study.estudoCego && (manage || isInterventionist)) ||
    (isBlindedActive && isInterventionist);
  const canManageAllocations = collecting && hasInterventionWriteRole;

  const canTriggerReveal =
    canReveal &&
    isBlindedActive &&
    (study.status === "COLETA_ENCERRADA" || study.status === "ARQUIVADO");

  const allocationList = allocationsQuery.data?.alocacoes || [];
  const allocationByParticipation = new Map<number, GroupAllocation>(
    allocationList.map((a) => [a.participacaoEstudoId, a]),
  );

  const resolveGroup = (alloc?: GroupAllocation) =>
    alloc?.grupoEstudo ||
    alloc?.grupo ||
    groups.data?.find((g) => g.id === alloc?.grupoEstudoId);

  const openAllocate = (p: Participation) => {
    const existing = allocationByParticipation.get(p.id);
    setAllocGroupId(existing ? String(existing.grupoEstudoId) : "");
    setAllocNotes(existing?.observacoes || "");
    write.reset();
    setAllocating(p);
  };

  return (
    <>
      <section className="panel mb-6">
        <div className="section-heading">
          <div>
            <p className="eyebrow">DESENHO DO ESTUDO</p>
            <h2>Grupos e métodos</h2>
            <p className="muted text-sm">
              Defina os braços/grupos do estudo e a descrição de cada protocolo
              de intervenção ou controle.
            </p>
          </div>
          {manage && planning && (
            <button className="btn" onClick={() => setEditGroup("new")}>
              <Plus size={17} />
              Novo grupo
            </button>
          )}
        </div>
        {manage && !planning && canViewGroups && (
          <p className="notice">
            A criação e edição de grupos fica disponível enquanto o estudo está
            em planejamento.
          </p>
        )}
        {!canViewGroups ? (
          <div className="notice warning">
            <EyeOff size={18} />
            <span>
              Os grupos e descrições dos métodos ficam protegidos enquanto o
              cegamento estiver ativo, até a revelação oficial do estudo.
            </span>
          </div>
        ) : (
          <QueryState query={groups}>
            {groups.data?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Grupo</th>
                      <th>Descrição do método</th>
                      {manage && planning && <th>Ações</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {groups.data.map((g) => (
                      <tr key={g.id}>
                        <td>
                          <strong>{g.nome}</strong>
                        </td>
                        <td className="whitespace-pre-wrap">
                          {g.descricaoMetodo || "—"}
                        </td>
                        {manage && planning && (
                          <td>
                            <div className="actions">
                              <button
                                className="btn small secondary"
                                onClick={() => setEditGroup(g)}
                              >
                                Editar
                              </button>
                              <ConfirmAction
                                path={`${groupsPath}/${g.id}`}
                                description="O grupo será removido do planejamento do estudo."
                              />
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Nenhum grupo cadastrado">
                {manage && planning
                  ? "Crie os grupos do estudo (ex.: Grupo Intervenção, Grupo Controle)."
                  : "Nenhum grupo foi configurado para este estudo."}
              </Empty>
            )}
          </QueryState>
        )}
      </section>

      <section className="panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">CEGAMENTO E INTERVENÇÕES</p>
            <h2>Alocações e registros de intervenção</h2>
          </div>
          <div className="actions">
            {canManageAllocations &&
              (participants.data?.length ?? 0) > 0 &&
              (groups.data?.length ?? 0) > 0 && (
                <button
                  className="btn secondary"
                  onClick={() => setBatchOpen(true)}
                >
                  <Layers size={16} />
                  Alocar em lote
                </button>
              )}
            {canReveal && isBlindedActive && (
              <button
                className="btn secondary"
                onClick={() => {
                  write.reset();
                  setEmergencyOpen(true);
                }}
              >
                <AlertTriangle size={16} />
                Quebra emergencial individual
              </button>
            )}
            {canTriggerReveal && (
              <button
                className="btn danger"
                onClick={() => {
                  setRevealConfirmText("");
                  setRevealChecked(false);
                  write.reset();
                  setRevealOpen(true);
                }}
              >
                <Eye size={16} />
                Revelar cegamento do estudo
              </button>
            )}
          </div>
        </div>

        {isRevealed && (
          <div className="notice success">
            <Eye size={18} />
            <span>
              <strong>Cegamento revelado</strong> em{" "}
              {formatDate(study.cegamentoQuebradoEm)}. As alocações e sessões de
              intervenção estão disponíveis em modo leitura para toda a equipe.
            </span>
          </div>
        )}

        {hasInterventionWriteRole && !collecting && (
          <p className="notice">
            Alocações e registros de intervenção ficam disponíveis enquanto o
            estudo está em andamento.
          </p>
        )}

        {isBlindedActive && !isInterventionist ? (
          <>
            <div className="notice warning">
              <EyeOff size={18} />
              <div>
                <strong>Estudo Cego Ativo — alocações protegidas</strong>
                <p className="mt-1">
                  As alocações de grupo e sessões de intervenção são visíveis
                  exclusivamente ao papel de Intervencionista até o encerramento
                  da coleta e revelação oficial do cegamento.
                </p>
              </div>
            </div>

            {canReveal && (
              <>
                {!canTriggerReveal && (
                  <p className="muted text-sm mt-3">
                    A revelação completa do cegamento ficará disponível quando o
                    estudo estiver com status{" "}
                    <strong>Coleta encerrada</strong> ou{" "}
                    <strong>Arquivado</strong>.
                  </p>
                )}

                <h3 className="mt-6 mb-3">
                  Quebras emergenciais individuais registradas
                </h3>
                <QueryState query={allocationsQuery}>
                  {allocationList.length > 0 ? (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Participante</th>
                            <th>Grupo revelado</th>
                            <th>Quebrado em</th>
                            <th>Responsável</th>
                            <th>Motivo registrado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allocationList.map((a) => {
                            const part =
                              a.participacaoEstudo ||
                              a.participacao ||
                              participants.data?.find(
                                (p) => p.id === a.participacaoEstudoId,
                              );
                            const grp = resolveGroup(a);
                            return (
                              <tr key={a.id}>
                                <td>
                                  <span className="code">
                                    {part?.codigo || `#${a.participacaoEstudoId}`}
                                  </span>
                                  {part?.participante?.nome && (
                                    <div className="mt-1">
                                      <strong>{part.participante.nome}</strong>
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <span className="badge badge-danger">
                                    {grp?.nome || `Grupo #${a.grupoEstudoId}`}
                                  </span>
                                </td>
                                <td>{formatDate(a.quebradoEm)}</td>
                                <td>{a.quebradoPorNome || "—"}</td>
                                <td>{a.motivoQuebra || "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <Empty title="Nenhuma quebra emergencial registrada">
                      Todas as alocações permanecem cegas.
                    </Empty>
                  )}
                </QueryState>
              </>
            )}
          </>
        ) : (
          <QueryState query={participants}>
            <QueryState query={allocationsQuery}>
              {participants.data?.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Participante</th>
                        <th>Grupo de alocação</th>
                        <th>Método</th>
                        <th>Observações</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {participants.data.map((p) => {
                        const alloc = allocationByParticipation.get(p.id);
                        const grp = resolveGroup(alloc);
                        return (
                          <tr key={p.id}>
                            <td>
                              <span className="code">{p.codigo}</span>
                            </td>
                            <td>
                              <strong>{p.participante?.nome || p.codigo}</strong>
                            </td>
                            <td>
                              {grp ? (
                                <span className="badge badge-info">
                                  {grp.nome}
                                </span>
                              ) : (
                                <span className="muted">Não alocado</span>
                              )}
                            </td>
                            <td className="whitespace-pre-wrap">
                              {grp?.descricaoMetodo || "—"}
                            </td>
                            <td>{alloc?.observacoes || "—"}</td>
                            <td>
                              <div className="actions">
                                {canManageAllocations && (
                                  <button
                                    className="btn small secondary"
                                    disabled={!groups.data?.length}
                                    onClick={() => openAllocate(p)}
                                  >
                                    {alloc ? "Alterar grupo" : "Alocar grupo"}
                                  </button>
                                )}
                                {alloc && (
                                  <button
                                    className="btn small"
                                    onClick={() =>
                                      setSessionsTarget({
                                        participation: p,
                                        groupName: grp?.nome,
                                      })
                                    }
                                  >
                                    <Users size={14} />
                                    Sessões
                                  </button>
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
                <Empty title="Nenhum participante vinculado ao estudo">
                  Vincule participantes na aba Participantes para gerenciar
                  alocações e intervenções.
                </Empty>
              )}
            </QueryState>
          </QueryState>
        )}
      </section>

      {editGroup && (
        <Modal
          title={editGroup === "new" ? "Novo grupo" : "Editar grupo"}
          onClose={() => {
            if (!write.isPending) setEditGroup(null);
          }}
        >
          <SchemaForm
            schema={groupSchema}
            fields={[
              {
                name: "nome",
                label: "Nome do grupo",
                placeholder: "Ex.: Grupo Intervenção",
              },
              {
                name: "descricaoMetodo",
                label: "Descrição do método (opcional)",
                type: "textarea",
                help: "Descreva a intervenção ou protocolo de controle aplicado a este grupo.",
              },
            ]}
            initial={
              editGroup === "new"
                ? { nome: "", descricaoMetodo: "" }
                : {
                    nome: editGroup.nome,
                    descricaoMetodo: editGroup.descricaoMetodo || "",
                  }
            }
            onCancel={() => setEditGroup(null)}
            onSubmit={async (v) => {
              await write.mutateAsync({
                path:
                  editGroup === "new"
                    ? groupsPath
                    : `${groupsPath}/${editGroup.id}`,
                method: editGroup === "new" ? "POST" : "PATCH",
                body: {
                  nome: v.nome,
                  descricaoMetodo: v.descricaoMetodo || undefined,
                },
              });
              setEditGroup(null);
            }}
          />
        </Modal>
      )}

      {allocating && (
        <Modal
          title={`Alocar participante · ${allocating.codigo}`}
          onClose={() => {
            if (!write.isPending) setAllocating(null);
          }}
        >
          <p className="muted mb-4">
            {allocating.participante?.nome || allocating.codigo}
          </p>
          <div className="form-fields">
            <div className="field">
              <label htmlFor="alloc-group-select">Grupo do estudo</label>
              <select
                id="alloc-group-select"
                value={allocGroupId}
                onChange={(e) => setAllocGroupId(e.target.value)}
              >
                <option value="">Selecione um grupo…</option>
                {groups.data?.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="alloc-notes">Observações (opcional)</label>
              <textarea
                id="alloc-notes"
                rows={3}
                value={allocNotes}
                onChange={(e) => setAllocNotes(e.target.value)}
              />
            </div>
          </div>
          <ErrorNotice error={write.error} />
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={write.isPending}
              onClick={() => setAllocating(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              disabled={!allocGroupId || write.isPending}
              onClick={() =>
                write.mutate(
                  {
                    path: `/estudos/${study.id}/alocacoes`,
                    method: "POST",
                    body: {
                      participacaoEstudoId: allocating.id,
                      grupoEstudoId: Number(allocGroupId),
                      ...(allocNotes.trim()
                        ? { observacoes: allocNotes.trim() }
                        : {}),
                    },
                  },
                  { onSuccess: () => setAllocating(null) },
                )
              }
            >
              {write.isPending ? "Salvando…" : "Salvar alocação"}
            </button>
          </div>
        </Modal>
      )}

      {batchOpen && participants.data && groups.data && (
        <BatchAllocationModal
          studyId={study.id}
          participations={participants.data}
          groups={groups.data}
          existingMap={allocationByParticipation}
          onClose={() => setBatchOpen(false)}
        />
      )}

      {sessionsTarget && (
        <InterventionSessionsModal
          participation={sessionsTarget.participation}
          groupName={sessionsTarget.groupName}
          readOnly={
            !canManageAllocations ||
            Boolean(sessionsTarget.participation.tcleRevogadoEm)
          }
          onClose={() => setSessionsTarget(null)}
        />
      )}

      {emergencyOpen && (
        <Modal
          title="Quebra emergencial individual"
          onClose={() => {
            if (!write.isPending) setEmergencyOpen(false);
          }}
        >
          <div className="notice error">
            <ShieldAlert size={18} />
            <span>
              Esta ação revelará o grupo apenas para o voluntário selecionado e
              será registrada permanentemente no histórico de auditoria.
            </span>
          </div>
          <SchemaForm
            schema={emergencyUnblindSchema}
            fields={[
              {
                name: "participacaoEstudoId",
                label: "Participante",
                type: "select",
                options: (participants.data || []).map((p) => ({
                  value: String(p.id),
                  label: p.participante?.nome
                    ? `${p.codigo} — ${p.participante.nome}`
                    : p.codigo,
                })),
              },
              {
                name: "motivo",
                label: "Motivo clínico / justificativa",
                type: "textarea",
                help: "Obrigatório (mínimo 5 caracteres).",
              },
            ]}
            submitLabel="Confirmar quebra emergencial"
            onCancel={() => setEmergencyOpen(false)}
            onSubmit={async (v) => {
              await write.mutateAsync({
                path: `/estudos/${study.id}/alocacoes/${v.participacaoEstudoId}/quebrar-cegamento`,
                method: "POST",
                body: { motivo: v.motivo },
              });
              setEmergencyOpen(false);
            }}
          />
        </Modal>
      )}

      {revealOpen && (
        <Modal
          title="Revelar cegamento do estudo"
          onClose={() => {
            if (!write.isPending) setRevealOpen(false);
          }}
        >
          <div className="notice error">
            <ShieldAlert size={18} />
            <span>
              <strong>Ação irreversível:</strong> todas as alocações de grupo e
              registros de intervenção serão exibidos para toda a equipe do
              estudo.
            </span>
          </div>
          <div className="form-fields">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={revealChecked}
                onChange={(e) => setRevealChecked(e.target.checked)}
              />
              Confirmo que a coleta foi encerrada e autorizo a revelação do
              cegamento.
            </label>
            <div className="field">
              <label htmlFor="confirm-reveal-input">
                Digite <strong>REVELAR</strong> para confirmar
              </label>
              <input
                id="confirm-reveal-input"
                placeholder="REVELAR"
                value={revealConfirmText}
                onChange={(e) => setRevealConfirmText(e.target.value)}
              />
            </div>
          </div>
          <ErrorNotice error={write.error} />
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={write.isPending}
              onClick={() => setRevealOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={
                !revealChecked ||
                revealConfirmText.trim().toUpperCase() !== "REVELAR" ||
                write.isPending
              }
              onClick={() =>
                write.mutate(
                  {
                    path: `/estudos/${study.id}/revelar-cegamento`,
                    method: "POST",
                  },
                  { onSuccess: () => setRevealOpen(false) },
                )
              }
            >
              {write.isPending ? "Revelando…" : "Revelar cegamento"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
