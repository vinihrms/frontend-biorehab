import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { Autocomplete, type SearchOption } from "./Autocomplete";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import {
  AlertCircle,
  ArrowRight,
  FlaskConical,
  LoaderCircle,
  X,
} from "lucide-react";
import { ApiError } from "../lib/api";
import { statusLabels, type Status } from "../domain/types";
import { useWrite } from "../lib/query";
import unioesteLogoFull from "../Logo_unioeste.png";
import unioesteLogoMark from "../Logo_unioeste_u.png";

export function BioRehabMark({ className = "" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const navyId = `br-navy-${uid}`;
  const greenId = `br-green-${uid}`;
  return (
    <svg
      viewBox="0 0 240 168"
      fill="none"
      aria-hidden="true"
      className={`biorehab-mark ${className}`.trim()}
    >
      <defs>
        <linearGradient
          id={navyId}
          x1="40"
          y1="15"
          x2="155"
          y2="145"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0A1E68" />
          <stop offset="100%" stopColor="#173FA8" />
        </linearGradient>
        <linearGradient
          id={greenId}
          x1="20"
          y1="90"
          x2="210"
          y2="55"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#15471C" />
          <stop offset="55%" stopColor="#226B2B" />
          <stop offset="100%" stopColor="#3F933A" />
        </linearGradient>
      </defs>
      <ellipse
        cx="118"
        cy="24"
        rx="12"
        ry="13.5"
        transform="rotate(-12 118 24)"
        fill={`url(#${navyId})`}
      />
      <path
        d="M107 43 C90 41 68 45 52 55 C68 52 84 51 95 57 C101 66 96 86 84 103 C72 119 56 132 45 139 C64 133 84 120 98 103 C109 89 114 75 117 65 C124 72 135 72 146 65 C156 59 163 48 168 38 C158 46 147 52 137 52 C128 52 121 44 107 43 Z"
        fill={`url(#${navyId})`}
      />
      <path
        d="M118 82 C132 82 142 92 143 105 C144 120 133 135 120 150 C125 134 128 121 124 111 C121 103 114 98 106 96 C110 90 114 85 118 82 Z"
        fill={`url(#${greenId})`}
      />
      <path
        d="M135 34 C178 30 212 37 215 56 C218 76 177 104 122 120 C67 135 20 132 16 111 C13 96 34 78 69 64 C44 79 31 94 34 105 C38 120 80 120 124 106 C172 91 205 66 202 51 C200 39 171 34 135 34 Z"
        fill={`url(#${greenId})`}
      />
    </svg>
  );
}

export function Brand({
  showSubtitle = false,
  className = "",
}: {
  showSubtitle?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`brand ${showSubtitle ? "brand-with-subtitle" : ""} ${className}`.trim()}
    >
      <BioRehabMark className="brand-mark-svg" />
      <span className="brand-copy">
        <span className="brand-wordmark">
          <span className="brand-bio">BioRehab</span>{" "}
          <span className="brand-lab">LAB</span>
        </span>
        {showSubtitle && (
          <span className="brand-subtitle">
            Laboratório de Reabilitação Física, Desempenho e Biodinâmica
            Integrativa
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Logo institucional da Unioeste.
 * - "responsive": logo completa no desktop e corte apenas do "U" no mobile.
 * - "full": sempre logo completa.
 * - "mark": apenas o símbolo "U" (ideal para espaços compactos / mobile).
 */
export function UnioesteLogo({
  variant = "responsive",
  className = "",
}: {
  variant?: "responsive" | "full" | "mark";
  className?: string;
}) {
  if (variant === "full") {
    return (
      <img
        src={unioesteLogoFull}
        alt="Unioeste — Universidade Estadual do Oeste do Paraná"
        className={`unioeste-logo-img ${className}`.trim()}
      />
    );
  }
  if (variant === "mark") {
    return (
      <img
        src={unioesteLogoMark}
        alt="Unioeste"
        className={`unioeste-logo-img ${className}`.trim()}
      />
    );
  }
  return (
    <span className={`unioeste-logo-responsive ${className}`.trim()}>
      <img
        src={unioesteLogoFull}
        alt="Unioeste — Universidade Estadual do Oeste do Paraná"
        className="unioeste-logo-full"
      />
      <img
        src={unioesteLogoMark}
        alt="Unioeste"
        className="unioeste-logo-mark"
      />
    </span>
  );
}

export function PageTitle({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">UNIOESTE · BIOREHAB LAB</p>
        <h1>{title}</h1>
        {description && <p className="muted mt-2">{description}</p>}
      </div>
      <div className="actions">{actions}</div>
    </div>
  );
}
export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="notice error">
      <AlertCircle size={19} />
      <div>
        {error instanceof Error ? error.message : "Ocorreu um erro inesperado."}
        {error instanceof ApiError &&
          error.details?.map((d, i) => (
            <p key={i}>
              {d.field}: {d.message}
            </p>
          ))}
      </div>
    </div>
  );
}
export function Empty({
  title = "Nenhum registro encontrado",
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <FlaskConical size={28} />
      </span>
      <h3>{title}</h3>
      <p className="muted">
        {children || "Os registros aparecerão aqui quando forem cadastrados."}
      </p>
    </div>
  );
}
export function QueryState({
  query,
  children,
}: {
  query: { isPending: boolean; error: unknown; refetch: () => unknown };
  children: ReactNode;
}) {
  if (query.isPending)
    return (
      <div className="loading" role="status">
        <LoaderCircle className="animate-spin" /> Carregando informações…
      </div>
    );
  if (query.error)
    return (
      <>
        <ErrorNotice error={query.error} />
        <button className="btn secondary" onClick={() => query.refetch()}>
          Tentar novamente
        </button>
      </>
    );
  return children;
}
export function Badge({ status }: { status: Status }) {
  return (
    <span className={`badge status-${status}`}>
      <span className="status-dot" />
      {statusLabels[status]}
    </span>
  );
}
export function Modal({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    ref.current?.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`modal ${wide ? "wide" : ""}`}
    >
      <div className="modal-heading">
        <h2 id={id}>{title}</h2>
        <button className="icon-btn" aria-label="Fechar" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export interface Field {
  name: string;
  label: string;
  type?: string;
  placeholder?: string;
  help?: string;
  options?: SearchOption[];
  step?: string;
  disabled?: boolean;
  autoComplete?: string;
}
export function SchemaForm({
  fields,
  schema,
  initial = {},
  onSubmit,
  submitLabel = "Salvar",
  onCancel,
}: {
  fields: Field[];
  schema: z.ZodType;
  initial?: Record<string, string>;
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
  submitLabel?: string;
  onCancel?: () => void;
}) {
  const id = useId();
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<Record<string, string>>({
    resolver: zodResolver(schema as z.ZodObject) as Resolver<
      Record<string, string>
    >,
    defaultValues: Object.fromEntries(
      fields.map((f) => [f.name, initial[f.name] ?? ""]),
    ),
  });
  const [error, setFailure] = useState<unknown>(null);
  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (values) => {
        setFailure(null);
        try {
          await onSubmit(values);
        } catch (e) {
          setFailure(e);
          if (e instanceof ApiError)
            e.details?.forEach((d) => {
              if (fields.some((f) => f.name === d.field))
                setError(d.field, { message: d.message });
            });
        }
      })}
    >
      <div className="form-fields">
        {fields.map((field) => (
          <div className="field" key={field.name}>
            <label htmlFor={`${id}-${field.name}`}>{field.label}</label>
            {field.type === "autocomplete" ? (
              <Controller
                name={field.name}
                control={control}
                render={({ field: input }) => (
                  <Autocomplete
                    id={`${id}-${field.name}`}
                    options={field.options || []}
                    value={input.value}
                    onChange={input.onChange}
                    onBlur={input.onBlur}
                    disabled={field.disabled || isSubmitting}
                    invalid={!!errors[field.name]}
                    describedBy={`${id}-${field.name}-hint`}
                  />
                )}
              />
            ) : field.type === "select" ? (
              <select
                id={`${id}-${field.name}`}
                {...register(field.name)}
                aria-invalid={!!errors[field.name]}
                aria-describedby={`${id}-${field.name}-hint`}
                disabled={field.disabled || isSubmitting}
              >
                <option value="">Selecione…</option>
                {field.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea
                id={`${id}-${field.name}`}
                rows={3}
                {...register(field.name)}
                aria-invalid={!!errors[field.name]}
                aria-describedby={`${id}-${field.name}-hint`}
                disabled={isSubmitting}
              />
            ) : (
              <input
                id={`${id}-${field.name}`}
                type={field.type || "text"}
                placeholder={field.placeholder}
                step={field.step}
                autoComplete={field.autoComplete}
                {...register(field.name)}
                aria-invalid={!!errors[field.name]}
                aria-describedby={`${id}-${field.name}-hint`}
                disabled={field.disabled || isSubmitting}
              />
            )}
            <span
              id={`${id}-${field.name}-hint`}
              className={errors[field.name] ? "field-error" : "field-help"}
            >
              {String(errors[field.name]?.message || field.help || "")}
            </span>
          </div>
        ))}
      </div>
      <ErrorNotice error={error} />
      <div className="form-actions">
        {onCancel && (
          <button
            type="button"
            className="btn secondary"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            Cancelar
          </button>
        )}
        <button className="btn" disabled={isSubmitting}>
          {isSubmitting ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : null}
          {submitLabel}
          {!isSubmitting && <ArrowRight size={16} />}
        </button>
      </div>
    </form>
  );
}
export function ConfirmAction({
  path,
  method = "DELETE",
  label = "Excluir",
  description = "O registro será enviado para os excluídos e poderá ser restaurado.",
  disabled = false,
  title,
  onDone,
}: {
  path: string;
  method?: string;
  label?: string;
  description?: string;
  disabled?: boolean;
  title?: string;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const mutation = useWrite();
  return (
    <>
      <button
        type="button"
        className={`btn small ${method === "DELETE" ? "danger-ghost" : "secondary"}`}
        disabled={disabled}
        title={title}
        onClick={() => {
          if (disabled) return;
          mutation.reset();
          setOpen(true);
        }}
      >
        {label}
      </button>
      {open && (
        <Modal
          title={`${label} registro`}
          onClose={() => {
            if (!mutation.isPending) setOpen(false);
          }}
        >
          <p className="muted">{description}</p>
          <ErrorNotice error={mutation.error} />
          <div className="form-actions">
            <button
              className="btn secondary"
              disabled={mutation.isPending}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </button>
            <button
              className={`btn ${method === "DELETE" ? "danger" : ""}`}
              disabled={mutation.isPending}
              onClick={() =>
                mutation.mutate(
                  { path, method },
                  {
                    onSuccess: () => {
                      setOpen(false);
                      onDone?.();
                    },
                  },
                )
              }
            >
              {mutation.isPending ? "Processando…" : label}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
