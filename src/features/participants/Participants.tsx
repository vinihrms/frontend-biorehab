import { useState } from "react";
import { Link } from "react-router";
import { Plus } from "lucide-react";
import { Crud } from "../../components/Crud";
import {
  ConfirmAction,
  Empty,
  ErrorNotice,
  Modal,
  PageTitle,
  QueryState,
  SchemaForm,
} from "../../components/ui";
import { participantSchema, tcleAcceptSchema, tcleRevokeSchema } from "../../domain/schemas";
import {
  dateOnly,
  formatDate,
  sexLabels,
  today,
  type Participant,
  type Participation,
} from "../../domain/types";
import { useResource, useWrite } from "../../lib/query";
import { useAuth } from "../auth/Auth";
import { useStudy } from "../studies/Studies";
import { z } from "zod";
import type { Study } from "../../domain/types";

const WRITABLE_ROLES = new Set(["owner", "study_admin", "collector", "interventionist"]);

export function ParticipantsPage() {
  const { session } = useAuth();
  const isAdminOrCreator = Boolean(
    session?.user.isAdmin || session?.user.canCreateStudy,
  );
  const studies = useResource<Study[]>("/estudos", !isAdminOrCreator);
  const hasWritableStudy = Boolean(
    studies.data?.some((s) => s.meuPapel && WRITABLE_ROLES.has(s.meuPapel)),
  );
  const viewerOnlyRestricted =
    !isAdminOrCreator && studies.isSuccess && !hasWritableStudy;

  return (
    <>
      <PageTitle
        title="Participantes"
        description="Cadastro dos participantes acessíveis pelos seus estudos."
      />
      {viewerOnlyRestricted ? (
        <Empty title="Cadastro civil restrito">
          Seu papel atual permite apenas consulta pseudonimizada por código
          dentro dos estudos vinculados.
        </Empty>
      ) : (
        <Crud<Participant>
          path="/participantes"
          title="Cadastro de participantes"
          singular="participante"
          schema={participantSchema}
          fields={[
            { name: "nome", label: "Nome completo" },
            {
              name: "telefone",
              label: "Telefone com DDD (opcional)",
              type: "tel",
              placeholder: "Opcional — 10 a 15 dígitos com DDD",
              help: "Opcional. Se informado, digite somente números (10 a 15 dígitos).",
            },
            {
              name: "sexo",
              label: "Sexo",
              type: "select",
              options: Object.entries(sexLabels).map(([value, label]) => ({
                value,
                label,
              })),
            },
            { name: "nascimento", label: "Nascimento", type: "date" },
          ]}
          initial={(p) => ({
            nome: p.nome || "",
            telefone: p.telefone ?? "",
            sexo: p.sexo,
            nascimento: dateOnly(p.nascimento),
          })}
          body={(v) => ({
            ...v,
            telefone: v.telefone.trim() === "" ? null : v.telefone.trim(),
          })}
          columns={[
            { title: "Nome", cell: (p) => <strong>{p.nome || "—"}</strong> },
            { title: "Telefone", cell: (p) => p.telefone || "—" },
            { title: "Sexo", cell: (p) => sexLabels[p.sexo] },
            { title: "Nascimento", cell: (p) => formatDate(p.nascimento) },
          ]}
        />
      )}
    </>
  );
}

