import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookMarked,
  Download,
  LoaderCircle,
  Plus,
  Search,
} from "lucide-react";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  QueryState,
  SchemaForm,
} from "../../components/ui";
import { variableSchema, visitTypeSchema } from "../../domain/schemas";
import {
  parseOptionsList,
  sortByOrder,
  typeLabels,
  variableOptions,
  type CatalogVariable,
  type CatalogVisitType,
  type DataType,
  type Study,
  type Variable,
  type VisitType,
} from "../../domain/types";
import { ApiError } from "../../lib/api";
import { useResource, useWrite } from "../../lib/query";
import { useAuth } from "../auth/Auth";
import { useStudy } from "./Studies";

interface ImportSummary {
  criadas?: Array<{ id?: number; nome: string }> | number;
  ignoradas?: Array<{ nome?: string; motivo?: string } | string>;
}

function formatImportResult(res: ImportSummary | undefined, singular: string) {
  if (!res) return "Importação concluída.";
  const createdCount = Array.isArray(res.criadas)
    ? res.criadas.length
    : Number(res.criadas ?? 0);
  const ignoredNames = (res.ignoradas || []).map((item) =>
    typeof item === "string" ? item : item.nome || "Item",
  );
  if (ignoredNames.length > 0) {
    return `${createdCount} ${singular}(is) importada(s). Ignoradas por já existirem: ${ignoredNames.join(", ")}.`;
  }
  return `${createdCount} ${singular}(is) importada(s) com sucesso.`;
}

function previewFormula(formula: string, variables: Variable[]) {
  if (!formula.trim()) return "";
  return formula
    .replace(/\{v:(\d+)\}/g, (_match, rawId) => {
      const found = variables.find((v) => v.id === Number(rawId));
      return found ? `[${found.nome}]` : `[Variável #${rawId}]`;
    })
    .replace(/\bidade_anos\b/g, "[Idade na visita (anos)]");
}

interface VariableFormValues {
  nome: string;
  unidade: string;
  dataType: DataType;
  allowMultiple: boolean;
  options: string;
  formula: string;
  casasDecimais: number;
  obrigatoria: boolean;
  valorMin: string;
  valorMax: string;
  bloqueioLimite: boolean;
}

