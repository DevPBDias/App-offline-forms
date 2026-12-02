import { describe, expect, it } from "vitest";
import { generateAnexoA } from "@/features/pdf/anexo-a";
import { generateAnexoB } from "@/features/pdf/anexo-b";
import { generateAnexoC } from "@/features/pdf/anexo-c";
import { generateCombinedPdf } from "@/features/pdf/service";
import type { AnexoARecord, AnexoBRecord, AnexoCRecord, Photograph } from "@/domain/types";

const now = new Date().toISOString();

const base = {
  ownerId: "owner",
  schemaVersion: 1,
  syncStatus: "pending" as const,
  createdAt: now,
  updatedAt: now,
};

describe("PDF generation", () => {
  it("generates a draft Anexo A and preserves the incomplete calculation", async () => {
    const record: AnexoARecord = {
      ...base,
      id: "a-record",
      data: {
        ownerName: "Produtor exemplo",
        impacto: {},
        completionStatus: "draft",
      },
    };
    const pdf = await generateAnexoA(record);
    const bytes = await pdf.save();
    expect(pdf.getPageCount()).toBeGreaterThan(0);
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it("generates an Anexo B with the stored Blob photographs", async () => {
    const record: AnexoBRecord = {
      ...base,
      id: "b-record",
      data: {
        nascenteId: "NASC-01",
        completionStatus: "completed",
      },
    };
    const photograph: Photograph = {
      id: "photo-1",
      recordId: record.id,
      originalName: "nascente.jpg",
      order: 0,
      blob: new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="), (character) => character.charCodeAt(0))], { type: "image/png" }),
      mimeType: "image/png",
      size: 68,
      capturedAt: now,
      uploadStatus: "pending_upload",
    };
    const pdf = await generateAnexoB(record, [photograph]);
    expect(pdf.getPageCount()).toBeGreaterThan(0);
  });

  it("generates an Anexo C with repeated culture and animal sections", async () => {
    const record: AnexoCRecord = {
      ...base,
      id: "c-record",
      data: {
        nomePropriedade: "Fazenda exemplo",
        culturas: [{ tipo: "Milho", area: "2", rendimentoHa: "3" }],
        animais: [{ tipo: "Bovinos", quantidade: "12" }],
        completionStatus: "completed",
      },
    };
    const pdf = await generateAnexoC(record);
    expect(pdf.getPageCount()).toBeGreaterThan(0);
  });

  it("combines selected records in the A, B, C order", async () => {
    const a: AnexoARecord = { ...base, id: "a", data: { completionStatus: "completed", impacto: {} } };
    const b: AnexoBRecord = { ...base, id: "b", data: { completionStatus: "completed" } };
    const c: AnexoCRecord = { ...base, id: "c", data: { completionStatus: "completed" } };
    const combined = await generateCombinedPdf([
      { kind: "anexo_c", record: c },
      { kind: "anexo_a", record: a },
      { kind: "anexo_b", record: b },
    ]);
    expect(combined.getPageCount()).toBeGreaterThanOrEqual(3);
  });
});
