import { describe, expect, it } from "vitest";
import { anexoASchema, anexoBSchema, anexoCSchema } from "@/features/forms/schemas";
import { classifyMacroscopicImpact } from "@/features/forms/anexo-a-form";
import { validCpf } from "@/features/forms/anexo-c-form";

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
    const complete = {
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
    expect(classifyMacroscopicImpact(complete)).toEqual({ total: 33, className: "A", grau: "Otimo" });
  });

  it("validates CPF structure and checksums", () => {
    expect(validCpf("52998224725")).toBe(true);
    expect(validCpf("11111111111")).toBe(false);
  });
});
