import { z } from "zod";
import { parseOptionsList, today, variableOptions, type Variable } from "./types";

z.config(z.locales.pt());

const required = z.string().trim().min(1, "Campo obrigatório.");

export const strongPasswordSchema = z
  .string()
  .min(8, "Use pelo menos 8 caracteres.")
  .max(128, "A senha pode ter no máximo 128 caracteres.")
  .refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
    "A senha deve conter pelo menos uma letra e um número.",
  );

export const loginSchema = z.object({
  email: z.email("Informe um email válido."),
  password: z.string().min(1, "Informe sua senha."),
});

export const registerSchema = loginSchema.extend({
  nome: z.string().trim().min(2).max(150),
  email: z.email().max(254),
  ra: z.string().length(6, "O RA deve ter 6 caracteres."),
  password: strongPasswordSchema,
});

export const forgotPasswordSchema = z.object({
  email: z.email("Informe um email válido.").max(254),
});

export const resetPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirme sua nova senha."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "As senhas não coincidem.",
  });

export const verifyEmailSchema = z.object({
  email: z.email("Informe um email válido.").max(254),
  codigo: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Informe o código numérico de 6 dígitos."),
});

export const studySchema = z.object({
  nome: z.string().trim().min(3).max(100),
  sigla: required
    .max(10)
    .regex(/^[^-]+$/, "Use uma sigla sem hífen para gerar os códigos."),
  caae: z
    .string()
    .trim()
    .max(50, "O CAAE pode ter até 50 caracteres.")
    .default(""),
  descricao: z.string(),
  metaParticipantes: z
    .string()
    .refine(
      (v) =>
        v === "" ||
        (/^\d+$/.test(v) && Number(v) > 0 && Number(v) <= 2147483647),
      "Informe um inteiro positivo.",
    ),
  estudoCego: z.boolean().default(false),
});

export const participantSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(3)
    .max(150, "O nome pode ter até 150 caracteres."),
  telefone: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d{10,15}$/.test(v),
      "Informe de 10 a 15 dígitos, com DDD.",
    ),
  sexo: z.enum(["MASCULINO", "FEMININO", "OUTRO"]),
  nascimento: z.iso
    .date("Informe uma data válida.")
    .refine((v) => v <= today(), "A data não pode ser futura."),
});

const optionalDecimalText = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      (Number.isFinite(Number(v.replace(",", "."))) &&
        Math.abs(Number(v.replace(",", "."))) <= 999999.9999),
    "Informe um número válido entre -999999,9999 e 999999,9999.",
  )
  .default("");

export const variableSchema = z
  .object({
    nome: z.string().trim().min(2).max(100),
    unidade: z.string().max(20, "O banco de dados aceita até 20 caracteres."),
    dataType: z.enum([
      "numeric",
      "integer",
      "text",
      "boolean",
      "choice",
      "calculated",
    ]),
    allowMultiple: z.boolean().default(false),
    options: z.string().max(4000).default(""),
    formula: z.string().max(1000).default(""),
    casasDecimais: z
      .number()
      .int("Informe um inteiro de 0 a 4.")
      .min(0, "Informe entre 0 e 4 casas decimais.")
      .max(4, "Informe entre 0 e 4 casas decimais.")
      .default(2),
    obrigatoria: z.boolean().default(false),
    valorMin: optionalDecimalText,
    valorMax: optionalDecimalText,
    bloqueioLimite: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.dataType === "choice") {
      const raw = v.options.trim();
      const parts = raw ? raw.split(/[,\n]/) : [];
      if (
        !raw ||
        parts.length === 0 ||
        parts.some((item) => item.trim().length === 0)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message:
            "Informe opções não vazias separadas por vírgula ou quebra de linha.",
        });
      }
    }
    if (v.dataType === "calculated") {
      const formula = v.formula.trim();
      if (!formula) {
        ctx.addIssue({
          code: "custom",
          path: ["formula"],
          message: "Informe a fórmula da variável calculada.",
        });
      } else if (!/(\{v:\d+\}|idade_anos)/.test(formula)) {
        ctx.addIssue({
          code: "custom",
          path: ["formula"],
          message:
            "Use ao menos uma variável no formato {v:ID} ou idade_anos.",
        });
      }
    }
    if (
      (v.dataType === "numeric" || v.dataType === "integer") &&
      v.valorMin.trim() !== "" &&
      v.valorMax.trim() !== ""
    ) {
      const min = Number(v.valorMin.replace(",", "."));
      const max = Number(v.valorMax.replace(",", "."));
      if (Number.isFinite(min) && Number.isFinite(max) && min > max) {
        ctx.addIssue({
          code: "custom",
          path: ["valorMax"],
          message: "O valor máximo deve ser maior ou igual ao valor mínimo.",
        });
      }
    }
  });

const optionalNonNegativeIntText = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 3650),
    "Informe um número inteiro de 0 a 3650.",
  )
  .default("");

export const visitTypeSchema = z.object({
  nome: z.string().trim().min(3).max(100),
  descricao: z.string().max(200),
  diaAlvo: optionalNonNegativeIntText,
  toleranciaDias: optionalNonNegativeIntText,
});

