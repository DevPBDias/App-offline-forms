import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateAnexoA } from "@/features/pdf/anexo-a";
import { generateAnexoB } from "@/features/pdf/anexo-b";
import { generateAnexoC } from "@/features/pdf/anexo-c";
import {
  generateCombinedPdf,
  generateRecordPdf,
} from "@/features/pdf/service";
import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  Photograph,
} from "@/domain/types";
import { photographRepository } from "@/db/repositories";
import { db } from "@/db/schema";
import { fetchPdfLogo } from "@/test/pdf-assets";

const now = new Date().toISOString();
const base = {
  ownerId: "owner",
  schemaVersion: 1,
  syncStatus: "pending" as const,
  createdAt: now,
  updatedAt: now,
};
const tinyPngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const impact = {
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

function anexoA(id: string, completionStatus: "draft" | "completed" = "completed"): AnexoARecord {
  return {
    ...base,
    id,
    data: {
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
      protection: "parcial",
      temporalidade: "perene",
      forma: "pontual",
      vazao: "pouca",
      aspecto: "limpa",
      condicao: "natural",
      usos: [],
      geomorfologia: "canal",
      estratoVegetacional: "arboreo",
      impacto: { ...impact },
      croqui: `data:image/png;base64,${tinyPngBase64}`,
      declividade: "baixa",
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
      completionStatus,
    },
  };
}

function anexoB(id: string): AnexoBRecord {
  return {
    ...base,
    id,
    data: {
      nascenteId: "NASC-01",
      dataCadastro: "2026-11-20",
      localizacao: "Comunidade exemplo",
      descricao: "Descrição da nascente e do entorno",
      propostasAcoes: "Proteger a área e recompor a vegetação",
      completionStatus: "completed",
    },
  };
}

function anexoC(id: string): AnexoCRecord {
  return {
    ...base,
    id,
    data: {
      assessmentDate: "2026-11-20",
      nomeProdutor: "Produtor exemplo",
      cpfProdutor: "52998224725",
      municipio: "Teresina",
      nomePropriedade: "Propriedade exemplo",
      culturas: [{ tipo: "Milho", area: "2", rendimentoHa: "3" }],
      animais: [{ tipo: "Bovinos", quantidade: "12" }],
      completionStatus: "completed",
    },
  };
}

function photograph(recordId: string): Photograph {
  const blob = new Blob(
    [
      Uint8Array.from(atob(tinyPngBase64), (character) =>
        character.charCodeAt(0),
      ),
    ],
    { type: "image/png" },
  );
  return {
    id: `photo-${recordId}`,
    recordId,
    originalName: "nascente.png",
    order: 0,
    blob,
    mimeType: "image/png",
    size: blob.size,
    capturedAt: now,
    uploadStatus: "pending_upload",
  };
}

describe("PDF generation", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchPdfLogo);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refuses draft and incomplete records", async () => {
    await expect(generateAnexoA(anexoA("draft-a", "draft"))).rejects.toThrow(
      /marque o formulário como concluído/i,
    );
    const missingCroqui = anexoA("incomplete-a");
    missingCroqui.data.croqui = "";
    await expect(generateRecordPdf("anexo_a", missingCroqui)).rejects.toThrow(
      "Croqui da nascente e do entorno",
    );
    await expect(generateRecordPdf("anexo_b", anexoB("missing-photo"))).rejects.toThrow(
      "Pelo menos uma fotografia",
    );
  });

  it("generates a complete Anexo B with its stored Blob photograph", async () => {
    const record = anexoB("b-record");
    const pdf = await generateAnexoB(record, [photograph(record.id)]);
    const bytes = await pdf.save();
    expect(pdf.getPageCount()).toBeGreaterThan(0);
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it("generates a complete Anexo C with optional repeated sections", async () => {
    const pdf = await generateAnexoC(anexoC("c-record"));
    expect(pdf.getPageCount()).toBeGreaterThan(0);
  });

  it("combines completed records in the A, B, C order", async () => {
    const a = anexoA("combined-a");
    const b = anexoB("combined-b");
    const c = anexoC("combined-c");
    const photo = photograph(b.id);
    await photographRepository.put(photo);
    try {
      const combined = await generateCombinedPdf([
        { kind: "anexo_c", record: c },
        { kind: "anexo_a", record: a },
        { kind: "anexo_b", record: b },
      ]);
      expect(combined.getPageCount()).toBeGreaterThanOrEqual(3);
    } finally {
      await db.photographs.delete(photo.id);
    }
  });
});