export function StudyParticipants() {
  const { session } = useAuth();
  const { study, myRole, collecting, canLink, canCollect, isInterventionist } =
    useStudy();
  const isAdmin = Boolean(session?.user.isAdmin);
  const isPseudonymized = !isAdmin && myRole === "viewer";
  const showTelefone = Boolean(
    isAdmin || myRole === "owner" || myRole === "study_admin",
  );
  const [trash, setTrash] = useState(false);
  const [add, setAdd] = useState(false);
  const [search, setSearch] = useState("");
  const [tcleModal, setTcleModal] = useState<{
    mode: "accept" | "revoke";
    participation: Participation;
  } | null>(null);
  const path = `/estudos/${study.id}/participantes`;
  const rows = useResource<Participation[]>(path + (trash ? "/excluidos" : ""));
  const allLinks = useResource<Participation[]>(path, add);
  const deletedLinks = useResource<Participation[]>(path + "/excluidos", add);
  const all = useResource<Participant[]>("/participantes", add);
  const write = useWrite();
  const options =
    all.data
      ?.filter(
        (p) =>
          ![...(allLinks.data || []), ...(deletedLinks.data || [])].some(
            (link) => link.participanteId === p.id,
          ),
      )
      .map((p) => ({
        value: String(p.id),
        label: p.nome || `Participante #${p.id}`,
        description: formatDate(p.nascimento),
      })) || [];
  const filtered =
    rows.data?.filter((p) =>
      (isPseudonymized
        ? p.codigo
        : `${p.codigo} ${p.participante?.nome || ""}`
      )
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) || [];
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Participantes do estudo</h2>
          <p className="muted">
            Cada participante recebe um código exclusivo nesta pesquisa.
          </p>
        </div>
        <div className="actions">
          {canLink && (
            <button className="btn secondary" onClick={() => setTrash(!trash)}>
              {trash ? "Ver ativos" : "Excluídos"}
            </button>
          )}
          {canLink && collecting && !trash && (
            <button className="btn" onClick={() => setAdd(true)}>
              <Plus size={17} />
              Vincular participante
            </button>
          )}
        </div>
      </div>
      {canLink && !collecting && (
        <p className="notice">
          Novos vínculos ficam disponíveis quando o estudo está em andamento.
        </p>
      )}
      {isInterventionist && (
        <p className="notice">
          Como intervencionista, você pode vincular participantes e gerenciar
          alocações/sessões na aba{" "}
          <Link className="text-link" to="../intervencoes">
            Grupos e intervenções
          </Link>
          . As visitas de avaliação são somente leitura.
        </p>
      )}
      <div className="searchbox">
        <input
          aria-label="Buscar participantes do estudo"
          placeholder={
            isPseudonymized
              ? "Buscar por código…"
              : "Buscar por nome ou código…"
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <QueryState query={rows}>
        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Código</th>
                  {!isPseudonymized && <th>Nome</th>}
                  {showTelefone && <th>Telefone</th>}
                  <th>Sexo</th>
                  <th>Nascimento</th>
                  <th>TCLE</th>
                  <th>Vinculado em</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const sexo = p.participante?.sexo ?? p.sexoCongelado ?? null;
                  const isAnonymized =
                    p.participanteId == null || Boolean(p.anonimizadoEm);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="actions">
                          <span className="code">{p.codigo}</span>
                          {isAnonymized && (
                            <span className="badge badge-info">Anonimizado</span>
                          )}
                        </div>
                      </td>
                      {!isPseudonymized && (
                        <td>
                          {p.participante?.nome ? (
                            <strong>{p.participante.nome}</strong>
                          ) : isAnonymized ? (
                            <span className="muted">Participante anonimizado</span>
                          ) : (
                            <strong>{p.codigo}</strong>
                          )}
                        </td>
                      )}
                      {showTelefone && (
                        <td>{p.participante?.telefone || "—"}</td>
                      )}
                      <td>{sexo ? sexLabels[sexo] : "—"}</td>
                      <td>
                        {p.participante?.nascimento
                          ? formatDate(p.participante.nascimento)
                          : "—"}
                      </td>
                      <td>
                        {p.tcleRevogadoEm ? (
                          <span
                            className="badge badge-danger"
                            title={p.tcleMotivoRevogacao || undefined}
                          >
                            Revogado ({formatDate(p.tcleRevogadoEm)})
                          </span>
                        ) : p.tcleAceitoEm ? (
                          <span className="badge badge-info">
                            Aceito ({p.tcleVersao || "v1.0"})
                          </span>
                        ) : (
                          <span className="badge badge-warn">TCLE pendente</span>
                        )}
                      </td>
                      <td>{formatDate(p.createdAt)}</td>
                      <td>
                        <div className="actions">
                          {trash ? (
                            canLink &&
                            collecting && (
                              <ConfirmAction
                                path={`${path}/${p.participanteId}/restaurar`}
                                method="PATCH"
                                label="Restaurar"
                                description="O vínculo ficará ativo novamente."
                              />
                            )
                          ) : (
                            <>
                              <Link
                                className="btn small secondary"
                                to={
                                  p.participanteId != null
                                    ? `visitas/${p.participanteId}`
                                    : `visitas/p/${p.id}`
                                }
                              >
                                {canCollect && !isAnonymized
                                  ? "Visitas e coleta"
                                  : "Visitas (leitura)"}
                              </Link>
                              {canLink &&
                                !p.tcleAceitoEm &&
                                !p.tcleRevogadoEm &&
                                collecting &&
                                p.participanteId != null && (
                                  <button
                                    type="button"
                                    className="btn small secondary"
                                    onClick={() =>
                                      setTcleModal({
                                        mode: "accept",
                                        participation: p,
                                      })
                                    }
                                  >
                                    Registrar TCLE
                                  </button>
                                )}
                              {canLink &&
                                !p.tcleRevogadoEm &&
                                study.status !== "ARQUIVADO" &&
                                p.participanteId != null && (
                                  <button
                                    type="button"
                                    className="btn small danger-ghost"
                                    onClick={() =>
                                      setTcleModal({
                                        mode: "revoke",
                                        participation: p,
                                      })
                                    }
                                  >
                                    Revogar TCLE
                                  </button>
                                )}
                              {canLink &&
                                collecting &&
                                p.participanteId != null && (
                                  <ConfirmAction
                                    path={`${path}/${p.participanteId}`}
                                    label="Desvincular"
                                    description="O participante continuará na base de participantes acessíveis pelos seus estudos. Vínculos com visitas não podem ser removidos."
                                  />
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
          <Empty title="Nenhum participante nesta lista" />
        )}
      </QueryState>
      {add && (
        <Modal
          title="Vincular participante"
          onClose={() => {
            if (!write.isPending) setAdd(false);
          }}
        >
          <p className="muted mb-4">
            Selecione uma pessoa acessível pelos seus estudos. Precisa cadastrar
            alguém?{" "}
            <Link className="text-link" to="/participantes">
              Abrir participantes
            </Link>
          </p>
          <ErrorNotice error={allLinks.error || deletedLinks.error} />
          <QueryState query={all}>
            {allLinks.isPending || deletedLinks.isPending ? (
              <p role="status">Conferindo vínculos…</p>
            ) : allLinks.error || deletedLinks.error ? (
              <button
                className="btn secondary"
                onClick={() => {
                  void allLinks.refetch();
                  void deletedLinks.refetch();
                }}
              >
                Tentar novamente
              </button>
            ) : options.length ? (
              <SchemaForm
                fields={[
                  {
                    name: "participanteId",
                    label: "Participante",
                    type: "autocomplete",
                    options,
                  },
                ]}
                schema={z.object({
                  participanteId: z
                    .string()
                    .min(1, "Selecione um participante."),
                })}
                submitLabel="Vincular"
                onSubmit={async (v) => {
                  await write.mutateAsync({
                    path,
                    body: { participanteId: Number(v.participanteId) },
                  });
                  setAdd(false);
                }}
              />
            ) : (
              <Empty title="Nenhum participante disponível">
                Cadastre uma pessoa ou restaure um vínculo excluído.
              </Empty>
            )}
          </QueryState>
        </Modal>
      )}
      {tcleModal && tcleModal.participation.participanteId != null && (
        <Modal
          title={
            tcleModal.mode === "accept"
              ? `Registrar aceite de TCLE · ${tcleModal.participation.codigo}`
              : `Revogar consentimento (TCLE) · ${tcleModal.participation.codigo}`
          }
          onClose={() => {
            if (!write.isPending) setTcleModal(null);
          }}
        >
          {tcleModal.mode === "accept" ? (
            <SchemaForm
              schema={tcleAcceptSchema}
              fields={[
                {
                  name: "tcleVersao",
                  label: "Versão do TCLE assinado",
                  placeholder: "v1.0",
                },
                {
                  name: "tcleAceitoEm",
                  label: "Data da assinatura (opcional)",
                  type: "date",
                },
              ]}
              initial={{
                tcleVersao: "v1.0",
                tcleAceitoEm: today(),
              }}
              submitLabel="Registrar aceite"
              onCancel={() => setTcleModal(null)}
              onSubmit={async (v) => {
                await write.mutateAsync({
                  path: `${path}/${tcleModal.participation.participanteId}/tcle/aceitar`,
                  method: "PATCH",
                  body: {
                    tcleVersao: v.tcleVersao,
                    ...(v.tcleAceitoEm ? { tcleAceitoEm: v.tcleAceitoEm } : {}),
                  },
                });
                setTcleModal(null);
              }}
            />
          ) : (
            <>
              <p className="notice warning mb-4">
                Ao revogar o TCLE, novas visitas, medições e intervenções serão
                bloqueadas imediatamente para este participante. Os dados já
                coletados permanecem preservados conforme protocolo.
              </p>
              <SchemaForm
                schema={tcleRevokeSchema}
                fields={[
                  {
                    name: "motivo",
                    label: "Motivo da revogação",
                    type: "textarea",
                    help: "Obrigatório (mínimo 5 caracteres).",
                  },
                ]}
                submitLabel="Confirmar revogação do TCLE"
                onCancel={() => setTcleModal(null)}
                onSubmit={async (v) => {
                  await write.mutateAsync({
                    path: `${path}/${tcleModal.participation.participanteId}/tcle/revogar`,
                    method: "POST",
                    body: { motivo: v.motivo },
                  });
                  setTcleModal(null);
                }}
              />
            </>
          )}
        </Modal>
      )}
    </>
  );
}
