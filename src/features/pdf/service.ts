import { PDFDocument } from "pdf-lib";
import type { AnexoARecord, AnexoBRecord, AnexoCRecord } from "@/domain/types";
import { photographRepository } from "@/db/repositories";
import { generateAnexoA } from "@/features/pdf/anexo-a";
import { generateAnexoB } from "@/features/pdf/anexo-b";
import { generateAnexoC } from "@/features/pdf/anexo-c";
import type { PdfAnnex, PdfRecord } from "@/features/pdf/types";

export type RecordPdfKind = "anexo_a" | "anexo_b" | "anexo_c";

export async function generateRecordPdf(kind: RecordPdfKind, record: PdfRecord) {
  if (kind === "anexo_a") return generateAnexoA(record as AnexoARecord);
  if (kind === "anexo_b") {
    const photographs = await photographRepository.getByRecordId(record.id);
    return generateAnexoB(record as AnexoBRecord, photographs);
  }
  return generateAnexoC(record as AnexoCRecord);
}

export async function generateCombinedPdf(
  selected: Array<{ kind: RecordPdfKind; record: PdfRecord }>,
) {
  const combined = await PDFDocument.create();
  const ordered = [...selected].sort((left, right) => {
    const order: Record<RecordPdfKind, number> = { anexo_a: 0, anexo_b: 1, anexo_c: 2 };
    return order[left.kind] - order[right.kind];
  });
  for (const item of ordered) {
    const document = await generateRecordPdf(item.kind, item.record);
    const pages = await combined.copyPages(document, document.getPageIndices());
    pages.forEach((page) => combined.addPage(page));
  }
  if (!combined.getPageCount()) combined.addPage();
  return combined;
}

export function pdfFileName(kind: PdfAnnex, record: PdfRecord) {
  const data = record.data as Record<string, unknown>;
  const identification =
    typeof data.ownerName === "string" && data.ownerName
      ? data.ownerName
      : typeof data.nascenteId === "string" && data.nascenteId
        ? data.nascenteId
        : typeof data.nomePropriedade === "string" && data.nomePropriedade
          ? data.nomePropriedade
          : record.id.slice(0, 8);
  const safe = identification.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9-_]/g, "-").replace(/-+/g, "-").slice(0, 60);
  return `Anexo-${kind}-${safe}.pdf`;
}

export async function exportPdf(pdfDocument: PDFDocument, filename: string) {
  const bytes = await pdfDocument.save({ useObjectStreams: true });
  const buffer = bytes.slice().buffer;
  const blob = new Blob([buffer], { type: "application/pdf" });
  const file = new File([buffer], filename, { type: "application/pdf" });
  const shareNavigator = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };
  const isTouchDevice =
    window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (
    isTouchDevice &&
    typeof shareNavigator.share === "function" &&
    (!shareNavigator.canShare || shareNavigator.canShare({ files: [file] }))
  ) {
    try {
      await shareNavigator.share({ title: filename, text: "Relatório gerado pelo SIGFA", files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = filename;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
