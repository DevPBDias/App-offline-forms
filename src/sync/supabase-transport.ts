import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  SyncOperation,
} from "@/domain/types";
import { db } from "@/db/schema";
import {
  deleteLocalPhotograph,
  getLocalPhotograph,
  getLocalRecord,
  putLocalRecord,
  updateLocalPhotograph,
  updateLocalRecord,
} from "@/db/local-store";
import { isSigaAdmin } from "@/features/auth/admin";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { SyncConflictError, SyncSessionChangedError } from "@/sync/sync-errors";
import type { SyncTransport } from "@/sync/sync-service";

type RemoteFormRecord = {
  id: string;
  owner_id: string;
  schema_version: number;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

type LocalFormRecord = AnexoARecord | AnexoBRecord | AnexoCRecord;
type LocalFormTable = typeof db.anexoA | typeof db.anexoB | typeof db.anexoC;

const REMOTE_PAGE_SIZE = 500;

export function createSupabaseSyncTransport(
  expectedUserId?: string,
): SyncTransport {
  const supabase = createSupabaseBrowserClient();

  return {
    pull: async () => {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session)
        throw new Error("Sessao de autenticacao ausente");
      if (expectedUserId && session.user.id !== expectedUserId) {
        throw new SyncSessionChangedError();
      }

      const admin = isSigaAdmin(session.user);
      let imported = 0;
      const tables = [
        { remote: "anexo_a", local: db.anexoA },
        { remote: "anexo_b", local: db.anexoB },
        { remote: "anexo_c", local: db.anexoC },
      ] as const;

      for (const { remote, local } of tables) {
        for (let offset = 0; ; offset += REMOTE_PAGE_SIZE) {
          let query = supabase
            .from(remote)
            .select(
              "id,owner_id,schema_version,data,created_at,updated_at,deleted_at",
            )
            .order("updated_at", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + REMOTE_PAGE_SIZE - 1);
          if (!admin) query = query.eq("owner_id", session.user.id);

          const { data, error } = await query;
          if (error)
            throw new Error(
              `Falha ao receber formularios ${remote}: ${error.message}`,
            );

          const records = (data ?? []) as unknown as RemoteFormRecord[];
          imported += await mergeRemoteRecords(local, records);
          if (records.length < REMOTE_PAGE_SIZE) break;
        }
      }

      return imported;
    },
    submit: async (operation: SyncOperation) => {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session)
        throw new Error("Sessao de autenticacao ausente");
      if (
        (expectedUserId && session.user.id !== expectedUserId) ||
        (operation.actorId && operation.actorId !== session.user.id)
      ) {
        throw new SyncSessionChangedError();
      }

      if (operation.recordType === "photograph") {
        const photographId = String(operation.payload.photographId);
        const photograph = await getLocalPhotograph(photographId);
        if (!photograph) {
          if (operation.operationType === "delete") {
            const { error: metadataDeleteError } = await supabase
              .from("photographs")
              .delete()
              .eq("id", photographId)
              .eq("owner_id", session.user.id);
            if (metadataDeleteError)
              throw new Error(
                `Falha ao excluir fotografia: ${metadataDeleteError.message}`,
              );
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
          const storagePath =
            photograph.storagePath ??
            `${photograph.ownerId ?? session.user.id}/${photograph.recordId}/${photographId}.${extension}`;
          const { error: storageDeleteError } = await supabase.storage
            .from("siga-photographs")
            .remove([storagePath]);
          if (storageDeleteError)
            throw new Error(
              `Falha ao excluir arquivo: ${storageDeleteError.message}`,
            );
          const { error: metadataDeleteError } = await supabase
            .from("photographs")
            .delete()
            .eq("id", photographId)
            .eq("owner_id", photograph.ownerId ?? session.user.id);
          if (metadataDeleteError)
            throw new Error(
              `Falha ao excluir metadados da fotografia: ${metadataDeleteError.message}`,
            );
          await deleteLocalPhotograph(photographId);
          return;
        }
        await updateLocalPhotograph(photographId, {
          uploadStatus: "uploading",
        });

        const extension =
          photograph.mimeType === "image/png"
            ? "png"
            : photograph.mimeType === "image/jpeg"
              ? "jpg"
              : "bin";
        const storagePath =
          photograph.storagePath ??
          `${photograph.ownerId ?? session.user.id}/${photograph.recordId}/${photographId}.${extension}`;
        const uploaded = await supabase.storage
          .from("siga-photographs")
          .upload(storagePath, photograph.blob, {
            contentType: photograph.mimeType,
            upsert: true,
          });
        if (uploaded.error)
          throw new Error(
            `Falha no upload da fotografia: ${uploaded.error.message}`,
          );

        const { error: metadataError } = await supabase
          .from("photographs")
          .upsert(
            {
              id: photographId,
              record_id: photograph.recordId,
              record_type:
                operation.payload.recordType ??
                (await findRecordType(photograph.recordId)),
              owner_id: photograph.ownerId ?? session.user.id,
              mime_type: photograph.mimeType,
              size: photograph.size,
              captured_at: photograph.capturedAt,
              latitude: photograph.latitude ?? null,
              longitude: photograph.longitude ?? null,
              original_name: photograph.originalName ?? null,
              caption: photograph.caption?.trim() || null,
              order: photograph.order ?? 0,
              storage_path: storagePath,
              uploaded_at: new Date().toISOString(),
            },
            { onConflict: "id" },
          );
        if (metadataError)
          throw new Error(
            `Falha ao confirmar fotografia: ${metadataError.message}`,
          );

        await updateLocalPhotograph(photographId, {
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
      const record = await getLocalRecord<
        AnexoARecord | AnexoBRecord | AnexoCRecord
      >(table, operation.recordId);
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
          .eq("owner_id", record.ownerId);
        if (error)
          throw new Error(`Falha ao excluir registro: ${error.message}`);
        return;
      }

      if (operation.operationType === "update") {
        const remote = await supabase
          .from(remoteTable)
          .select("updated_at")
          .eq("id", record.id)
          .maybeSingle();
        if (remote.error)
          throw new Error(
            `Falha ao verificar conflito: ${remote.error.message}`,
          );
        if (remote.data?.updated_at) {
          const remoteUpdatedAt = Date.parse(remote.data.updated_at);
          const localUpdatedAt = Date.parse(record.updatedAt);
          if (remoteUpdatedAt > localUpdatedAt) {
            await updateLocalRecord(table, record.id, { syncStatus: "error" });
            throw new SyncConflictError(record.id);
          }
        }
      }

      const { error } = await supabase.from(remoteTable).upsert(
        {
          id: record.id,
          owner_id: record.ownerId,
          schema_version: record.schemaVersion,
          data: record.data,
          sync_status: "synced",
          created_at: record.createdAt,
          updated_at: record.updatedAt,
          deleted_at: record.deletedAt ?? null,
        },
        { onConflict: "id" },
      );
      if (error)
        throw new Error(`Falha ao sincronizar registro: ${error.message}`);
    },
  };
}

export async function mergeRemoteRecords(
  table: LocalFormTable,
  rows: RemoteFormRecord[],
): Promise<number> {
  let imported = 0;
  const tableName =
    table === db.anexoA ? "anexoA" : table === db.anexoB ? "anexoB" : "anexoC";
  for (const row of rows) {
    const record: LocalFormRecord = {
      id: row.id,
      ownerId: row.owner_id,
      schemaVersion: row.schema_version,
      data: row.data,
      syncStatus: "synced",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at ?? undefined,
    };

    const existing = await getLocalRecord<
      AnexoARecord | AnexoBRecord | AnexoCRecord
    >(tableName, record.id);
    if (
      existing &&
      (existing.syncStatus !== "synced" ||
        Date.parse(record.updatedAt) <= Date.parse(existing.updatedAt))
    )
      continue;
    await putLocalRecord(tableName, record);
    imported += 1;
  }
  return imported;
}

async function findRecordType(
  recordId: string,
): Promise<"anexo_a" | "anexo_b" | "anexo_c"> {
  if (await db.anexoA.get(recordId)) return "anexo_a";
  if (await db.anexoB.get(recordId)) return "anexo_b";
  return "anexo_c";
}