function VariableForm({
  studyId,
  existingVariables,
  editing,
  onDone,
}: {
  studyId: number;
  existingVariables: Variable[];
  editing: Variable | "new";
  onDone: () => void;
}) {
  const id = useId();
  const write = useWrite();
  const [error, setFailure] = useState<unknown>(null);
  const isNew = editing === "new";

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VariableFormValues>({
    resolver: zodResolver(variableSchema) as never,
    defaultValues: isNew
      ? {
          nome: "",
          unidade: "",
          dataType: "numeric",
          allowMultiple: false,
          options: "",
          formula: "",
          casasDecimais: 2,
          obrigatoria: false,
          valorMin: "",
          valorMax: "",
          bloqueioLimite: false,
        }
      : {
          nome: editing.nome,
          unidade: editing.unidade || "",
          dataType: editing.dataType,
          allowMultiple: Boolean(editing.allowMultiple),
          options: variableOptions(editing).join(", "),
          formula: editing.formula || "",
          casasDecimais: editing.casasDecimais ?? 2,
          obrigatoria: Boolean(editing.obrigatoria),
          valorMin:
            editing.valorMin !== null && editing.valorMin !== undefined
              ? String(editing.valorMin)
              : "",
          valorMax:
            editing.valorMax !== null && editing.valorMax !== undefined
              ? String(editing.valorMax)
              : "",
          bloqueioLimite: Boolean(editing.bloqueioLimite),
        },
  });

  const dataType = watch("dataType");
  const optionsText = watch("options");
  const formula = watch("formula");
  const parsedOpts = parseOptionsList(optionsText);

  const numericVariables = existingVariables.filter(
    (v) =>
      ["numeric", "integer", "calculated"].includes(v.dataType) &&
      (isNew || v.id !== editing.id),
  );

  const appendFormulaToken = (token: string) => {
    const next = formula.trim() ? `${formula.trim()} ${token}` : token;
    setValue("formula", next, { shouldValidate: true });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (values) => {
        setFailure(null);
        const body: Record<string, unknown> = {
          nome: values.nome,
          unidade: values.unidade,
          dataType: values.dataType,
          ...(values.dataType !== "calculated"
            ? { obrigatoria: Boolean(values.obrigatoria) }
            : {}),
        };
        if (values.dataType === "choice") {
          body.allowMultiple = Boolean(values.allowMultiple);
          body.options = parseOptionsList(values.options);
        } else if (values.dataType === "calculated") {
          body.formula = values.formula.trim();
          body.casasDecimais = Number(values.casasDecimais);
        } else if (
          values.dataType === "numeric" ||
          values.dataType === "integer"
        ) {
          body.valorMin = values.valorMin.trim()
            ? Number(values.valorMin.trim().replace(",", "."))
            : null;
          body.valorMax = values.valorMax.trim()
            ? Number(values.valorMax.trim().replace(",", "."))
            : null;
          body.bloqueioLimite = Boolean(values.bloqueioLimite);
        }
        try {
          await write.mutateAsync({
            path: isNew
              ? `/estudos/${studyId}/variaveis`
              : `/estudos/${studyId}/variaveis/${editing.id}`,
            method: isNew ? "POST" : "PATCH",
            body,
          });
          onDone();
        } catch (e) {
          setFailure(e);
          if (e instanceof ApiError) {
            e.details?.forEach((d) => {
              if (
                [
                  "nome",
                  "unidade",
                  "dataType",
                  "allowMultiple",
                  "options",
                  "formula",
                  "casasDecimais",
                  "obrigatoria",
                  "valorMin",
                  "valorMax",
                  "bloqueioLimite",
                ].includes(d.field)
              ) {
                setError(d.field as keyof VariableFormValues, {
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
          <label htmlFor={`${id}-nome`}>Nome da variável</label>
          <input
            id={`${id}-nome`}
            placeholder="Ex.: Intensidade da dor"
            disabled={isSubmitting}
            aria-invalid={!!errors.nome}
            {...register("nome")}
          />
          <span className={errors.nome ? "field-error" : "field-help"}>
            {errors.nome?.message || ""}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`${id}-unidade`}>Unidade (opcional)</label>
          <input
            id={`${id}-unidade`}
            placeholder="Ex.: cm, kg, kg/m², pontos"
            disabled={isSubmitting}
            aria-invalid={!!errors.unidade}
            {...register("unidade")}
          />
          <span className={errors.unidade ? "field-error" : "field-help"}>
            {errors.unidade?.message || ""}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`${id}-dataType`}>Tipo de dado</label>
          <select
            id={`${id}-dataType`}
            disabled={isSubmitting}
            aria-invalid={!!errors.dataType}
            {...register("dataType")}
          >
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <span className={errors.dataType ? "field-error" : "field-help"}>
            {errors.dataType?.message || ""}
          </span>
        </div>

        {dataType === "choice" && (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                disabled={isSubmitting}
                {...register("allowMultiple")}
              />
              Permitir múltiplas opções de resposta
            </label>

            <div className="field">
              <label htmlFor={`${id}-options`}>Opções da lista</label>
              <textarea
                id={`${id}-options`}
                rows={3}
                placeholder="Separe as opções por vírgula ou uma por linha. Ex.: Leve, Moderada, Intensa"
                disabled={isSubmitting}
                aria-invalid={!!errors.options}
                {...register("options")}
              />
              <span className={errors.options ? "field-error" : "field-help"}>
                {errors.options?.message ||
                  "Separe as opções por vírgula ou quebra de linha."}
              </span>
              {parsedOpts.length > 0 && (
                <div className="chip-list" aria-label="Prévia das opções">
                  {parsedOpts.map((opt, idx) => (
                    <span className="badge badge-info" key={`${opt}-${idx}`}>
                      {opt}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {dataType === "calculated" && (
          <>
            <div className="field">
              <label htmlFor={`${id}-formula`}>Fórmula de cálculo</label>
              <input
                id={`${id}-formula`}
                placeholder="Ex.: {v:12} / ({v:15} * {v:15})"
                disabled={isSubmitting}
                aria-invalid={!!errors.formula}
                {...register("formula")}
              />
              <span className={errors.formula ? "field-error" : "field-help"}>
                {errors.formula?.message ||
                  "Clique nos botões abaixo para inserir variáveis numéricas ou idade_anos."}
              </span>
              <div className="chip-list">
                <button
                  type="button"
                  className="chip"
                  onClick={() => appendFormulaToken("idade_anos")}
                >
                  + Idade na visita (idade_anos)
                </button>
                {numericVariables.map((v) => (
                  <button
                    type="button"
                    className="chip"
                    key={v.id}
                    onClick={() => appendFormulaToken(`{v:${v.id}}`)}
                  >
                    + {v.nome}
                  </button>
                ))}
              </div>
              <div className="chip-list">
                {["+", "-", "*", "/", "(", ")"].map((op) => (
                  <button
                    type="button"
                    className="chip"
                    key={op}
                    onClick={() => appendFormulaToken(op)}
                  >
                    {op}
                  </button>
                ))}
              </div>
              {formula.trim() && (
                <p className="notice mt-3">
                  <span>
                    <strong>Prévia legível:</strong>{" "}
                    {previewFormula(formula, existingVariables)}
                  </span>
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor={`${id}-casasDecimais`}>Casas decimais</label>
              <select
                id={`${id}-casasDecimais`}
                disabled={isSubmitting}
                {...register("casasDecimais", { valueAsNumber: true })}
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "casa decimal" : "casas decimais"}
                  </option>
                ))}
              </select>
              <span
                className={errors.casasDecimais ? "field-error" : "field-help"}
              >
                {errors.casasDecimais?.message || ""}
              </span>
            </div>
          </>
        )}

        {dataType !== "calculated" && (
          <label className="checkbox">
            <input
              type="checkbox"
              disabled={isSubmitting}
              {...register("obrigatoria")}
            />
            Variável obrigatória para concluir/verificar a visita
          </label>
        )}

        {(dataType === "numeric" || dataType === "integer") && (
          <div className="panel">
            <strong>Limites plausíveis (qualidade de dados)</strong>
            <p className="muted text-xs mt-1 mb-3">
              Opcional: defina a faixa esperada para sinalizar valores atípicos
              na coleta e na importação.
            </p>
            <div className="option-grid">
              <div className="field">
                <label htmlFor={`${id}-valorMin`}>Valor mínimo</label>
                <input
                  id={`${id}-valorMin`}
                  type="number"
                  step={dataType === "integer" ? "1" : "0.01"}
                  placeholder="Ex.: 0"
                  disabled={isSubmitting}
                  aria-invalid={!!errors.valorMin}
                  {...register("valorMin")}
                />
                <span
                  className={errors.valorMin ? "field-error" : "field-help"}
                >
                  {errors.valorMin?.message || ""}
                </span>
              </div>
              <div className="field">
                <label htmlFor={`${id}-valorMax`}>Valor máximo</label>
                <input
                  id={`${id}-valorMax`}
                  type="number"
                  step={dataType === "integer" ? "1" : "0.01"}
                  placeholder="Ex.: 300"
                  disabled={isSubmitting}
                  aria-invalid={!!errors.valorMax}
                  {...register("valorMax")}
                />
                <span
                  className={errors.valorMax ? "field-error" : "field-help"}
                >
                  {errors.valorMax?.message || ""}
                </span>
              </div>
            </div>
            <label className="checkbox mt-2">
              <input
                type="checkbox"
                disabled={isSubmitting}
                {...register("bloqueioLimite")}
              />
              Bloquear salvamento de valores fora da faixa (se desmarcado, exibe
              apenas alerta visual)
            </label>
          </div>
        )}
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
          Salvar
          {!isSubmitting && <ArrowRight size={16} />}
        </button>
      </div>
    </form>
  );
}

function ImportVariablesModal({
  studyId,
  onDone,
}: {
  studyId: number;
  onDone: (message?: string) => void;
}) {
  const [tab, setTab] = useState<"catalog" | "study">("catalog");
  const [q, setQ] = useState("");
  const [selectedCatalog, setSelectedCatalog] = useState<number[]>([]);
  const [sourceStudyId, setSourceStudyId] = useState("");
  const [selectedSourceVars, setSelectedSourceVars] = useState<number[]>([]);
  const write = useWrite();

  const catalog = useResource<CatalogVariable[]>(
    `/catalogo/variaveis${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`,
    tab === "catalog",
  );
  const studies = useResource<Study[]>("/estudos", tab === "study");
  const sourceVars = useResource<Variable[]>(
    `/estudos/${sourceStudyId}/variaveis`,
    tab === "study" && !!sourceStudyId,
  );

  const toggle = (list: number[], id: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const handleImport = async () => {
    const body =
      tab === "catalog"
        ? { catalogoIds: selectedCatalog }
        : {
            origemEstudoId: Number(sourceStudyId),
            variavelIds: selectedSourceVars,
          };
    const res = (await write.mutateAsync({
      path: `/estudos/${studyId}/variaveis/importar`,
      method: "POST",
      body,
    })) as ImportSummary | undefined;
    onDone(formatImportResult(res, "variável"));
  };

  const canSubmit =
    tab === "catalog"
      ? selectedCatalog.length > 0
      : Boolean(sourceStudyId) && selectedSourceVars.length > 0;

  return (
    <Modal
      title="Importar variáveis"
      wide
      onClose={() => {
        if (!write.isPending) onDone();
      }}
    >
      <div className="subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "catalog"}
          className={tab === "catalog" ? "active" : ""}
          onClick={() => setTab("catalog")}
        >
          Catálogo Oficial
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "study"}
          className={tab === "study" ? "active" : ""}
          onClick={() => setTab("study")}
        >
          De outro estudo
        </button>
      </div>

      {tab === "catalog" ? (
        <>
          <div className="searchbox">
            <Search size={17} />
            <input
              aria-label="Buscar no catálogo de variáveis"
              placeholder="Buscar variável no catálogo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <QueryState query={catalog}>
            {catalog.data?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Selecionar</th>
                      <th>Variável</th>
                      <th>Tipo</th>
                      <th>Unidade</th>
                      <th>Opções</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.data.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${item.nome}`}
                            checked={selectedCatalog.includes(item.id)}
                            onChange={() =>
                              setSelectedCatalog(
                                toggle(selectedCatalog, item.id),
                              )
                            }
                          />
                        </td>
                        <td>
                          <strong>{item.nome}</strong>
                          {item.allowMultiple && (
                            <span className="badge badge-info ml-2">
                              Múltipla
                            </span>
                          )}
                        </td>
                        <td>{typeLabels[item.dataType]}</td>
                        <td>{item.unidade || "—"}</td>
                        <td>
                          {item.dataType === "choice"
                            ? variableOptions(item).join(", ") || "—"
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Nenhuma variável encontrada no catálogo" />
            )}
          </QueryState>
        </>
      ) : (
        <>
          <QueryState query={studies}>
            <div className="field mb-4">
              <label htmlFor="source-study-vars">Estudo de origem</label>
              <select
                id="source-study-vars"
                value={sourceStudyId}
                onChange={(e) => {
                  setSourceStudyId(e.target.value);
                  setSelectedSourceVars([]);
                }}
              >
                <option value="">Selecione um estudo…</option>
                {(studies.data || [])
                  .filter((s) => s.id !== studyId)
                  .map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.nome} ({s.sigla})
                    </option>
                  ))}
              </select>
            </div>
            {sourceStudyId && (
              <QueryState query={sourceVars}>
                {sourceVars.data?.length ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Selecionar</th>
                          <th>Variável</th>
                          <th>Tipo</th>
                          <th>Unidade</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortByOrder(sourceVars.data).map((item) => (
                          <tr key={item.id}>
                            <td>
                              <input
                                type="checkbox"
                                aria-label={`Selecionar ${item.nome}`}
                                checked={selectedSourceVars.includes(item.id)}
                                onChange={() =>
                                  setSelectedSourceVars(
                                    toggle(selectedSourceVars, item.id),
                                  )
                                }
                              />
                            </td>
                            <td>
                              <strong>{item.nome}</strong>
                            </td>
                            <td>{typeLabels[item.dataType]}</td>
                            <td>{item.unidade || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty title="O estudo selecionado não possui variáveis" />
                )}
              </QueryState>
            )}
          </QueryState>
        </>
      )}

      <ErrorNotice error={write.error} />
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={write.isPending}
          onClick={() => onDone()}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="btn"
          disabled={!canSubmit || write.isPending}
          onClick={handleImport}
        >
          {write.isPending ? "Importando…" : "Importar selecionadas"}
        </button>
      </div>
    </Modal>
  );
}

export function VariablesPage() {
  const { study, manage, planning } = useStudy();
  const { session } = useAuth();
  const closed =
    study.status === "COLETA_ENCERRADA" || study.status === "ARQUIVADO";
  const canEditVariables = manage && !closed;
  const [trash, setTrash] = useState(false);
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<Variable | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const path = `/estudos/${study.id}/variaveis`;
  const query = useResource<Variable[]>(`${path}${trash ? "/excluidas" : ""}`);
  const write = useWrite();

  const ordered = sortByOrder(query.data);
  const rows = ordered.filter((row) =>
    row.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );

  const move = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await write.mutateAsync({
      path: `${path}/reordenar`,
      method: "PATCH",
      body: { itens: next.map((item, idx) => ({ id: item.id, ordem: idx })) },
    });
  };

  const promote = async (variable: Variable) => {
    setFeedback(null);
    await write.mutateAsync({
      path: `${path}/${variable.id}/promover-catalogo`,
      method: "POST",
    });
    setFeedback(`"${variable.nome}" foi promovida ao Catálogo Oficial.`);
  };

  return (
    <>
      {manage && !planning && (
        <p className="notice">
          {closed
            ? "O estudo está encerrado/arquivado; alterações em variáveis e ordenação estão bloqueadas."
            : "A criação de variáveis está disponível apenas em planejamento. A ordenação pode ser ajustada enquanto o estudo está ativo."}
        </p>
      )}
      {feedback && (
        <p className="notice success" role="status">
          {feedback}
        </p>
      )}
      <ErrorNotice error={write.error} />
      <div className="section-heading">
        <div>
          <h2>Dicionário de dados</h2>
          <p className="muted text-sm">
            {trash
              ? "Variáveis excluídas"
              : "Defina variáveis, opções de múltipla escolha, fórmulas calculadas e a ordem de coleta."}
          </p>
        </div>
        <div className="actions">
          {manage && (
            <button className="btn secondary" onClick={() => setTrash(!trash)}>
              {trash ? "Ver ativos" : "Excluídos"}
            </button>
          )}
          {manage && planning && !trash && (
            <>
              <button
                className="btn secondary"
                onClick={() => {
                  setFeedback(null);
                  setImporting(true);
                }}
              >
                <Download size={16} />
                Importar variáveis
              </button>
              <button className="btn" onClick={() => setEdit("new")}>
                <Plus size={17} />
                Adicionar variável
              </button>
            </>
          )}
        </div>
      </div>

      <div className="searchbox">
        <Search size={18} />
        <input
          aria-label="Buscar dicionário de dados"
          placeholder="Buscar pelo nome…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <QueryState query={query}>
        {rows.length === 0 ? (
          <Empty
            title={
              trash ? "Nenhum registro excluído" : "Nenhum registro encontrado"
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {canEditVariables && !trash && !search && <th>Ordem</th>}
                  <th>Variável</th>
                  <th>Tipo</th>
                  <th>Unidade</th>
                  <th>Opções / Fórmula</th>
                  {canEditVariables && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((v, idx) => (
                  <tr key={v.id}>
                    {canEditVariables && !trash && !search && (
                      <td>
                        <div className="order-controls">
                          <span className="muted text-xs mr-1">#{idx + 1}</span>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Subir ${v.nome}`}
                            disabled={idx === 0 || write.isPending}
                            onClick={() => void move(idx, -1)}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Descer ${v.nome}`}
                            disabled={
                              idx === rows.length - 1 || write.isPending
                            }
                            onClick={() => void move(idx, 1)}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                    <td>
                      <strong>{v.nome}</strong>
                      <div className="actions mt-1">
                        {v.obrigatoria && (
                          <span className="badge badge-info">Obrigatória</span>
                        )}
                        {v.dataType === "choice" && v.allowMultiple && (
                          <span className="badge badge-info">Múltipla</span>
                        )}
                        {v.dataType === "calculated" && (
                          <span className="badge badge-warn">Calculada</span>
                        )}
                        {(v.valorMin != null || v.valorMax != null) && (
                          <span
                            className={`badge ${v.bloqueioLimite ? "badge-danger" : "badge-warn"}`}
                          >
                            Faixa: {v.valorMin ?? "—"} a {v.valorMax ?? "—"}
                            {v.bloqueioLimite ? " (bloqueio)" : ""}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{typeLabels[v.dataType]}</td>
                    <td>{v.unidade || "—"}</td>
                    <td>
                      {v.dataType === "choice" ? (
                        variableOptions(v).join(", ") || "Não definidas"
                      ) : v.dataType === "calculated" ? (
                        <div>
                          <span>
                            {v.formulaLegivel ||
                              previewFormula(v.formula || "", ordered) ||
                              "—"}
                          </span>
                          <p className="muted text-xs">
                            {v.casasDecimais ?? 2} casa(s) decimal(is)
                          </p>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    {canEditVariables && (
                      <td>
                        <div className="actions">
                          {trash ? (
                            <ConfirmAction
                              path={`${path}/${v.id}/restaurar`}
                              method="PATCH"
                              label="Restaurar"
                              description="A variável ficará disponível novamente."
                            />
                          ) : (
                            <>
                              <button
                                className="btn small secondary"
                                onClick={() => setEdit(v)}
                              >
                                Editar
                              </button>
                              {session?.user.isAdmin &&
                                v.dataType !== "calculated" && (
                                  <button
                                    type="button"
                                    className="btn small secondary"
                                    disabled={write.isPending}
                                    onClick={() => void promote(v)}
                                    title="Adicionar esta variável ao Catálogo Oficial"
                                  >
                                    <BookMarked size={14} />
                                    Promover ao catálogo
                                  </button>
                                )}
                              <ConfirmAction path={`${path}/${v.id}`} />
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>

      {edit && (
        <Modal
          title={`${edit === "new" ? "Adicionar" : "Editar"} variável`}
          onClose={() => {
            if (!write.isPending) setEdit(null);
          }}
        >
          <VariableForm
            studyId={study.id}
            existingVariables={ordered}
            editing={edit}
            onDone={() => setEdit(null)}
          />
        </Modal>
      )}

      {importing && (
        <ImportVariablesModal
          studyId={study.id}
          onDone={(msg) => {
            setImporting(false);
            if (msg) setFeedback(msg);
          }}
        />
      )}
    </>
  );
}

function ImportVisitTypesModal({
  studyId,
  onDone,
}: {
  studyId: number;
  onDone: (message?: string) => void;
}) {
  const [tab, setTab] = useState<"catalog" | "study">("catalog");
  const [q, setQ] = useState("");
  const [selectedCatalog, setSelectedCatalog] = useState<number[]>([]);
  const [sourceStudyId, setSourceStudyId] = useState("");
  const [selectedSourceTypes, setSelectedSourceTypes] = useState<number[]>([]);
  const write = useWrite();

  const catalog = useResource<CatalogVisitType[]>(
    `/catalogo/tipos-visita${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`,
    tab === "catalog",
  );
  const studies = useResource<Study[]>("/estudos", tab === "study");
  const sourceTypes = useResource<VisitType[]>(
    `/estudos/${sourceStudyId}/tipos-visita`,
    tab === "study" && !!sourceStudyId,
  );

  const toggle = (list: number[], id: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const handleImport = async () => {
    const body =
      tab === "catalog"
        ? { catalogoIds: selectedCatalog }
        : {
            origemEstudoId: Number(sourceStudyId),
            tipoVisitaIds: selectedSourceTypes,
          };
    const res = (await write.mutateAsync({
      path: `/estudos/${studyId}/tipos-visita/importar`,
      method: "POST",
      body,
    })) as ImportSummary | undefined;
    onDone(formatImportResult(res, "tipo(s) de visita"));
  };

  const canSubmit =
    tab === "catalog"
      ? selectedCatalog.length > 0
      : Boolean(sourceStudyId) && selectedSourceTypes.length > 0;

  return (
    <Modal
      title="Importar tipos de visita"
      wide
      onClose={() => {
        if (!write.isPending) onDone();
      }}
    >
      <div className="subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "catalog"}
          className={tab === "catalog" ? "active" : ""}
          onClick={() => setTab("catalog")}
        >
          Catálogo Oficial
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "study"}
          className={tab === "study" ? "active" : ""}
          onClick={() => setTab("study")}
        >
          De outro estudo
        </button>
      </div>

      {tab === "catalog" ? (
        <>
          <div className="searchbox">
            <Search size={17} />
            <input
              aria-label="Buscar tipos de visita no catálogo"
              placeholder="Buscar tipo de visita no catálogo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <QueryState query={catalog}>
            {catalog.data?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Selecionar</th>
                      <th>Tipo de visita</th>
                      <th>Descrição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.data.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${item.nome}`}
                            checked={selectedCatalog.includes(item.id)}
                            onChange={() =>
                              setSelectedCatalog(
                                toggle(selectedCatalog, item.id),
                              )
                            }
                          />
                        </td>
                        <td>
                          <strong>{item.nome}</strong>
                        </td>
                        <td>{item.descricao || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Nenhum tipo de visita encontrado no catálogo" />
            )}
          </QueryState>
        </>
      ) : (
        <QueryState query={studies}>
          <div className="field mb-4">
            <label htmlFor="source-study-visits">Estudo de origem</label>
            <select
              id="source-study-visits"
              value={sourceStudyId}
              onChange={(e) => {
                setSourceStudyId(e.target.value);
                setSelectedSourceTypes([]);
              }}
            >
              <option value="">Selecione um estudo…</option>
              {(studies.data || [])
                .filter((s) => s.id !== studyId)
                .map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.nome} ({s.sigla})
                  </option>
                ))}
            </select>
          </div>
          {sourceStudyId && (
            <QueryState query={sourceTypes}>
              {sourceTypes.data?.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Selecionar</th>
                        <th>Tipo de visita</th>
                        <th>Descrição</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortByOrder(sourceTypes.data).map((item) => (
                        <tr key={item.id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${item.nome}`}
                              checked={selectedSourceTypes.includes(item.id)}
                              onChange={() =>
                                setSelectedSourceTypes(
                                  toggle(selectedSourceTypes, item.id),
                                )
                              }
                            />
                          </td>
                          <td>
                            <strong>{item.nome}</strong>
                          </td>
                          <td>{item.descricao || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="O estudo selecionado não possui tipos de visita" />
              )}
            </QueryState>
          )}
        </QueryState>
      )}

      <ErrorNotice error={write.error} />
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={write.isPending}
          onClick={() => onDone()}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="btn"
          disabled={!canSubmit || write.isPending}
          onClick={handleImport}
        >
          {write.isPending ? "Importando…" : "Importar selecionados"}
        </button>
      </div>
    </Modal>
  );
}

export function VisitTypesPage() {
  const { study, manage, planning } = useStudy();
  const closed =
    study.status === "COLETA_ENCERRADA" || study.status === "ARQUIVADO";
  const canEditVisitTypes = manage && !closed;
  const [trash, setTrash] = useState(false);
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<VisitType | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const path = `/estudos/${study.id}/tipos-visita`;
  const query = useResource<VisitType[]>(`${path}${trash ? "/excluidos" : ""}`);
  const write = useWrite();

  const ordered = sortByOrder(query.data);
  const rows = ordered.filter((row) =>
    row.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );

  const move = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await write.mutateAsync({
      path: `${path}/reordenar`,
      method: "PATCH",
      body: { itens: next.map((item, idx) => ({ id: item.id, ordem: idx })) },
    });
  };

  return (
    <>
      {manage && !planning && (
        <p className="notice">
          {closed
            ? "O estudo está encerrado/arquivado; alterações em tipos de visita e ordenação estão bloqueadas."
            : "A criação de tipos de visita está disponível apenas em planejamento. A ordenação pode ser ajustada enquanto o estudo está ativo."}
        </p>
      )}
      {feedback && (
        <p className="notice success" role="status">
          {feedback}
        </p>
      )}
      <ErrorNotice error={write.error} />
      <div className="section-heading">
        <div>
          <h2>Tipos de visita</h2>
          <p className="muted text-sm">
            {trash
              ? "Tipos de visita excluídos"
              : "Organize os momentos de avaliação do protocolo de pesquisa."}
          </p>
        </div>
        <div className="actions">
          {manage && (
            <button className="btn secondary" onClick={() => setTrash(!trash)}>
              {trash ? "Ver ativos" : "Excluídos"}
            </button>
          )}
          {manage && planning && !trash && (
            <>
              <button
                className="btn secondary"
                onClick={() => {
                  setFeedback(null);
                  setImporting(true);
                }}
              >
                <Download size={16} />
                Importar tipos de visita
              </button>
              <button className="btn" onClick={() => setEdit("new")}>
                <Plus size={17} />
                Adicionar tipo de visita
              </button>
            </>
          )}
        </div>
      </div>

      <div className="searchbox">
        <Search size={18} />
        <input
          aria-label="Buscar tipos de visita"
          placeholder="Buscar pelo nome…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <QueryState query={query}>
        {rows.length === 0 ? (
          <Empty
            title={
              trash ? "Nenhum registro excluído" : "Nenhum registro encontrado"
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {canEditVisitTypes && !trash && !search && <th>Ordem</th>}
                  <th>Tipo de visita</th>
                  <th>Janela prevista</th>
                  <th>Descrição</th>
                  {canEditVisitTypes && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((t, idx) => (
                  <tr key={t.id}>
                    {canEditVisitTypes && !trash && !search && (
                      <td>
                        <div className="order-controls">
                          <span className="muted text-xs mr-1">#{idx + 1}</span>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Subir ${t.nome}`}
                            disabled={idx === 0 || write.isPending}
                            onClick={() => void move(idx, -1)}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Descer ${t.nome}`}
                            disabled={
                              idx === rows.length - 1 || write.isPending
                            }
                            onClick={() => void move(idx, 1)}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                    <td>
                      <strong>{t.nome}</strong>
                    </td>
                    <td>
                      {t.diaAlvo != null ? (
                        <span className="badge badge-info">
                          D+{t.diaAlvo}
                          {t.toleranciaDias != null && t.toleranciaDias > 0
                            ? ` (±${t.toleranciaDias}d)`
                            : ""}
                        </span>
                      ) : (
                        <span className="muted text-xs">Sem agenda</span>
                      )}
                    </td>
                    <td>{t.descricao || "—"}</td>
                    {canEditVisitTypes && (
                      <td>
                        <div className="actions">
                          {trash ? (
                            <ConfirmAction
                              path={`${path}/${t.id}/restaurar`}
                              method="PATCH"
                              label="Restaurar"
                              description="O tipo de visita ficará disponível novamente."
                            />
                          ) : (
                            <>
                              <button
                                className="btn small secondary"
                                onClick={() => setEdit(t)}
                              >
                                Editar
                              </button>
                              <ConfirmAction path={`${path}/${t.id}`} />
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>

      {edit && (
        <Modal
          title={`${edit === "new" ? "Adicionar" : "Editar"} tipo de visita`}
          onClose={() => {
            if (!write.isPending) setEdit(null);
          }}
        >
          <SchemaForm
            schema={visitTypeSchema}
            fields={[
              {
                name: "nome",
                label: "Nome do momento",
                placeholder: "Ex.: Avaliação inicial",
              },
              {
                name: "descricao",
                label: "Descrição (opcional)",
                type: "textarea",
              },
              {
                name: "diaAlvo",
                label: "Dia alvo da janela (D+N, opcional)",
                type: "number",
                step: "1",
                placeholder: "Ex.: 0 para baseline, 30 para retorno em 30 dias",
                help: "Número de dias após o baseline (D0) em que esta visita deve ocorrer.",
              },
              {
                name: "toleranciaDias",
                label: "Tolerância da janela (± dias, opcional)",
                type: "number",
                step: "1",
                placeholder: "Ex.: 5",
                help: "Margem de dias antes e depois do dia alvo antes de marcar atraso.",
              },
            ]}
            initial={
              edit !== "new"
                ? {
                    nome: edit.nome,
                    descricao: edit.descricao || "",
                    diaAlvo:
                      edit.diaAlvo !== null && edit.diaAlvo !== undefined
                        ? String(edit.diaAlvo)
                        : "",
                    toleranciaDias:
                      edit.toleranciaDias !== null &&
                      edit.toleranciaDias !== undefined
                        ? String(edit.toleranciaDias)
                        : "",
                  }
                : { diaAlvo: "", toleranciaDias: "" }
            }
            onCancel={() => setEdit(null)}
            onSubmit={async (values) => {
              await write.mutateAsync({
                path: edit === "new" ? path : `${path}/${edit.id}`,
                method: edit === "new" ? "POST" : "PATCH",
                body: {
                  nome: values.nome,
                  descricao: values.descricao,
                  diaAlvo: values.diaAlvo?.trim()
                    ? Number(values.diaAlvo)
                    : null,
                  toleranciaDias: values.toleranciaDias?.trim()
                    ? Number(values.toleranciaDias)
                    : null,
                },
              });
              setEdit(null);
            }}
          />
        </Modal>
      )}

      {importing && (
        <ImportVisitTypesModal
          studyId={study.id}
          onDone={(msg) => {
            setImporting(false);
            if (msg) setFeedback(msg);
          }}
        />
      )}
    </>
  );
}