export const visitSchema = z.object({
  tipoVisitaId: required.regex(/^\d+$/).refine((v) => Number(v) > 0),
  data: z.iso.date("Informe uma data válida."),
  notes: z.string().max(1000),
});

export const permissionRoleSchema = z.enum([
  "study_admin",
  "collector",
  "interventionist",
  "viewer",
]);

export const permissionSchema = z.object({
  usuarioId: required
    .regex(/^\d+$/, "Informe o ID numérico.")
    .refine((v) => Number(v) > 0),
  papel: permissionRoleSchema,
});

export const groupSchema = z.object({
  nome: z.string().trim().min(2).max(100),
  descricaoMetodo: z.string().max(2000).default(""),
});

export const interventionSchema = z.object({
  data: z.iso.date("Informe uma data válida."),
  notas: z.string().max(1000).default(""),
});

export const emergencyUnblindSchema = z.object({
  participacaoEstudoId: required
    .regex(/^\d+$/, "Selecione um participante.")
    .refine((v) => Number(v) > 0, "Selecione um participante."),
  motivo: z
    .string()
    .trim()
    .min(5, "Informe o motivo com pelo menos 5 caracteres.")
    .max(1000),
});

export const publicCandidateSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(3, "Informe seu nome completo.")
    .max(150, "O nome pode ter até 150 caracteres."),
  telefone: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d{10,15}$/.test(v),
      "Informe de 10 a 15 dígitos, com DDD.",
    ),
  email: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || z.email().safeParse(v).success,
      "Informe um email válido.",
    ),
  sexo: z.enum(["MASCULINO", "FEMININO", "OUTRO"]),
  nascimento: z.iso
    .date("Informe uma data válida.")
    .refine((v) => v <= today(), "A data não pode ser futura."),
  aceiteTcle: z
    .boolean()
    .refine(
      (v) => v === true,
      "É obrigatório aceitar o Termo de Consentimento Livre e Esclarecido (TCLE).",
    ),
});

export const tcleAcceptSchema = z.object({
  tcleVersao: z.string().trim().min(1, "Informe a versão do TCLE.").max(30),
  tcleAceitoEm: z.iso.date("Informe uma data válida.").optional().or(z.literal("")),
});

export const tcleRevokeSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, "Informe o motivo com pelo menos 5 caracteres.")
    .max(2000),
});

export function measurementSchema(variable: Variable) {
  if (variable.dataType === "calculated") {
    return z.object({
      value: z.any().superRefine((_v, ctx) => {
        ctx.addIssue({
          code: "custom",
          message: "Variáveis calculadas são preenchidas automaticamente.",
        });
      }),
    });
  }

  if (variable.dataType === "choice" && variable.allowMultiple) {
    const validOptions = variableOptions(variable);
    return z.object({
      value: z
        .array(z.string())
        .min(1, "Selecione ao menos uma opção.")
        .refine(
          (selected) => selected.every((item) => validOptions.includes(item)),
          "Selecione apenas opções válidas.",
        ),
    });
  }

  return z.object({
    value: z.string().superRefine((value, ctx) => {
      const fail = (message: string) =>
        ctx.addIssue({ code: "custom", message });
      if (variable.dataType === "numeric" || variable.dataType === "integer") {
        if (!value.trim() || !Number.isFinite(Number(value)))
          return fail("Informe um número válido.");
        const num = Number(value);
        if (Math.abs(num) > 999999.9999)
          return fail("O limite é 999999,9999.");
        if (variable.dataType === "integer" && !Number.isInteger(num))
          return fail("Informe um número inteiro.");
        if (
          variable.dataType === "numeric" &&
          Math.abs(num * 10000 - Math.round(num * 10000)) > 0.00001
        )
          return fail("Use até 4 casas decimais.");
        if (variable.bloqueioLimite) {
          const min =
            variable.valorMin !== null && variable.valorMin !== undefined
              ? Number(variable.valorMin)
              : null;
          const max =
            variable.valorMax !== null && variable.valorMax !== undefined
              ? Number(variable.valorMax)
              : null;
          if (min !== null && Number.isFinite(min) && num < min) {
            return fail(
              `Valor abaixo do mínimo permitido (${min}${variable.unidade ? ` ${variable.unidade}` : ""}).`,
            );
          }
          if (max !== null && Number.isFinite(max) && num > max) {
            return fail(
              `Valor acima do máximo permitido (${max}${variable.unidade ? ` ${variable.unidade}` : ""}).`,
            );
          }
        }
      } else if (
        variable.dataType === "boolean" &&
        !["true", "false"].includes(value)
      )
        fail("Selecione Sim ou Não.");
      else if (
        variable.dataType === "choice" &&
        !variableOptions(variable).includes(value)
      )
        fail("Selecione uma opção válida.");
      else if (variable.dataType === "text" && !value.trim())
        fail("Informe o valor.");
    }),
  });
}

export function measurementBody(
  variable: Variable,
  value: string | string[],
) {
  if (variable.dataType === "choice" && variable.allowMultiple) {
    return {
      valorOpcoes: Array.isArray(value) ? value : parseOptionsList(value),
    };
  }
  return ["numeric", "integer"].includes(variable.dataType)
    ? { valorNum: Number(value) }
    : { valorText: String(value) };
}
