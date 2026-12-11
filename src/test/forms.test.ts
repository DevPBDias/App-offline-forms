import { describe, expect, it } from "vitest";
import { anexoASchema, anexoBSchema, anexoCSchema } from "@/features/forms/schemas";
import { classifyMacroscopicImpact } from "@/features/forms/anexo-a-form";
import { validCpf } from "@/features/forms/anexo-c-form";
import { classifyMacroscopicImpact as classifyPdfImpact } from "@/features/pdf/utils";
import {
  getAnexoACompletionIssues,
  getAnexoBCompletionIssues,
  getAnexoCCompletionIssues,
} from "@/features/forms/completion";

const completeImpact = {
  corAgua: "3" as const,
  odor: "3" as const,
  lixoEntorno: "3" as const,
  materiaisFlutuantes: "3" as const,
  espumas: "3" as const,
  oleos: "3" as const,
  esgoto: "3" as const,
  vegetacao: "3" as const,
  usos: "3" as const,
  acesso: "3" as const,
  equipamentosUrbanos: "3" as const,
};

const completeAnexoA = {
  assessmentDate: "2026-11-20",
  ownerName: "Produtor exemplo",
  phone: "86999990000",
  email: "produtor@example.test",
  cpf: "52998224725",
  watershed: "Bacia exemplo",
  subWatershed: "Sub-bacia exemplo",
  microWatershed: "Microbacia exemplo",
  location: "Comunidade exemplo",
  coordinates: "SIRGAS 2000, latitude e longitude",
  protection: "parcial" as const,
  temporalidade: "perene" as const,
  forma: "pontual" as const,
  vazao: "pouca" as const,
  aspecto: "limpa" as const,
  condicao: "natural" as const,
  usos: [],
  geomorfologia: "canal" as const,
  estratoVegetacional: "arboreo" as const,
  impacto: completeImpact,
  croqui: "data:image/png;base64,AA==",
  declividade: "baixa" as const,
  fertilidadeAparente: "Baixa",
  granulometria: "Arenosa",
  observacoesSolo: "Sem observações adicionais",
  bioma: "Cerrado",
  condicoesVegetacao: "Vegetação nativa",
  processosErosivos: "Não observados",
  descricaoErosao: "Não se aplica",
  lixo: "Não observado",
  lancamentoEsgoto: "Não observado",
  descricaoEsgoto: "Não se aplica",
  usoTerraProximo: "Vegetação nativa",
  distanciaNascenteKm: "0",
  descricaoUsoTerra: "Sem uso produtivo identificado",
  outrasObservacoes: "Sem outras observações",
};

describe("form schemas", () => {
  it("accepts the official field groups for each annex", () => {
    expect(anexoASchema.safeParse({
      assessmentDate: "2026-11-20",
      protection: "parcial",
      impacto: {},
    }).success).toBe(true);
    expect(anexoBSchema.safeParse({
      dataCadastro: "2026-11-20",
      condition: "natural",
      temporalidade: "perene",
    }).success).toBe(true);
    expect(anexoCSchema.safeParse({
      assessmentDate: "2026-11-20",
      situacaoProdutor: "posseiro",
      culturas: [{ tipo: "Milho", area: "2", rendimentoHa: "3" }],
    }).success).toBe(true);
  });

  it("does not classify when a macroscopic parameter is missing", () => {
    expect(classifyMacroscopicImpact({
      corAgua: "3",
      odor: "3",
    })).toBeNull();
  });

  it("uses only the official macroscopic impact ranges", () => {
    expect(classifyMacroscopicImpact(completeImpact)).toEqual({ total: 33, className: "A", grau: "Otimo" });
  });

  it("requires the TDR fields in Anexo A and only requires conditional descriptions when selected", () => {
    expect(getAnexoACompletionIssues(completeAnexoA)).toEqual([]);
    expect(getAnexoACompletionIssues({
      ...completeAnexoA,
      cpf: "",
      cpfIncluido: "52998224725",
    })).toEqual([]);
    expect(getAnexoACompletionIssues({
      ...completeAnexoA,
      condicao: "outra",
      outraCondicao: "",
      usos: ["outro_uso"],
      outrosUsos: "",
    }).map((issue) => issue.field)).toEqual([
      "Outra condição",
      "Descrição de outros usos",
    ]);
  });

  it("requires the Anexo B identification, description, actions, and a stored photo", () => {
    const data = {
      nascenteId: "NASC-01",
      dataCadastro: "2026-11-20",
      localizacao: "Comunidade exemplo",
      descricao: "Descrição da nascente",
      propostasAcoes: "Proteger a área",
    };
    expect(getAnexoBCompletionIssues(data, 0).map((issue) => issue.field)).toContain(
      "Pelo menos uma fotografia",
    );
    expect(getAnexoBCompletionIssues(data, 1)).toEqual([]);
  });

  it("requires the minimum identifying fields and a valid producer CPF in Anexo C", () => {
    const data = {
      assessmentDate: "2026-11-20",
      nomeProdutor: "Produtor exemplo",
      cpfProdutor: "52998224725",
      municipio: "Teresina",
      nomePropriedade: "Propriedade exemplo",
    };
    expect(getAnexoCCompletionIssues(data)).toEqual([]);
    expect(getAnexoCCompletionIssues({ ...data, cpfProdutor: "123" }).map((issue) => issue.field)).toContain(
      "CPF válido do produtor",
    );
  });

  it("leaves the TDR's 21-point classification gap unclassified", () => {
    const score = {
      corAgua: "1",
      odor: "2",
      lixoEntorno: "2",
      materiaisFlutuantes: "2",
      espumas: "2",
      oleos: "2",
      esgoto: "2",
      vegetacao: "2",
      usos: "2",
      acesso: "2",
      equipamentosUrbanos: "2",
    } as const;
    const result = {
      total: 21,
      className: null,
      grau: "Sem classificacao oficial para 21 pontos",
    };
    expect(classifyMacroscopicImpact(score)).toEqual(result);
    expect(classifyPdfImpact(score)).toEqual({
      total: 21,
      classe: null,
      grau: "Sem classificação oficial para 21 pontos",
    });
  });

  it("validates CPF structure and checksums", () => {
    expect(validCpf("52998224725")).toBe(true);
    expect(validCpf("11111111111")).toBe(false);
  });
});
