# Relatório de Correções para o Frontend (`frontend-biorehab`)

Este documento consolida as alterações aplicadas no backend (`backend-biorehab`) e especifica as correções exatas que o agente do frontend deve aplicar no repositório `../frontend-biorehab` para alinhar o comportamento dos papéis **`collector`**, **`interventionist`**, **`viewer`**, **`study_admin`**, **`owner`** e **`isAdmin`**, especialmente em **estudos cegos** e no fluxo de **status (`PLANEJAMENTO` vs `EM_ANDAMENTO`)**.

---

## 1. Resumo das alterações já aplicadas no Backend

1. **Retorno de `meuPapel` nos endpoints de estudo:**
   - `GET /api/estudos` e `GET /api/estudos/:estudoId` agora retornam o campo `meuPapel: "owner" | "study_admin" | "collector" | "interventionist" | "viewer" | null`.
   - Anteriormente, `meuPapel` não existia no retorno e `GET /api/estudos/:estudoId/permissoes` retorna `403` para quem não gerencia o estudo, fazendo o frontend calcular `myRole = null` para `collector`, `interventionist` e `viewer` (bloqueando indevidamente o botão **Vincular participante**, a coleta de medições do `collector` e o painel de intervenções do `interventionist`).
2. **Proteção de cegamento em `GET /api/estudos/:estudoId/grupos`:**
   - Quando `estudoCego === true` e `cegamentoQuebradoEm === null`:
     - **`interventionist`**: acesso liberado em qualquer status (`200 OK`).
     - **`owner` / `study_admin` / `isAdmin`**: acesso liberado **apenas em `PLANEJAMENTO`** (para configurar os grupos); a partir de `EM_ANDAMENTO`, retorna `403 BLINDING_RESTRICTED` até a revelação oficial.
     - **`collector` e `viewer`**: sempre recebem `403 BLINDING_RESTRICTED` enquanto o cegamento estiver ativo.
   - Em estudos abertos (`estudoCego === false`) ou após revelação (`cegamentoQuebradoEm !== null`), todos os membros com acesso ao estudo podem listar os grupos.
3. **Proteção de cegamento em `GET /api/estudos/:estudoId/alocacoes`, `GET /api/participacoes/:id/intervencoes` e `POST /api/estudos/:estudoId/exportar`:**
   - Quando `estudoCego === true` e `cegamentoQuebradoEm === null`:
     - **`interventionist`**: visibilidade `COMPLETA`.
     - **`owner` / `isAdmin`**: visibilidade `PARCIAL_EMERGENCIAL` (somente voluntários com quebra emergencial individual registrada).
     - **`collector`, `viewer` e `study_admin`**: recebem `403 BLINDING_RESTRICTED` em `/alocacoes` e `/intervencoes`, e não recebem coluna `grupo` nem aba `Grupos/Métodos` na exportação.
4. **Filtro `deletedAt: null` nas consultas de `PermissaoEstudoRepository`.**

---

## 2. Alterações necessárias no Frontend (`../frontend-biorehab`)

### 2.1. `src/features/studies/Studies.tsx`

#### A) Evitar chamada desnecessária `403` em `/permissoes` para não-gestores (linhas ~507–536)
Hoje `permissions` dispara `GET /estudos/${id}/permissoes` para qualquer usuário assim que o estudo carrega. Como `GET /estudos/:id` agora sempre devolve `meuPapel`, priorize `meuPapel` e só busque `/permissoes` quando o usuário puder gerenciar o estudo (ou como fallback se `meuPapel` vier ausente em mocks antigos):

```ts
const isAdmin = !!session?.user.isAdmin;
const roleFromStudy: Role | null =
  query.data?.meuPapel ??
  query.data?.permissoes?.find((p) => p.usuarioId === session?.user.id)?.papel ??
  null;

const canFetchPermissions =
  valid &&
  !!query.data &&
  (isAdmin ||
    roleFromStudy === "owner" ||
    roleFromStudy === "study_admin" ||
    roleFromStudy === null);

const permissions = useQuery({
  queryKey: ["api", `/estudos/${id}/permissoes`],
  enabled: canFetchPermissions,
  retry: false,
  queryFn: async ({ signal }) => {
    try {
      return await request<Permission[]>(`/estudos/${id}/permissoes`, {
        signal,
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) return null;
      throw e;
    }
  },
});

const myRole: Role | null =
  permissions.data?.find((p) => p.usuarioId === session?.user.id)?.papel ??
  roleFromStudy;
```

#### B) Ocultar a aba `Grupos e intervenções` para quem está cegado sem ações disponíveis (linhas ~589–613)
Hoje a aba `["intervencoes", "Grupos e intervenções"]` aparece para todos os papéis, inclusive `collector` e `viewer` em estudos cegos ativos.

