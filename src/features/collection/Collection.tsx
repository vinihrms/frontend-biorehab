import { useState } from "react";
import { Link, useParams } from "react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  LoaderCircle,
  Plus,
  ShieldCheck,
} from "lucide-react";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  QueryState,
  SchemaForm,
  type Field,
} from "../../components/ui";
import {
  measurementBody,
  measurementSchema,
  visitSchema,
} from "../../domain/schemas";
import {
  dateOnly,
  formatDate,
  parseOptionsList,
  sexLabels,
  sortByOrder,
  today,
  variableOptions,
  visitStatusLabels,
  type Measurement,
  type Participation,
  type Variable,
  type Visit,
  type VisitStatus,
  type VisitType,
} from "../../domain/types";
import { useResource, useWrite } from "../../lib/query";
import { useStudy } from "../studies/Studies";

export function CollectionPage() {
  const { study, collecting, canCollect, isInterventionist } = useStudy();
  const { participantId, participationId } = useParams();
  const pId = Number(participantId);
  const partId = Number(participationId);
  const validParticipant =
    Boolean(participantId) && Number.isSafeInteger(pId) && pId > 0;
  const validParticipation =
    Boolean(participationId) && Number.isSafeInteger(partId) && partId > 0;
  const valid = validParticipant || validParticipation;
  const resourcePath = validParticipation
    ? `/estudos/${study.id}/participacoes/${partId}`
    : `/estudos/${study.id}/participantes/${pId}`;
  const participation = useResource<Participation>(resourcePath, valid);
  if (!valid) return <Empty title="Participante inválido" />;
  return (
    <>
      <Link to={`/estudos/${study.id}/participantes`} className="back-link">
        ← Voltar aos participantes
      </Link>
      <QueryState query={participation}>
        {participation.data && (
          <Visits
            participation={participation.data}
            collecting={collecting}
            canCollect={canCollect}
            isInterventionist={isInterventionist}
          />
        )}
      </QueryState>
    </>
  );
}

function visitStatusBadgeClass(status?: VisitStatus) {
  if (status === "VERIFICADA") return "badge-success";
  if (status === "CONCLUIDA") return "badge-info";
  return "badge-warn";
}

function isValueOutOfRange(v: Variable, rawVal?: string | number | null): boolean {
  if (v.dataType !== "numeric" && v.dataType !== "integer") return false;
  if (rawVal === null || rawVal === undefined || rawVal === "") return false;
  const num = Number(rawVal);
  if (!Number.isFinite(num)) return false;
  const min = v.valorMin != null ? Number(v.valorMin) : null;
  const max = v.valorMax != null ? Number(v.valorMax) : null;
  if (min !== null && Number.isFinite(min) && num < min) return true;
  if (max !== null && Number.isFinite(max) && num > max) return true;
  return false;
}

function formatRangeHelp(v: Variable): string | undefined {
  if (v.dataType !== "numeric" && v.dataType !== "integer") return undefined;
  const min = v.valorMin != null ? Number(v.valorMin) : null;
  const max = v.valorMax != null ? Number(v.valorMax) : null;
  if (min === null && max === null) return undefined;
  const unit = v.unidade ? ` ${v.unidade}` : "";
  const range =
    min !== null && max !== null
      ? `${min} a ${max}${unit}`
      : min !== null
        ? `mínimo ${min}${unit}`
        : `máximo ${max}${unit}`;
  return v.bloqueioLimite
    ? `Faixa permitida (obrigatória): ${range}.`
    : `Faixa esperada (alerta suave): ${range}.`;
}

