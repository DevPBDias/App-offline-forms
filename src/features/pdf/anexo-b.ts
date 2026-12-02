import type { AnexoBRecord, Photograph } from "@/domain/types";
import type { AnexoBData } from "@/features/forms/schemas";
import { PdfLayout } from "@/features/pdf/layout";
import { formatLabel } from "@/features/pdf/utils";

export async function generateAnexoB(record: AnexoBRecord, photographs: Photograph[]) {
  const data = record.data as unknown as AnexoBData;
  const draft = data.completionStatus !== "completed";
  const layout = await PdfLayout.create("B", record.id);
  layout.title("FICHA INDIVIDUAL DA NASCENTE", draft);
  if (draft) {
    layout.section("Situacao do documento");
    const pending: string[] = [];
    if (!data.nascenteId) pending.push("Identificacao da nascente");
    if (!data.dataCadastro) pending.push("Data do cadastro");
    if (!data.localizacao) pending.push("Localizacao");
    if (!data.descricao) pending.push("Descricao");
    if (!data.propostasAcoes) pending.push("Proposicao de acoes");
    layout.field("Pendencias", pending.length ? pending.join(", ") : "Campos ainda nao marcados como concluidos");
  }
  layout.section("Identificacao da nascente degradada");
  layout.fieldGrid([
    ["Identificacao da nascente", data.nascenteId],
    ["Data do cadastro", data.dataCadastro],
    ["Localizacao", data.localizacao],
    ["Coordenadas geograficas", data.coordenadas],
    ["Sub-bacia", data.subBacia],
    ["Microbacia", data.microBacia],
    ["Altitude", data.altitude ? `${data.altitude} m` : undefined],
  ]);
  layout.field("Cor (item 6.4.19)", formatLabel(data.condition, {
    natural: "Natural",
    antropizada: "Antropizada",
    drenada: "Drenada",
    represada: "Represada",
    aterada: "Aterada",
    drenada_confinada: "Drenada confinada",
    indefinida: "Indefinida",
  }));
  layout.field("Temporalidade", formatLabel(data.temporalidade, { perene: "Perene", intermitente: "Intermitente" }));

  layout.section("Descricao da nascente e das condicoes do entorno");
  layout.field("Descricao", data.descricao);
  layout.section("Proposicao de acoes para recuperacao, conservacao ou protecao");
  layout.field("Acoes", data.propostasAcoes);

  layout.section("Fotografias");
  if (!photographs.length) {
    layout.field("Fotografias", "Nenhuma fotografia adicionada");
  } else {
    const ordered = [...photographs].sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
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
      await layout.image(bytes, `${photo.originalName ?? `Fotografia ${index + 1}`} (fotografia ${index + 1} de ${ordered.length})`, mimeType);
    }
  }
  layout.finish();
  return layout.pdf;
}