Regra recomendada para exibir a aba `Grupos e intervenções`:
```ts
const isBlindedActive = Boolean(
  query.data?.estudoCego && !query.data?.cegamentoQuebradoEm,
);
const showInterventionsTab =
  !isBlindedActive ||
  isInterventionist ||
  canReveal ||
  (manage && query.data?.status === "PLANEJAMENTO");
```
- Quando `estudoCego === true` e não revelado:
  - `collector` e `viewer` **não veem** a aba `Grupos e intervenções` (nem conseguem ver os grupos/protocolos).
  - `interventionist` vê a aba normalmente.
  - `owner` / `isAdmin` veem a aba (em `PLANEJAMENTO` para cadastrar grupos; depois, para quebra emergencial e revelação final).
  - `study_admin` vê apenas em `PLANEJAMENTO` (para configurar grupos) e depois da revelação.
- Em estudos não cegos ou já revelados, todos os membros veem a aba normalmente.

---

### 2.2. `src/features/studies/Interventions.tsx`

#### A) Corrigir aviso de "planejamento" exibido para `collector` e `interventionist` (linhas ~407–412)
**Causa do bug relatado:** o aviso abaixo é renderizado com `{!planning && (...)}`, sem checar `manage`. Com o estudo em `EM_ANDAMENTO`, `!planning` é `true` e o aviso aparece para `collector`, `interventionist` e `viewer`, mesmo eles nunca podendo criar/editar grupos.

Alterar de:
```tsx
{!planning && (
  <p className="notice">
    A criação e edição de grupos fica disponível enquanto o estudo está em planejamento.
  </p>
)}
```
Para:
```tsx
{manage && !planning && (
  <p className="notice">
    A criação e edição de grupos fica disponível enquanto o estudo está em planejamento.
  </p>
)}
```

#### B) Proteger a busca e a exibição de `GET /estudos/:id/grupos` em estudo cego (linhas ~331–332 e ~390–462)
Hoje `useResource<StudyGroup[]>(groupsPath)` é chamado incondicionalmente e a seção **Grupos e métodos** sempre renderiza os grupos — e com a correção do backend, usuários cegados agora recebem `403 BLINDING_RESTRICTED`.

Ajustes necessários:
1. Destruturar `collecting` de `useStudy()` (linha 314):
   ```ts
   const { study, manage, planning, collecting, isInterventionist, canReveal } = useStudy();
   ```
2. Calcular se o usuário pode visualizar a lista de grupos:
   ```ts
   const canViewGroups =
     !isBlindedActive || isInterventionist || (manage && planning);
   ```
3. Buscar `/grupos` apenas quando `canViewGroups` for verdadeiro (e tratar `403` sem quebrar a tela):
   ```ts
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
   ```
4. Renderizar a seção **Grupos e métodos** condicionalmente:
   - Se `canViewGroups` for `true`: exibir a tabela de grupos normalmente (botões de criar/editar/excluir apenas quando `manage && planning`).
   - Se `canViewGroups` for `false` (estudo cego ativo fora de `PLANEJAMENTO` para `owner`/`isAdmin`, ou em qualquer status para `collector`/`viewer`/`study_admin`): **não exibir a tabela de grupos**; mostrar aviso informando que os grupos e descrições dos métodos ficam protegidos até a revelação oficial do cegamento.

#### C) Validar `collecting` (`status === "EM_ANDAMENTO"`) para alocações e sessões de intervenção (linhas ~361–363)
Hoje `canManageAllocations` não checa `collecting`:
```ts
const canManageAllocations =
  (!study.estudoCego && (manage || isInterventionist)) ||
  (isBlindedActive && isInterventionist);
```
Como o backend exige `EM_ANDAMENTO` (`StudyStatusValidation.canCollectData`) para alocar e criar intervenções, atualizar para:
```ts
const hasInterventionWriteRole =
  (!study.estudoCego && (manage || isInterventionist)) ||
  (isBlindedActive && isInterventionist);

const canManageAllocations = collecting && hasInterventionWriteRole;
```
E, quando `hasInterventionWriteRole && !collecting`, exibir um aviso específico apenas para quem tem esse papel:
```tsx
{hasInterventionWriteRole && !collecting && (
  <p className="notice">
    Alocações e registros de intervenção ficam disponíveis enquanto o estudo está em andamento.
  </p>
)}
```

---

### 2.3. `src/features/studies/Structure.tsx`

**Causa do bug relatado ("mensagens nas abas como se ainda estivesse em planejamento"):**
Tanto em `VariablesPage` (linhas ~654–659) quanto em `VisitTypesPage` (linhas ~1116–1121), os avisos de planejamento são renderizados sem verificar `manage`, aparecendo para `collector`, `interventionist` e `viewer` mesmo com o estudo em `EM_ANDAMENTO`:

