import { useState } from "react";
import { useAuth } from "../auth/Auth";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  PageTitle,
  QueryState,
} from "../../components/ui";
import { useResource, useWrite } from "../../lib/query";
import { formatDate, type PendingUser } from "../../domain/types";

function ApproveUserAction({ user }: { user: PendingUser }) {
  const [open, setOpen] = useState(false);
  const [canCreateStudy, setCanCreateStudy] = useState(false);
  const mutation = useWrite();

  return (
    <>
      <button
        className="btn small secondary"
        onClick={() => {
          mutation.reset();
          setCanCreateStudy(false);
          setOpen(true);
        }}
      >
        Aprovar
      </button>
      {open && (
        <Modal
          title="Aprovar solicitação"
          onClose={() => {
            if (!mutation.isPending) setOpen(false);
          }}
        >
          <p className="muted mb-4">
            A conta de <strong>{user.nome}</strong> poderá acessar a plataforma.
          </p>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={canCreateStudy}
              onChange={(e) => setCanCreateStudy(e.target.checked)}
              disabled={mutation.isPending}
            />
            Permitir criar estudos (Mestrado/Doutorado)
          </label>
          <ErrorNotice error={mutation.error} />
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={mutation.isPending}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              disabled={mutation.isPending}
              onClick={() =>
                mutation.mutate(
                  {
                    path: `/usuarios/pendentes/${user.id}/aceitar`,
                    method: "PATCH",
                    body: { canCreateStudy },
                  },
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              {mutation.isPending ? "Processando…" : "Confirmar aprovação"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function PendingUsersPage() {
  const { session } = useAuth();
  const query = useResource<PendingUser[]>(
    "/usuarios/pendentes",
    !!session?.user.isAdmin,
  );
  if (!session?.user.isAdmin)
    return <Empty title="Acesso restrito a administradores" />;
  return (
    <>
      <PageTitle
        title="Usuários pendentes"
        description="Revise as solicitações de acesso à plataforma."
      />
      <QueryState query={query}>
        {query.data?.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Email</th>
                  <th>RA</th>
                  <th>Solicitado em</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {query.data.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.nome}</strong>
                      <p className="muted text-xs">ID {u.id}</p>
                    </td>
                    <td>{u.email}</td>
                    <td>{u.ra}</td>
                    <td>{formatDate(u.createdAt)}</td>
                    <td>
                      <div className="actions">
                        <ApproveUserAction user={u} />
                        <ConfirmAction
                          path={`/usuarios/pendentes/${u.id}/recusar`}
                          label="Recusar"
                          description={`A solicitação de ${u.nome} será excluída definitivamente. A pessoa precisará se cadastrar novamente.`}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Tudo em dia">
            Não há solicitações de acesso aguardando aprovação.
          </Empty>
        )}
      </QueryState>
    </>
  );
}
