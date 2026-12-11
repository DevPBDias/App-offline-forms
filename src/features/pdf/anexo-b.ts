import type { AnexoBRecord, Photograph } from "@/domain/types";
import type { AnexoBData } from "@/features/forms/schemas";
import {
  assertRecordComplete,
  getAnexoBCompletionIssues,
} from "@/features/forms/completion";
import { PdfLayout } from "@/features/pdf/layout";

export async function generateAnexoB(record: AnexoBRecord, photographs: Photograph[]) {
  const data = record.data as unknown as AnexoBData;
  assertRecordComplete(
    "Anexo B",
    data.completionStatus,
    getAnexoBCompletionIssues(data, photographs.length),
  );
  const layout = await PdfLayout.create("B", record.id);
  layout.title("FICHA INDIVIDUAL DA NASCENTE", false, 13, true);
  layout.plainSection("Identificação da nascente degradada");
  layout.identificationGrid([
    [
      ["Data do cadastro", data.dataCadastro],
      ["Localização", data.localizacao],
      ["Coordenadas geográficas", data.coordenadas],
    ],
    [
      ["Sub-bacia", data.subBacia],
      ["Microbacia", data.microBacia],
      ["Altitude", data.altitude ? `${data.altitude} m` : undefined],
    ],
  ]);
  layout.labelValueBlock(
    "Descrição da nascente e das condições do entorno",
    data.descricao,
    92,
  );
  layout.labelValueBlock(
    "Proposição de ações para recuperação, conservação ou proteção",
    data.propostasAcoes,
    92,
  );

  layout.section("Fotografias");
  if (!photographs.length) {
    layout.field("Fotografias", "Nenhuma fotografia adicionada");
  } else {
    const ordered = [...photographs].sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
    const gridPhotos: Array<{ bytes: Uint8Array; caption: string; mimeType: string }> = [];
    for (let index = 0; index < ordered.length; index++) {
      const photo = ordered[index];
      let bytes = new Uint8Array(await photo.blob.arrayBuffer());
      let mimeType = photo.mimeType || photo.blob.type;
      if (mimeType !== "image/jpeg" && mimeType !== "image/png") {
        if (typeof createImageBitmap === "undefined") continue;
        const bitmap = await createImageBitmap(photo.blob);
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) continue;
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const converted = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob ?? photo.blob), "image/jpeg", 0.88));
        bytes = new Uint8Array(await converted.arrayBuffer());
        mimeType = "image/jpeg";
      } else if (bytes.byteLength > 2_500_000) {
        if (typeof createImageBitmap !== "undefined") {
          const bitmap = await createImageBitmap(photo.blob);
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const context = canvas.getContext("2d");
          if (context) {
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const converted = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob ?? photo.blob), mimeType === "image/png" ? "image/png" : "image/jpeg", 0.88));
            bytes = new Uint8Array(await converted.arrayBuffer());
          }
        }
      }
      gridPhotos.push({
        bytes,
        caption: photo.caption?.trim()
          ? `${photo.caption.trim()} — ${photo.originalName ?? `Fotografia ${index + 1}`}`
          : photo.originalName ?? `Fotografia ${index + 1}`,
        mimeType,
      });
    }
    await layout.imageGrid(gridPhotos);
  }
  layout.finish();
  return layout.pdf;
}