1. Em `VariablesPage` (linha ~654):
   - Alterar `{!planning && (` para **`{manage && !planning && (`**.
2. Em `VisitTypesPage` (linha ~1116):
   - Alterar `{!planning && (` para **`{manage && !planning && (`**.

---

### 2.4. `src/features/participants/Participants.tsx`

1. Em `StudyParticipants` (linha ~132):
   - Alterar `{!collecting && (` para **`{canLink && !collecting && (`**, para que `viewer` não veja um aviso sugerindo que poderá vincular participantes quando o estudo estiver em andamento.
2. Em `StudyParticipants` (linha ~200):
   - Destruturar `canCollect` de `useStudy()`.
   - Alterar o texto do link de visitas de:
     ```tsx
     {isInterventionist ? "Visitas (leitura)" : "Visitas e coleta"}
     ```
     para:
     ```tsx
     {canCollect ? "Visitas e coleta" : "Visitas (leitura)"}
     ```
     Assim, `viewer` também vê `"Visitas (leitura)"` em vez de `"Visitas e coleta"`.

---

### 2.5. `src/features/studies/Export.tsx` e `src/lib/api.ts`

1. **Proteção visual do checkbox de grupo em estudo cego (`Export.tsx`, linhas ~275–293):**
   - Destruturar `isInterventionist` e `canReveal` de `useStudy()`.
   - Quando `isBlindedActive && !isInterventionist && !canReveal` (ou seja, `collector`, `viewer`, `study_admin` em estudo cego ativo), ocultar ou desabilitar o checkbox `"Incluir grupo de alocação"` (enviando `incluirGrupo: false` e mantendo a nota informativa de cegamento ativo).
2. **Correção bônus de contrato de payload na exportação (`lib/api.ts` e `Export.tsx`):**
   - O schema Zod do backend (`src/modules/export/schemas/export.schema.ts`) espera os campos:
     - `separadorCsv: ";" | ","` (hoje o frontend envia `separador`)
     - `formatoMultiEscolha: "concatenado" | "binario"` (hoje o frontend envia `formatoMultiplaEscolha`)
   - Atualizar a interface `StudyExportRequest` em `src/lib/api.ts` e o body em `Export.tsx` para usar `separadorCsv` e `formatoMultiEscolha`.

---

### 2.6. Testes automatizados (`src/test/flows.test.tsx`)

1. Atualizar o teste existente `"protege alocações em estudo cego ativo para owner e exibe botão de revelar quando encerrado"` (linhas ~419–449):
   - Em `status: "COLETA_ENCERRADA"` com `estudoCego: true`, `owner`/`admin` não precisa receber `/grupos` (o backend agora retorna `403 BLINDING_RESTRICTED`), e a tela deve continuar exibindo o aviso de estudo cego ativo, os botões de quebra emergencial / revelação e a tabela de quebras emergenciais (que usa `alocacao.grupoEstudo` retornado por `/alocacoes`).
2. Adicionar testes cobrindo os novos cenários reais com `meuPapel` e `/permissoes` retornando `403`:
   - **`collector` em estudo cego `EM_ANDAMENTO`:**
     - `GET /estudos/7` retorna `meuPapel: "collector"` e `/permissoes` não é necessário (ou retorna `403`).
     - Botão **Vincular participante** fica visível na aba Participantes.
     - Botões **Nova visita** / **Coletar** ficam visíveis em Visitas e Medições.
     - Aba **Grupos e intervenções** fica oculta e `GET /estudos/7/grupos` não é chamado.
     - Nas abas **Variáveis** e **Tipos de visita**, não aparecem avisos de "disponível apenas em planejamento".
   - **`interventionist` em estudo cego `EM_ANDAMENTO`:**
     - `GET /estudos/7` retorna `meuPapel: "interventionist"`.
     - Botão **Vincular participante** fica visível na aba Participantes.
     - Visitas e medições ficam em modo somente leitura.
     - Aba **Grupos e intervenções** fica visível, lista grupos/alocações e libera **Alocar grupo**, **Alocar em lote** e **Sessões**.
     - Não aparecem avisos de "disponível apenas em planejamento" nas abas de estrutura/grupos.
   - **`viewer` em estudo cego `EM_ANDAMENTO`:**
     - Sem botão **Vincular participante**, sem botão **Nova visita** / **Coletar**, link aparece como **Visitas (leitura)**, sem aba **Grupos e intervenções** e sem avisos de planejamento.

---

## 3. Verificação final sugerida no Frontend

Após aplicar as alterações em `../frontend-biorehab`, executar:
```bash
pnpm test
pnpm build
```
