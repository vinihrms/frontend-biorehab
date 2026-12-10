import { useEffect, useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { z } from "zod";
import { Autocomplete } from "../../components/Autocomplete";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  SchemaForm,
} from "../../components/ui";
import { permissionRoleSchema, permissionSchema } from "../../domain/schemas";
import {
  roleLabels,
  type Permission,
  type Role,
  type UserSearchResult,
} from "../../domain/types";
import { ApiError } from "../../lib/api";
import { useResource, useWrite } from "../../lib/query";
import { useAuth } from "../auth/Auth";
import { useStudy } from "./Studies";

const assignableRoles: { value: Exclude<Role, "owner">; label: string }[] = [
  {
    value: "study_admin",
    label: "Administrador do projeto — gerencia estrutura, equipe e importações",
  },
  {
    value: "collector",
    label: "Coletor (avaliador) — realiza visitas e medições",
  },
  {
    value: "interventionist",
    label: "Intervencionista — gerencia alocações e sessões de intervenção",
  },
  {
    value: "viewer",
    label: "Visualizador — somente consulta",
  },
];

function GrantPermissionForm({
  studyId,
  existingPermissions,
  onDone,
}: {
  studyId: number;
  existingPermissions: Permission[];
  onDone: () => void;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [error, setFailure] = useState<unknown>(null);
  const mutation = useWrite();

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed.length < 2) {
      setDebounced("");
      return;
    }
    const timer = setTimeout(() => setDebounced(trimmed), 100);
    return () => clearTimeout(timer);
  }, [search]);

  const users = useResource<UserSearchResult[]>(
    `/usuarios/buscar?q=${encodeURIComponent(debounced)}`,
    debounced.length >= 2,
  );

  const options =
    users.data
      ?.filter((u) => !existingPermissions.some((p) => p.usuarioId === u.id))
      .map((u) => ({
        value: String(u.id),
        label: u.nome,
        description: `${u.email} · RA ${u.ra}`,
      })) || [];

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<{ usuarioId: string; papel: string }>({
    resolver: zodResolver(permissionSchema) as never,
    defaultValues: { usuarioId: "", papel: "" },
  });

  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (v) => {
        setFailure(null);
        try {
          await mutation.mutateAsync({
            path: `/estudos/${studyId}/permissoes`,
            method: "POST",
            body: { usuarioId: Number(v.usuarioId), papel: v.papel },
          });
          onDone();
        } catch (e) {
          setFailure(e);
          if (e instanceof ApiError) {
            e.details?.forEach((d) => {
              if (d.field === "usuarioId" || d.field === "papel") {
                setError(d.field, { message: d.message });
              }
            });
          }
        }
      })}
    >
      <div className="form-fields">
        <div className="field">
          <label htmlFor={`${id}-usuarioId`}>Usuário</label>
          <Controller
            name="usuarioId"
            control={control}
            render={({ field: input }) => (
              <Autocomplete
                id={`${id}-usuarioId`}
                options={options}
                value={input.value}
                onChange={input.onChange}
                onBlur={input.onBlur}
                onSearchChange={setSearch}
                remote
                loading={users.isFetching}
                placeholder="Digite pelo menos 2 caracteres (nome, email ou RA)…"
                disabled={isSubmitting}
                invalid={!!errors.usuarioId}
                describedBy={`${id}-usuarioId-hint`}
              />
            )}
          />
          <span
            id={`${id}-usuarioId-hint`}
            className={errors.usuarioId ? "field-error" : "field-help"}
          >
            {errors.usuarioId?.message ||
              "Busque por nome, email ou RA do pesquisador."}
          </span>
          {users.error && <ErrorNotice error={users.error} />}
        </div>

        <div className="field">
          <label htmlFor={`${id}-papel`}>Permissão</label>
          <select
            id={`${id}-papel`}
            {...register("papel")}
            aria-invalid={!!errors.papel}
            disabled={isSubmitting}
          >
            <option value="">Selecione…</option>
            {assignableRoles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <span className={errors.papel ? "field-error" : "field-help"}>
            {errors.papel?.message || ""}
          </span>
        </div>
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

export function PermissionsPage() {
  const { session } = useAuth();
  const { study, manage, permissions } = useStudy();
  const [edit, setEdit] = useState<Permission | "new" | null>(null);
  const mutation = useWrite();
  const path = `/estudos/${study.id}/permissoes`;
  const isBlindedActive = Boolean(
    study.estudoCego &&
      study.status !== "PLANEJAMENTO" &&
      !study.cegamentoQuebradoEm,
  );

  if (!manage)
    return (
      <Empty title="Acesso restrito">
        Somente administradores e responsáveis pelo estudo podem gerenciar
        permissões.
      </Empty>
    );

  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Equipe do estudo</h2>
          <p className="muted">
            Defina quem administra, coleta, realiza intervenções ou visualiza os
            dados.
          </p>
        </div>
        <button className="btn" onClick={() => setEdit("new")}>
          Conceder acesso
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Email</th>
              <th>RA</th>
              <th>Papel</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {permissions?.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong>{p.usuario.nome}</strong>
                </td>
                <td>{p.usuario.email}</td>
                <td>{p.usuario.ra}</td>
                <td>
                  <span
                    className={`badge ${
                      p.papel === "owner" || p.papel === "study_admin"
                        ? "badge-info"
                        : p.papel === "interventionist"
                          ? "badge-warn"
                          : ""
                    }`}
                  >
                    {roleLabels[p.papel] || p.papel}
                  </span>
                </td>
                <td>
                  {p.papel !== "owner" && (
                    <div className="actions">
                      <button
                        className="btn secondary small"
                        onClick={() => setEdit(p)}
                      >
                        Editar
                      </button>
                      <ConfirmAction
                        path={`${path}/${p.usuarioId}`}
                        label="Remover acesso"
                        description="O usuário deixará de ter acesso a este estudo. Essa permissão pode ser concedida novamente."
                      />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit === "new" && (
        <Modal
          title="Conceder acesso"
          onClose={() => {
            if (!mutation.isPending) setEdit(null);
          }}
        >
          <p className="muted mb-5">
            Busque pelo nome, email ou RA e selecione a pessoa que receberá
            acesso.
          </p>
          <GrantPermissionForm
            studyId={study.id}
            existingPermissions={permissions || []}
            onDone={() => setEdit(null)}
          />
        </Modal>
      )}
      {edit && edit !== "new" && (
        <Modal
          title="Alterar permissão"
          onClose={() => {
            if (!mutation.isPending) setEdit(null);
          }}
        >
          <p className="muted mb-5">{edit.usuario.nome}</p>
          {isBlindedActive &&
            edit.usuarioId === session?.user.id &&
            edit.papel === "interventionist" && (
              <p className="notice warning mb-4">
                Em estudo cego ativo, não é permitido alterar o próprio papel de
                intervencionista para evitar conflito de interesse com o
                cegamento.
              </p>
            )}
          <SchemaForm
            schema={z.object({ papel: permissionRoleSchema })}
            fields={[
              {
                name: "papel",
                label: "Permissão",
                type: "select",
                options: assignableRoles.filter(
                  (r) =>
                    !(
                      isBlindedActive &&
                      edit.usuarioId === session?.user.id &&
                      r.value === "interventionist" &&
                      edit.papel !== "interventionist"
                    ),
                ),
              },
            ]}
            initial={{ papel: edit.papel }}
            onCancel={() => setEdit(null)}
            onSubmit={async (v) => {
              await mutation.mutateAsync({
                path: `${path}/${edit.usuarioId}`,
                method: "PATCH",
                body: { papel: v.papel },
              });
              setEdit(null);
            }}
          />
        </Modal>
      )}
    </>
  );
}
