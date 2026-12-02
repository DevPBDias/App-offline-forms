import type { SyncOperation } from "@/domain/types";
import { db } from "@/db/schema";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { SyncTransport } from "@/sync/sync-service";

export class SyncConflictError extends Error {
  constructor(public readonly recordId: string) {
    super(`Conflito detectado no registro ${recordId}. Os dados locais foram preservados para resolucao.`);
  }
}

export function createSupabaseSyncTransport(): SyncTransport {
  const supabase = createSupabaseBrowserClient();

  return {
    submit: async (operation: SyncOperation) => {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session) throw new Error("Sessao de autenticacao ausente");

      if (operation.recordType === "photograph") {
        const photographId = String(operation.payload.photographId);
        const photograph = await db.photographs.get(photographId);
        if (!photograph) {
          if (operation.operationType === "delete") {
            const { error: metadataDeleteError } = await supabase
              .from("photographs")
              .delete()
              .eq("id", photographId)
              .eq("owner_id", session.user.id);
            if (metadataDeleteError) throw new Error(`Falha ao excluir fotografia: ${metadataDeleteError.message}`);
          }
          return;
        }
        if (operation.operationType === "delete") {
          const extension =
            photograph.mimeType === "image/png"
              ? "png"
              : photograph.mimeType === "image/jpeg"
                ? "jpg"
                : "bin";
          const storagePath = `${session.user.id}/${photograph.recordId}/${photographId}.${extension}`;
          const { error: storageDeleteError } = await supabase.storage
            .from("siga-photographs")
            .remove([storagePath]);
          if (storageDeleteError) throw new Error(`Falha ao excluir arquivo: ${storageDeleteError.message}`);
          const { error: metadataDeleteError } = await supabase
            .from("photographs")
            .delete()
            .eq("id", photographId)
            .eq("owner_id", session.user.id);
          if (metadataDeleteError) throw new Error(`Falha ao excluir metadados da fotografia: ${metadataDeleteError.message}`);
          await db.photographs.delete(photographId);
          return;
        }
        await db.photographs.update(photographId, { uploadStatus: "uploading" });

        const extension =
          photograph.mimeType === "image/png"
            ? "png"
            : photograph.mimeType === "image/jpeg"
              ? "jpg"
              : "bin";
        const storagePath = `${session.user.id}/${photograph.recordId}/${photographId}.${extension}`;
        const uploaded = await supabase.storage
          .from("siga-photographs")
          .upload(storagePath, photograph.blob, {
            contentType: photograph.mimeType,
            upsert: true,
          });
        if (uploaded.error) throw new Error(`Falha no upload da fotografia: ${uploaded.error.message}`);

        const { error: metadataError } = await supabase.from("photographs").upsert({
          id: photographId,
          record_id: photograph.recordId,
          record_type:
            operation.payload.recordType ??
            (await findRecordType(photograph.recordId)),
          owner_id: session.user.id,
          mime_type: photograph.mimeType,
          size: photograph.size,
          captured_at: photograph.capturedAt,
          latitude: photograph.latitude ?? null,
          longitude: photograph.longitude ?? null,
          original_name: photograph.originalName ?? null,
          "order": photograph.order ?? 0,
          storage_path: storagePath,
          uploaded_at: new Date().toISOString(),
        }, { onConflict: "id" });
        if (metadataError) throw new Error(`Falha ao confirmar fotografia: ${metadataError.message}`);

        await db.photographs.update(photographId, {
          uploadStatus: "uploaded",
          uploadedAt: new Date().toISOString(),
        });
        return;
      }

      const table =
        operation.recordType === "anexo_a"
          ? "anexoA"
          : operation.recordType === "anexo_b"
            ? "anexoB"
            : "anexoC";
      const remoteTable =
        operation.recordType === "anexo_a"
          ? "anexo_a"
          : operation.recordType === "anexo_b"
            ? "anexo_b"
            : "anexo_c";
      const record = await db[table].get(operation.recordId);
      if (!record) {
        if (operation.operationType === "delete") return;
        throw new Error("Registro local nao encontrado");
      }

      if (operation.operationType === "delete") {
        const { error } = await supabase
          .from(remoteTable)
          .update({
            deleted_at: record.deletedAt ?? new Date().toISOString(),
            sync_status: "synced",
            updated_at: record.updatedAt,
          })
          .eq("id", record.id)
          .eq("owner_id", session.user.id);
        if (error) throw new Error(`Falha ao excluir registro: ${error.message}`);
        return;
      }

      if (operation.operationType === "update") {
        const remote = await supabase
          .from(remoteTable)
          .select("updated_at")
          .eq("id", record.id)
          .maybeSingle();
        if (remote.error) throw new Error(`Falha ao verificar conflito: ${remote.error.message}`);
        if (remote.data?.updated_at) {
          const remoteUpdatedAt = Date.parse(remote.data.updated_at);
          const localUpdatedAt = Date.parse(record.updatedAt);
          if (remoteUpdatedAt > localUpdatedAt) {
            await db[table].update(record.id, { syncStatus: "error" });
            throw new SyncConflictError(record.id);
          }
        }
      }

      const { error } = await supabase.from(remoteTable).upsert({
        id: record.id,
        owner_id: session.user.id,
        schema_version: record.schemaVersion,
        data: record.data,
        sync_status: "synced",
        created_at: record.createdAt,
        updated_at: record.updatedAt,
        deleted_at: record.deletedAt ?? null,
      }, { onConflict: "id" });
      if (error) throw new Error(`Falha ao sincronizar registro: ${error.message}`);
    },
  };
}

async function findRecordType(recordId: string): Promise<"anexo_a" | "anexo_b" | "anexo_c"> {
  if (await db.anexoA.get(recordId)) return "anexo_a";
  if (await db.anexoB.get(recordId)) return "anexo_b";
  return "anexo_c";
}