function Visits({
  participation,
  collecting,
  canCollect,
  isInterventionist,
}: {
  participation: Participation;
  collecting: boolean;
  canCollect: boolean;
  isInterventionist: boolean;
}) {
  const { study, manage } = useStudy();
  const [trash, setTrash] = useState(false);
  const [edit, setEdit] = useState<Visit | "new" | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const path = `/participacoes/${participation.id}/visitas`;
  const query = useResource<Visit[]>(path + (trash ? "/excluidas" : ""));
  const types = useResource<VisitType[]>(`/estudos/${study.id}/tipos-visita`);
  const variables = useResource<Variable[]>(`/estudos/${study.id}/variaveis`);
  const write = useWrite();
  const consentRevoked = Boolean(participation.tcleRevogadoEm);
  const isAnonymized =
    participation.participanteId == null || Boolean(participation.anonimizadoEm);
  const participantSex =
    participation.participante?.sexo ?? participation.sexoCongelado ?? null;
  const canMutate =
    collecting && canCollect && !consentRevoked && !isAnonymized;
  const allowCreate = canMutate;
  const collectibleCount = (variables.data || []).filter(
    (v) => v.dataType !== "calculated",
  ).length;

  const changeVisitStatus = async (visit: Visit, status: VisitStatus) => {
    setStatusFeedback(null);
    await write.mutateAsync({
      path: `${path}/${visit.id}/status`,
      method: "PATCH",
      body: { status },
    });
    setStatusFeedback(
      `Visita "${visit.tipoVisita?.nome || visit.id}" marcada como ${visitStatusLabels[status]}.`,
    );
  };

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">
            {participation.codigo}
            {isAnonymized ? " · Anonimizado" : ""}
          </p>
          <h2>{participation.participante?.nome || participation.codigo}</h2>
          <div className="participant-summary-bar">
            {participantSex && (
              <span className="badge">{sexLabels[participantSex]}</span>
            )}
            {participation.tcleRevogadoEm ? (
              <span className="badge badge-danger">
                TCLE revogado ({formatDate(participation.tcleRevogadoEm)})
              </span>
            ) : participation.tcleAceitoEm ? (
              <span className="badge badge-info">
                TCLE aceito ({participation.tcleVersao || "v1.0"})
              </span>
            ) : (
              <span className="badge badge-warn">TCLE pendente</span>
            )}
            {isAnonymized && (
              <span className="badge badge-info">Somente leitura</span>
            )}
            {query.data && (
              <span className="badge">
                {query.data.length} visita(s) registrada(s)
              </span>
            )}
          </div>
        </div>
        <div className="actions">
          {canCollect && (
            <button
              className="btn secondary"
              onClick={() => {
                setTrash(!trash);
                setSelected(null);
              }}
            >
              {trash ? "Visitas ativas" : "Visitas excluídas"}
            </button>
          )}
          {allowCreate && !trash && (
            <button className="btn" onClick={() => setEdit("new")}>
              <Plus size={17} />
              Nova visita
            </button>
          )}
        </div>
      </div>
      {isAnonymized ? (
        <p className="notice">
          Participante anonimizado irreversivelmente após o arquivamento do
          estudo — visitas e medições permanecem em modo somente leitura.
        </p>
      ) : consentRevoked ? (
        <p className="notice error">
          Consentimento (TCLE) revogado em{" "}
          {formatDate(participation.tcleRevogadoEm)} — novas visitas, medições
          e edições estão bloqueadas.
          {participation.tcleMotivoRevogacao
            ? ` Motivo: ${participation.tcleMotivoRevogacao}`
            : ""}
        </p>
      ) : isInterventionist ? (
        <p className="notice warning">
          A coleta e edição de visitas/medições é exclusiva de coletores e
          avaliadores. Registre as sessões do participante na aba{" "}
          <Link
            className="text-link"
            to={`/estudos/${study.id}/intervencoes`}
          >
            Grupos e intervenções
          </Link>
          .
        </p>
      ) : !canCollect ? (
        <p className="notice">
          Seu papel permite apenas visualização das visitas e medições.
        </p>
      ) : !collecting ? (
        <p className="notice">
          Novas visitas e medições exigem estudo em andamento.
        </p>
      ) : null}
      <ErrorNotice error={write.error} />
      {statusFeedback && (
        <p className="notice success" role="status">
          {statusFeedback}
        </p>
      )}
      <QueryState query={query}>
        {query.data?.length ? (
          <div className="visit-list">
            {query.data.map((v) => {
              const visitStatus: VisitStatus = v.status ?? "RASCUNHO";
              const filledCount = v.medicoes?.length ?? null;
              return (
                <article
                  className={`visit-card visit-status-${visitStatus} ${selected === v.id ? "selected" : ""}`}
                  key={v.id}
                >
                  <div>
                    <p className="eyebrow">{formatDate(v.data)}</p>
                    <div className="actions">
                      <h3>{v.tipoVisita?.nome || `Visita ${v.id}`}</h3>
                      <span
                        className={`badge ${visitStatusBadgeClass(visitStatus)}`}
                      >
                        {visitStatusLabels[visitStatus]}
                      </span>
                      {filledCount !== null && collectibleCount > 0 && (
                        <span className="badge">
                          {filledCount}/{collectibleCount} variáveis
                        </span>
                      )}
                    </div>
                    <p className="muted whitespace-pre-wrap mt-1">
                      {v.notes || "Sem observações"}
                    </p>
                  </div>
                  <div className="actions">
                    {trash ? (
                      canMutate && (
                        <ConfirmAction
                          path={`${path}/${v.id}/restaurar`}
                          method="PATCH"
                          label="Restaurar"
                          description="A visita e suas medições ficarão acessíveis novamente."
                        />
                      )
                    ) : (
                      <>
                        <button
                          className="btn small"
                          onClick={() => setSelected(v.id)}
                        >
                          Medições
                        </button>
                        {canMutate && (
                          <>
                            {visitStatus === "RASCUNHO" && (
                              <button
                                type="button"
                                className="btn small secondary"
                                disabled={write.isPending}
                                onClick={() =>
                                  void changeVisitStatus(v, "CONCLUIDA")
                                }
                              >
                                <CheckCircle2 size={14} />
                                Concluir
                              </button>
                            )}
                            {manage && visitStatus !== "VERIFICADA" && (
                              <button
                                type="button"
                                className="btn small secondary"
                                disabled={write.isPending}
                                onClick={() =>
                                  void changeVisitStatus(v, "VERIFICADA")
                                }
                              >
                                <ShieldCheck size={14} />
                                Verificar
                              </button>
                            )}
                            {visitStatus !== "RASCUNHO" && (
                              <button
                                type="button"
                                className="btn small secondary"
                                disabled={write.isPending}
                                onClick={() =>
                                  void changeVisitStatus(v, "RASCUNHO")
                                }
                              >
                                Reabrir
                              </button>
                            )}
                            <button
                              className="btn small secondary"
                              onClick={() => setEdit(v)}
                            >
                              Editar
                            </button>
                            <ConfirmAction
                              path={`${path}/${v.id}`}
                              onDone={() => setSelected(null)}
                            />
                          </>
                        )}
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty
            title={
              trash ? "Nenhuma visita excluída" : "Nenhuma visita registrada"
            }
          />
        )}
      </QueryState>
      {selected && !trash && (
        <Measurements
          key={selected}
          visitId={selected}
          consentRevoked={consentRevoked}
        />
      )}
      {edit && canCollect && (
        <Modal
          title={edit === "new" ? "Nova visita" : "Editar visita"}
          onClose={() => {
            if (!write.isPending) setEdit(null);
          }}
        >
          <QueryState query={types}>
            <SchemaForm
              schema={visitSchema}
              fields={[
                {
                  name: "tipoVisitaId",
                  label: "Tipo de visita",
                  type: "select",
                  disabled: edit !== "new",
                  options: [
                    ...sortByOrder(types.data),
                    ...(edit !== "new" &&
                    edit.tipoVisita &&
                    !types.data?.some((t) => t.id === edit.tipoVisitaId)
                      ? [edit.tipoVisita]
                      : []),
                  ].map((t) => ({ value: String(t.id), label: t.nome })),
                },
                { name: "data", label: "Data da visita", type: "date" },
                {
                  name: "notes",
                  label: "Observações (opcional)",
                  type: "textarea",
                },
              ]}
              initial={
                edit === "new"
                  ? { data: today() }
                  : {
                      tipoVisitaId: String(edit.tipoVisitaId),
                      data: dateOnly(edit.data),
                      notes: edit.notes || "",
                    }
              }
              onCancel={() => setEdit(null)}
              onSubmit={async (v) => {
                await write.mutateAsync({
                  path: edit === "new" ? path : `${path}/${edit.id}`,
                  method: edit === "new" ? "POST" : "PATCH",
                  body: {
                    ...(edit === "new"
                      ? { tipoVisitaId: Number(v.tipoVisitaId) }
                      : {}),
                    data: v.data,
                    notes: v.notes,
                  },
                });
                setEdit(null);
              }}
            />
          </QueryState>
        </Modal>
      )}
    </>
  );
}

function MultiChoiceMeasurementForm({
  variable,
  initialValues,
  onSubmit,
  onCancel,
}: {
  variable: Variable;
  initialValues: string[];
  onSubmit: (values: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const options = variableOptions(variable);
  const [selected, setSelected] = useState<string[]>(initialValues);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggle = (opt: string) => {
    setValidationError(null);
    setSelected((prev) =>
      prev.includes(opt) ? prev.filter((item) => item !== opt) : [...prev, opt],
    );
  };

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setValidationError(null);
        setApiError(null);
        const parsed = measurementSchema(variable).safeParse({
          value: selected,
        });
        if (!parsed.success) {
          setValidationError(
            parsed.error.issues[0]?.message || "Selecione ao menos uma opção.",
          );
          return;
        }
        setSubmitting(true);
        try {
          await onSubmit(selected);
        } catch (err) {
          setApiError(err);
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <fieldset>
        <legend>
          {variable.unidade
            ? `Selecione as opções (${variable.unidade})`
            : "Selecione uma ou mais opções"}
        </legend>
        {options.map((opt) => (
          <label className="checkbox" key={opt}>
            <input
              type="checkbox"
              checked={selected.includes(opt)}
              disabled={submitting}
              onChange={() => toggle(opt)}
            />
            {opt}
          </label>
        ))}
      </fieldset>
      {validationError && (
        <p role="alert" className="field-error mt-2">
          {validationError}
        </p>
      )}
      <ErrorNotice error={apiError} />
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          Cancelar
        </button>
        <button className="btn" disabled={submitting}>
          {submitting ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : null}
          Salvar
          {!submitting && <ArrowRight size={16} />}
        </button>
      </div>
    </form>
  );
}

function formatMeasurementDisplay(v: Variable, m?: Measurement) {
  if (!m) return null;
  if (v.dataType === "choice" && v.allowMultiple) {
    if (Array.isArray(m.valorOpcoes) && m.valorOpcoes.length > 0) {
      return m.valorOpcoes.join("; ");
    }
    const parsed = parseOptionsList(m.valorText);
    if (parsed.length > 0) return parsed.join("; ");
  }
  const value = m.valorNum ?? m.valorText;
  if (value == null) return null;
  if (v.dataType === "boolean") {
    return value === "true" ? "Sim" : "Não";
  }
  return String(value);
}

function Measurements({
  visitId,
  consentRevoked = false,
}: {
  visitId: number;
  consentRevoked?: boolean;
}) {
  const { study, collecting, canCollect } = useStudy();
  const path = `/visitas/${visitId}/medicoes`;
  const [trash, setTrash] = useState(false);
  const [edit, setEdit] = useState<{
    variable: Variable;
    measurement?: Measurement;
  } | null>(null);
  const query = useResource<Measurement[]>(path);
  const deleted = useResource<Measurement[]>(`${path}/excluidas`);
  const variables = useResource<Variable[]>(`/estudos/${study.id}/variaveis`);
  const write = useWrite();

  const orderedVariables = sortByOrder(variables.data);
  const allVariables = [
    ...orderedVariables,
    ...(query.data || [])
      .filter((m) => !orderedVariables.some((v) => v.id === m.variavelId))
      .map((m) => m.variavel),
  ];
  const displayed = trash
    ? (deleted.data || []).map((m) => ({
        variable: m.variavel,
        measurement: m,
      }))
    : allVariables.map((v) => ({
        variable: v,
        measurement: query.data?.find((m) => m.variavelId === v.id),
      }));

  return (
    <section className="panel mt-7">
      <div className="section-heading">
        <div>
          <p className="eyebrow">COLETA DE DADOS</p>
          <h2>Medições da visita</h2>
        </div>
        {canCollect && (
          <button className="btn secondary" onClick={() => setTrash(!trash)}>
            {trash ? "Ver medições" : "Medições excluídas"}
          </button>
        )}
      </div>
      <QueryState query={variables}>
        <QueryState query={query}>
          <QueryState query={deleted}>
            {displayed.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Variável</th>
                      <th>Valor</th>
                      <th>Unidade</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayed.map(({ variable: v, measurement: m }) => {
                      const removed = deleted.data?.find(
                        (d) => d.variavelId === v.id,
                      );
                      const formatted = formatMeasurementDisplay(v, m);
                      const isCalculated = v.dataType === "calculated";
                      const outOfRange =
                        Boolean(m?.foraDaFaixa) ||
                        isValueOutOfRange(v, m?.valorNum);
                      return (
                        <tr key={v.id}>
                          <td>
                            <div className="actions">
                              <strong>{v.nome}</strong>
                              {v.obrigatoria && !isCalculated && (
                                <span className="badge badge-info">
                                  Obrigatória
                                </span>
                              )}
                              {isCalculated && (
                                <span className="badge badge-warn">
                                  Calculada
                                </span>
                              )}
                              {v.dataType === "choice" && v.allowMultiple && (
                                <span className="badge badge-info">
                                  Múltipla
                                </span>
                              )}
                            </div>
                            {isCalculated && (v.formulaLegivel || v.formula) && (
                              <p className="muted text-xs mt-1">
                                Fórmula: {v.formulaLegivel || v.formula}
                              </p>
                            )}
                            {(v.valorMin != null || v.valorMax != null) && (
                              <p className="muted text-xs mt-1">
                                Faixa esperada: {v.valorMin ?? "—"} a{" "}
                                {v.valorMax ?? "—"}
                                {v.unidade ? ` ${v.unidade}` : ""}
                              </p>
                            )}
                            {v.deletedAt && (
                              <p className="muted text-xs">Variável excluída</p>
                            )}
                          </td>
                          <td>
                            {formatted == null ? (
                              <span className="muted">
                                {isCalculated
                                  ? "Aguardando variáveis de origem"
                                  : removed
                                    ? "Medição excluída"
                                    : "Não coletado"}
                              </span>
                            ) : (
                              <div className="actions">
                                <span>{formatted}</span>
                                {outOfRange && (
                                  <span
                                    className="badge badge-warn"
                                    title={
                                      m?.alertaFaixa ||
                                      "Valor fora da faixa esperada"
                                    }
                                  >
                                    <AlertTriangle size={12} />
                                    Fora da faixa
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td>{v.unidade || "—"}</td>
                          <td>
                            <div className="actions">
                              {isCalculated ? (
                                <span className="muted text-xs">
                                  Calculada automaticamente
                                </span>
                              ) : !canCollect ? (
                                <span className="muted text-xs">
                                  Somente leitura
                                </span>
                              ) : consentRevoked ? (
                                <span className="muted text-xs">
                                  TCLE revogado
                                </span>
                              ) : !collecting ? (
                                <span className="muted text-xs">
                                  Coleta bloqueada fora de andamento
                                </span>
                              ) : trash && m ? (
                                <ConfirmAction
                                  path={`${path}/${m.id}/restaurar`}
                                  method="PATCH"
                                  label="Restaurar"
                                  description="A medição ficará disponível novamente."
                                />
                              ) : (
                                <>
                                  {(m || (!removed && !v.deletedAt)) && (
                                    <button
                                      className="btn small secondary"
                                      onClick={() =>
                                        setEdit({ variable: v, measurement: m })
                                      }
                                    >
                                      {m ? "Editar" : "Coletar"}
                                    </button>
                                  )}
                                  {m && (
                                    <ConfirmAction path={`${path}/${m.id}`} />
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
              <Empty
                title={
                  trash
                    ? "Nenhuma medição excluída"
                    : "Nenhuma variável configurada"
                }
              />
            )}
          </QueryState>
        </QueryState>
      </QueryState>
      {edit && canCollect && edit.variable.dataType !== "calculated" && (
        <Modal
          title={`${edit.measurement ? "Editar" : "Coletar"} · ${edit.variable.nome}`}
          onClose={() => {
            if (!write.isPending) setEdit(null);
          }}
        >
          {edit.variable.dataType === "choice" &&
          edit.variable.allowMultiple ? (
            <MultiChoiceMeasurementForm
              variable={edit.variable}
              initialValues={
                edit.measurement?.valorOpcoes ??
                parseOptionsList(edit.measurement?.valorText)
              }
              onCancel={() => setEdit(null)}
              onSubmit={async (values) => {
                await write.mutateAsync({
                  path: edit.measurement
                    ? `${path}/${edit.measurement.id}`
                    : path,
                  method: edit.measurement ? "PATCH" : "POST",
                  body: {
                    ...(!edit.measurement
                      ? { variavelId: edit.variable.id }
                      : {}),
                    ...measurementBody(edit.variable, values),
                  },
                });
                setEdit(null);
              }}
            />
          ) : (
            <SchemaForm
              schema={measurementSchema(edit.variable)}
              fields={[measurementField(edit.variable)]}
              initial={{
                value: String(
                  edit.measurement?.valorNum ??
                    edit.measurement?.valorText ??
                    "",
                ),
              }}
              onCancel={() => setEdit(null)}
              onSubmit={async (v) => {
                await write.mutateAsync({
                  path: edit.measurement
                    ? `${path}/${edit.measurement.id}`
                    : path,
                  method: edit.measurement ? "PATCH" : "POST",
                  body: {
                    ...(!edit.measurement
                      ? { variavelId: edit.variable.id }
                      : {}),
                    ...measurementBody(edit.variable, v.value),
                  },
                });
                setEdit(null);
              }}
            />
          )}
        </Modal>
      )}
    </section>
  );
}

export function measurementField(v: Variable): Field {
  return {
    name: "value",
    label: v.unidade ? `Valor (${v.unidade})` : "Valor",
    help: formatRangeHelp(v),
    type: ["numeric", "integer"].includes(v.dataType)
      ? "number"
      : ["boolean", "choice"].includes(v.dataType)
        ? "select"
        : "textarea",
    step: v.dataType === "integer" ? "1" : "0.0001",
    options:
      v.dataType === "boolean"
        ? [
            { value: "true", label: "Sim" },
            { value: "false", label: "Não" },
          ]
        : variableOptions(v).map((o) => ({ value: o, label: o })),
  };
}
