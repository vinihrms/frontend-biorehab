import { describe, expect, it } from "vitest";
import {
  measurementBody,
  measurementSchema,
  participantSchema,
  permissionSchema,
  registerSchema,
  resetPasswordSchema,
  studySchema,
  variableSchema,
} from "./schemas";
import { dateOnly, formatDate, type Variable } from "./types";

const variable = (
  dataType: Variable["dataType"],
  options: string | null = null,
  extra: Partial<Variable> = {},
): Variable => ({
  id: 1,
  estudoId: 2,
  nome: "Teste",
  dataType,
  options,
  unidade: null,
  createdAt: "",
  ...extra,
});

describe("contratos de coleta e domínio", () => {
  it("envia booleanos como texto, incluindo false", () => {
    expect(measurementBody(variable("boolean"), "false")).toEqual({
      valorText: "false",
    });
    expect(
      measurementSchema(variable("boolean")).safeParse({ value: "false" })
        .success,
    ).toBe(true);
  });

  it("envia zero numérico sem confundir com ausência", () => {
    expect(measurementBody(variable("numeric"), "0")).toEqual({ valorNum: 0 });
    expect(
      measurementSchema(variable("numeric")).safeParse({ value: "0" }).success,
    ).toBe(true);
  });

  it("rejeita números vazios, inteiros fracionados, overflow e precisão excessiva", () => {
    for (const [type, value] of [
      ["numeric", ""],
      ["integer", "1.5"],
      ["numeric", "1000000"],
      ["numeric", "0.00001"],
    ] as const)
      expect(
        measurementSchema(variable(type)).safeParse({ value }).success,
      ).toBe(false);
  });

  it("valida opção única preferindo optionsList e com fallback CSV", () => {
    const schemaLegacy = measurementSchema(
      variable("choice", "Leve, Moderada, Intensa"),
    );
    expect(schemaLegacy.safeParse({ value: "Moderada" }).success).toBe(true);
    expect(schemaLegacy.safeParse({ value: "Outra" }).success).toBe(false);

    const schemaList = measurementSchema(
      variable("choice", null, { optionsList: ["A", "B", "C"] }),
    );
    expect(schemaList.safeParse({ value: "B" }).success).toBe(true);
    expect(schemaList.safeParse({ value: "Z" }).success).toBe(false);
  });

  it("valida e serializa múltipla escolha com valorOpcoes", () => {
    const multi = variable("choice", null, {
      allowMultiple: true,
      optionsList: ["Joelho", "Quadril", "Tornozelo"],
    });
    const schema = measurementSchema(multi);
    expect(schema.safeParse({ value: ["Joelho", "Quadril"] }).success).toBe(
      true,
    );
    expect(schema.safeParse({ value: [] }).success).toBe(false);
    expect(schema.safeParse({ value: ["Invalida"] }).success).toBe(false);
    expect(measurementBody(multi, ["Joelho", "Tornozelo"])).toEqual({
      valorOpcoes: ["Joelho", "Tornozelo"],
    });
  });

  it("bloqueia coleta manual para variáveis calculadas", () => {
    const calc = variable("calculated", null, {
      formula: "{v:10} / ({v:11} * {v:11})",
    });
    expect(measurementSchema(calc).safeParse({ value: "25" }).success).toBe(
      false,
    );
  });

  it("valida variáveis calculadas e escolha sem limite de 200 caracteres", () => {
    const longOptions = Array.from({ length: 30 }, (_, i) => `Opcao longa ${i}`).join(", ");
    expect(longOptions.length).toBeGreaterThan(200);
    expect(
      variableSchema.safeParse({
        nome: "Sintomas",
        unidade: "",
        dataType: "choice",
        allowMultiple: true,
        options: longOptions,
      }).success,
    ).toBe(true);

    expect(
      variableSchema.safeParse({
        nome: "IMC",
        unidade: "kg/m²",
        dataType: "calculated",
        formula: "{v:12} / ({v:15} * {v:15})",
        casasDecimais: 2,
      }).success,
    ).toBe(true);

    expect(
      variableSchema.safeParse({
        nome: "Idade",
        unidade: "anos",
        dataType: "calculated",
        formula: "idade_anos",
        casasDecimais: 0,
      }).success,
    ).toBe(true);

    expect(
      variableSchema.safeParse({
        nome: "Inválida",
        unidade: "",
        dataType: "calculated",
        formula: "",
        casasDecimais: 2,
      }).success,
    ).toBe(false);
  });

  it("preserva datas de calendário independentemente do fuso", () => {
    expect(dateOnly("2006-10-04T00:00:00.000Z")).toBe("2006-10-04");
    expect(formatDate("2006-10-04T00:00:00.000Z")).toBe("04/10/2006");
  });

  it("não transforma meta vazia em zero e aceita estudoCego com default false", () => {
    const parsed = studySchema.safeParse({
      nome: "Pesquisa",
      sigla: "DJ",
      descricao: "",
      metaParticipantes: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.estudoCego).toBe(false);
    expect(
      studySchema.safeParse({
        nome: "Pesquisa",
        sigla: "DJ",
        descricao: "",
        metaParticipantes: "0",
      }).success,
    ).toBe(false);
  });

  it("aceita nome até 150 caracteres, telefone opcional e rejeita nascimento futuro", () => {
    const p = {
      nome: "Participante com Nome Bem Completo da Silva Junior",
      telefone: "",
      sexo: "OUTRO",
      nascimento: "2000-01-01",
    };
    expect(participantSchema.safeParse(p).success).toBe(true);
    expect(
      participantSchema.safeParse({ ...p, telefone: "45999999999" }).success,
    ).toBe(true);
    expect(
      participantSchema.safeParse({ ...p, telefone: "123" }).success,
    ).toBe(false);
    expect(
      participantSchema.safeParse({ ...p, nome: "A".repeat(150) }).success,
    ).toBe(true);
    expect(
      participantSchema.safeParse({ ...p, nome: "A".repeat(151) }).success,
    ).toBe(false);
    expect(
      participantSchema.safeParse({ ...p, nascimento: "2999-01-01" }).success,
    ).toBe(false);
  });

  it("aceita os 4 papéis atribuíveis em permissionSchema", () => {
    for (const papel of [
      "study_admin",
      "collector",
      "interventionist",
      "viewer",
    ]) {
      expect(
        permissionSchema.safeParse({ usuarioId: "5", papel }).success,
      ).toBe(true);
    }
    expect(
      permissionSchema.safeParse({ usuarioId: "5", papel: "owner" }).success,
    ).toBe(false);
  });

  it("exige senha forte (>= 8 caracteres com letras e números) no cadastro e na redefinição", () => {
    const baseRegister = {
      nome: "Pesquisador Teste",
      email: "pesq@unioeste.br",
      ra: "123456",
    };

    for (const weak of ["123456", "12345678", "abcdefgh", "abc123"]) {
      expect(
        registerSchema.safeParse({ ...baseRegister, password: weak }).success,
      ).toBe(false);
      expect(
        resetPasswordSchema.safeParse({
          password: weak,
          confirmPassword: weak,
        }).success,
      ).toBe(false);
    }

    expect(
      registerSchema.safeParse({ ...baseRegister, password: "SenhaForte123" })
        .success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        password: "SenhaForte123",
        confirmPassword: "SenhaForte123",
      }).success,
    ).toBe(true);
  });
});
