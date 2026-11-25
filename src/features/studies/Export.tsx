import { useState } from "react";
import { Download, FileSpreadsheet, ShieldAlert } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { ErrorNotice, QueryState } from "../../components/ui";
import { useResource } from "../../lib/query";
import { downloadStudy } from "../../lib/api";
import { sortByOrder, type Variable, type VisitType } from "../../domain/types";
import { useStudy } from "./Studies";

export function ExportPage() {
  const { study, isInterventionist, canReveal } = useStudy();
  const variables = useResource<Variable[]>(`/estudos/${study.id}/variaveis`);
  const types = useResource<VisitType[]>(`/estudos/${study.id}/tipos-visita`);

  const [formato, setFormato] = useState<"xlsx" | "csv">("xlsx");
  const [separadorCsv, setSeparadorCsv] = useState<";" | ",">(";");
  const [layout, setLayout] = useState<"long" | "wide">("long");
  const [formatoMultiEscolha, setFormatoMultiEscolha] = useState<
    "concatenado" | "binario"
  >("concatenado");
  const [include, setInclude] = useState(false);
  const [incluirGrupo, setIncluirGrupo] = useState(true);
  const [selectedTypes, setTypes] = useState<number[]>([]);
  const [selectedVariables, setVariables] = useState<number[]>([]);

  const isBlindedActive = Boolean(
    study.estudoCego && !study.cegamentoQuebradoEm,
  );
  const canExportGroup = !isBlindedActive || isInterventionist || canReveal;

  const mutation = useMutation({
    mutationFn: () =>
      downloadStudy(study.id, {
        formato,
        ...(formato === "csv" ? { separadorCsv } : {}),
        layout,
        formatoMultiEscolha,
        incluirParticipantes: include,
        incluirGrupo: canExportGroup ? incluirGrupo : false,
        incluirVisitas: selectedTypes,
        incluirVariaveis: selectedVariables,
      }),
  });

  const toggle = (values: number[], id: number) =>
    values.includes(id) ? values.filter((v) => v !== id) : [...values, id];

  const orderedTypes = sortByOrder(types.data);
  const orderedVariables = sortByOrder(variables.data);

  return (
    <section className="panel export-panel">
      <span className="empty-icon">
        <FileSpreadsheet size={28} />
      </span>
      <h2 className="mt-4">Prepare seus dados para análise</h2>
      <p className="muted my-3">
        Exporte os dados de <strong>{study.nome}</strong> em Excel (.xlsx) ou
        CSV, escolhendo o layout ideal para sua análise estatística.
      </p>
      <QueryState query={variables}>
        <QueryState query={types}>
          <div className="form-fields mt-5">
            <fieldset>
              <legend>Formato do arquivo</legend>
              <div className="option-grid">
                <label
                  className={`option-card ${formato === "xlsx" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="formato"
                    value="xlsx"
                    checked={formato === "xlsx"}
                    onChange={() => setFormato("xlsx")}
                  />
                  <div>
                    <strong>Excel (.xlsx) — Recomendado</strong>
                    <p className="muted text-xs mt-1">
                      Colunas separadas prontas para abrir + abas Dicionário e
                      Grupos/Métodos.
                    </p>
                  </div>
                </label>
                <label
                  className={`option-card ${formato === "csv" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="formato"
                    value="csv"
                    checked={formato === "csv"}
                    onChange={() => setFormato("csv")}
                  />
                  <div>
                    <strong>CSV (.csv)</strong>
                    <p className="muted text-xs mt-1">
                      Arquivo texto com BOM UTF-8 compatível com Excel, R e
                      Python.
                    </p>
                  </div>
                </label>
              </div>
            </fieldset>

            {formato === "csv" && (
              <fieldset>
                <legend>Separador CSV</legend>
                <div className="option-grid">
                  <label
                    className={`option-card ${separadorCsv === ";" ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="separadorCsv"
                      value=";"
                      checked={separadorCsv === ";"}
                      onChange={() => setSeparadorCsv(";")}
                    />
                    <div>
                      <strong>Ponto e vírgula (;)</strong>
                      <p className="muted text-xs mt-1">
                        Padrão Excel em português (Brasil).
                      </p>
                    </div>
                  </label>
                  <label
                    className={`option-card ${separadorCsv === "," ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="separadorCsv"
                      value=","
                      checked={separadorCsv === ","}
                      onChange={() => setSeparadorCsv(",")}
                    />
                    <div>
                      <strong>Vírgula (,)</strong>
                      <p className="muted text-xs mt-1">
                        Padrão R, Python e ferramentas internacionais.
                      </p>
                    </div>
                  </label>
                </div>
              </fieldset>
            )}

            <fieldset>
              <legend>Layout do banco</legend>
              <div className="option-grid">
                <label
                  className={`option-card ${layout === "long" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="layout"
                    value="long"
                    checked={layout === "long"}
                    onChange={() => setLayout("long")}
                  />
                  <div>
                    <strong>Banco longo (long)</strong>
                    <p className="muted text-xs mt-1">
                      1 linha por visita — ideal para modelos mistos e séries
                      longitudinais.
                    </p>
                  </div>
                </label>
                <label
                  className={`option-card ${layout === "wide" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="layout"
                    value="wide"
                    checked={layout === "wide"}
                    onChange={() => setLayout("wide")}
                  />
                  <div>
                    <strong>Banco curto / largo (wide)</strong>
                    <p className="muted text-xs mt-1">
                      1 linha por participante — ideal para teste t pareado e
                      ANOVA.
                    </p>
                  </div>
                </label>
              </div>
            </fieldset>

            <fieldset>
              <legend>Variáveis de múltipla escolha</legend>
              <div className="option-grid">
                <label
                  className={`option-card ${formatoMultiEscolha === "concatenado" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="formatoMultiEscolha"
                    value="concatenado"
                    checked={formatoMultiEscolha === "concatenado"}
                    onChange={() => setFormatoMultiEscolha("concatenado")}
                  />
                  <div>
                    <strong>Concatenado em 1 coluna</strong>
                    <p className="muted text-xs mt-1">
                      Opções separadas por &ldquo;; &rdquo; (melhor leitura no
                      Excel).
                    </p>
                  </div>
                </label>
                <label
                  className={`option-card ${formatoMultiEscolha === "binario" ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="formatoMultiEscolha"
                    value="binario"
                    checked={formatoMultiEscolha === "binario"}
                    onChange={() => setFormatoMultiEscolha("binario")}
                  />
                  <div>
                    <strong>Colunas binárias (0 / 1)</strong>
                    <p className="muted text-xs mt-1">
                      1 coluna por opção marcada (pronto para R / Python).
                    </p>
                  </div>
                </label>
              </div>
            </fieldset>
          </div>

          <div className="notice mt-6">
            Sem opções marcadas abaixo, todos os tipos de visita e todas as
            variáveis serão incluídos na exportação.
          </div>

          <div className="export-grid">
            <fieldset>
              <legend>Tipos de visita</legend>
              {orderedTypes.map((t) => (
                <label className="checkbox" key={t.id}>
                  <input
                    type="checkbox"
                    checked={selectedTypes.includes(t.id)}
                    onChange={() => setTypes(toggle(selectedTypes, t.id))}
                  />
                  {t.nome}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Variáveis</legend>
              {orderedVariables.map((v) => (
                <label className="checkbox" key={v.id}>
                  <input
                    type="checkbox"
                    checked={selectedVariables.includes(v.id)}
                    onChange={() =>
                      setVariables(toggle(selectedVariables, v.id))
                    }
                  />
                  {v.nome}
                </label>
              ))}
            </fieldset>
          </div>

          <div className="my-6">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => setInclude(e.target.checked)}
              />
              Incluir código, sexo e nascimento dos participantes
            </label>
            {canExportGroup && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={incluirGrupo}
                  onChange={(e) => setIncluirGrupo(e.target.checked)}
                />
                Incluir grupo de alocação
              </label>
            )}
            {isBlindedActive && (canExportGroup ? incluirGrupo : true) && (
              <div className="notice warning mt-3">
                <ShieldAlert size={18} />
                <span>
                  Este é um estudo cego ainda não revelado. Para proteger o
                  cegamento, a coluna de grupo permanece oculta para
                  não-intervencionistas (exceto voluntários com quebra
                  emergencial individual).
                </span>
              </div>
            )}
          </div>

          <ErrorNotice error={mutation.error} />
          {mutation.isSuccess && (
            <p className="notice success" role="status">
              Download preparado com sucesso.
            </p>
          )}
          <button
            className="btn"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            <Download size={17} />
            {mutation.isPending
              ? "Preparando…"
              : formato === "xlsx"
                ? "Exportar Excel (.xlsx)"
                : "Exportar CSV"}
          </button>
        </QueryState>
      </QueryState>
    </section>
  );
}
