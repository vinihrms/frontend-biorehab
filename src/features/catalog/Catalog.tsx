import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, LoaderCircle, Plus, Search } from "lucide-react";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  PageTitle,
  QueryState,
  SchemaForm,
} from "../../components/ui";
import { variableSchema, visitTypeSchema } from "../../domain/schemas";
import {
  parseOptionsList,
  typeLabels,
  variableOptions,
  type CatalogVariable,
  type CatalogVisitType,
  type DataType,
} from "../../domain/types";
import { ApiError } from "../../lib/api";
import { useResource, useWrite } from "../../lib/query";
import { useAuth } from "../auth/Auth";

interface CatalogVarFormValues {
  nome: string;
  unidade: string;
  dataType: Exclude<DataType, "calculated">;
  allowMultiple: boolean;
  options: string;
}

function CatalogVariableForm({
  editing,
  onDone,
}: {
  editing: CatalogVariable | "new";
  onDone: () => void;
}) {
  const id = useId();
  const write = useWrite();
  const [error, setFailure] = useState<unknown>(null);
  const isNew = editing === "new";

  const {
    register,
    watch,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CatalogVarFormValues>({
    resolver: zodResolver(variableSchema) as never,
    defaultValues: isNew
      ? {
          nome: "",
          unidade: "",
          dataType: "numeric",
          allowMultiple: false,
          options: "",
        }
      : {
          nome: editing.nome,
          unidade: editing.unidade || "",
          dataType:
            editing.dataType === "calculated" ? "numeric" : editing.dataType,
          allowMultiple: Boolean(editing.allowMultiple),
          options: variableOptions(editing).join(", "),
        },
  });

  const dataType = watch("dataType");

  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (v) => {
        setFailure(null);
        const body: Record<string, unknown> = {
          nome: v.nome,
          unidade: v.unidade,
          dataType: v.dataType,
        };
        if (v.dataType === "choice") {
          body.allowMultiple = Boolean(v.allowMultiple);
          body.options = parseOptionsList(v.options);
        }
        try {
          await write.mutateAsync({
            path: isNew
              ? "/catalogo/variaveis"
              : `/catalogo/variaveis/${editing.id}`,
            method: isNew ? "POST" : "PATCH",
            body,
          });
          onDone();
        } catch (e) {
          setFailure(e);
          if (e instanceof ApiError) {
            e.details?.forEach((d) => {
              if (
                ["nome", "unidade", "dataType", "options"].includes(d.field)
              ) {
                setError(d.field as keyof CatalogVarFormValues, {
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
            placeholder="Ex.: Massa Corporal"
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
            placeholder="Ex.: kg, m, cm"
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
            {...register("dataType")}
          >
            {(["numeric", "integer", "text", "boolean", "choice"] as const).map(
              (dt) => (
                <option key={dt} value={dt}>
                  {typeLabels[dt]}
                </option>
              ),
            )}
          </select>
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
                placeholder="Separe por vírgula ou quebra de linha"
                disabled={isSubmitting}
                aria-invalid={!!errors.options}
                {...register("options")}
              />
              <span className={errors.options ? "field-error" : "field-help"}>
                {errors.options?.message ||
                  "Separe os valores por vírgula ou linha."}
              </span>
            </div>
          </>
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

export function CatalogPage() {
  const { session } = useAuth();
  const [tab, setTab] = useState<"variables" | "visitTypes">("variables");
  const [search, setSearch] = useState("");
  const [editVar, setEditVar] = useState<CatalogVariable | "new" | null>(null);
  const [editVisit, setEditVisit] = useState<CatalogVisitType | "new" | null>(
    null,
  );
  const write = useWrite();

  const variables = useResource<CatalogVariable[]>(
    "/catalogo/variaveis",
    !!session?.user.isAdmin && tab === "variables",
  );
  const visitTypes = useResource<CatalogVisitType[]>(
    "/catalogo/tipos-visita",
    !!session?.user.isAdmin && tab === "visitTypes",
  );

  if (!session?.user.isAdmin) {
    return <Empty title="Acesso restrito a administradores" />;
  }

  const filteredVars = (variables.data || []).filter((v) =>
    v.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const filteredVisits = (visitTypes.data || []).filter((t) =>
    t.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );

  return (
    <>
      <PageTitle
        title="Catálogo Oficial"
        description="Padronize variáveis e tipos de visita reutilizáveis por todos os estudos do laboratório."
        actions={
          tab === "variables" ? (
            <button className="btn" onClick={() => setEditVar("new")}>
              <Plus size={17} />
              Nova variável no catálogo
            </button>
          ) : (
            <button className="btn" onClick={() => setEditVisit("new")}>
              <Plus size={17} />
              Novo tipo de visita
            </button>
          )
        }
      />

      <div className="subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "variables"}
          className={tab === "variables" ? "active" : ""}
          onClick={() => {
            setTab("variables");
            setSearch("");
          }}
        >
          Variáveis do Catálogo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "visitTypes"}
          className={tab === "visitTypes" ? "active" : ""}
          onClick={() => {
            setTab("visitTypes");
            setSearch("");
          }}
        >
          Tipos de Visita do Catálogo
        </button>
      </div>

      <div className="searchbox">
        <Search size={18} />
        <input
          aria-label="Buscar no catálogo"
          placeholder="Buscar pelo nome…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {tab === "variables" ? (
        <QueryState query={variables}>
          {filteredVars.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Variável</th>
                    <th>Tipo</th>
                    <th>Unidade</th>
                    <th>Opções</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVars.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <strong>{v.nome}</strong>
                        {v.dataType === "choice" && v.allowMultiple && (
                          <span className="badge badge-info ml-2">
                            Múltipla
                          </span>
                        )}
                      </td>
                      <td>{typeLabels[v.dataType]}</td>
                      <td>{v.unidade || "—"}</td>
                      <td>
                        {v.dataType === "choice"
                          ? variableOptions(v).join(", ") || "—"
                          : "—"}
                      </td>
                      <td>
                        <div className="actions">
                          <button
                            className="btn small secondary"
                            onClick={() => setEditVar(v)}
                          >
                            Editar
                          </button>
                          <ConfirmAction
                            path={`/catalogo/variaveis/${v.id}`}
                            description="A variável será removida do catálogo oficial. Estudos que já a importaram não serão afetados."
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Nenhuma variável no catálogo" />
          )}
        </QueryState>
      ) : (
        <QueryState query={visitTypes}>
          {filteredVisits.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tipo de visita</th>
                    <th>Descrição</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVisits.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.nome}</strong>
                      </td>
                      <td>{t.descricao || "—"}</td>
                      <td>
                        <div className="actions">
                          <button
                            className="btn small secondary"
                            onClick={() => setEditVisit(t)}
                          >
                            Editar
                          </button>
                          <ConfirmAction
                            path={`/catalogo/tipos-visita/${t.id}`}
                            description="O tipo de visita será removido do catálogo oficial."
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Nenhum tipo de visita no catálogo" />
          )}
        </QueryState>
      )}

      {editVar && (
        <Modal
          title={
            editVar === "new"
              ? "Nova variável no catálogo"
              : "Editar variável do catálogo"
          }
          onClose={() => {
            if (!write.isPending) setEditVar(null);
          }}
        >
          <CatalogVariableForm
            editing={editVar}
            onDone={() => setEditVar(null)}
          />
        </Modal>
      )}

      {editVisit && (
        <Modal
          title={
            editVisit === "new"
              ? "Novo tipo de visita no catálogo"
              : "Editar tipo de visita do catálogo"
          }
          onClose={() => {
            if (!write.isPending) setEditVisit(null);
          }}
        >
          <SchemaForm
            schema={visitTypeSchema}
            fields={[
              {
                name: "nome",
                label: "Nome do momento",
                placeholder: "Ex.: Baseline",
              },
              {
                name: "descricao",
                label: "Descrição (opcional)",
                type: "textarea",
              },
            ]}
            initial={
              editVisit === "new"
                ? { nome: "", descricao: "" }
                : { nome: editVisit.nome, descricao: editVisit.descricao || "" }
            }
            onCancel={() => setEditVisit(null)}
            onSubmit={async (values) => {
              await write.mutateAsync({
                path:
                  editVisit === "new"
                    ? "/catalogo/tipos-visita"
                    : `/catalogo/tipos-visita/${editVisit.id}`,
                method: editVisit === "new" ? "POST" : "PATCH",
                body: values,
              });
              setEditVisit(null);
            }}
          />
        </Modal>
      )}
    </>
  );
}
