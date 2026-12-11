import { photographRepository } from "@/db/repositories";
import { syncQueueRepository } from "@/db/repositories";
import type { Photograph, SyncOperation } from "@/domain/types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export async function savePhotograph(
  photograph: Omit<Photograph, "size" | "uploadStatus"> & { blob: Blob; actorId?: string },
) {
  const { actorId, ...photoData } = photograph;
  const persisted: Photograph = {
    ...photoData,
    ownerId: photoData.ownerId ?? actorId,
    size: photoData.blob.size,
    mimeType: photoData.blob.type || photoData.mimeType,
    uploadStatus: "pending_upload",
  };
  const now = new Date().toISOString();
  const pending = await syncQueueRepository.find(
    persisted.recordId,
    (operation) =>
      operation.recordType === "photograph" &&
      operation.operationType !== "delete" &&
      operation.payload.photographId === persisted.id &&
      ["pending", "failed", "conflict"].includes(operation.status) &&
      (operation.actorId === actorId ||
        (!operation.actorId && persisted.ownerId === actorId)),
  );
  const operation: SyncOperation = {
    id: pending?.id ?? crypto.randomUUID(),
    idempotencyKey: `photograph:${persisted.id}:create`,
    actorId,
    recordId: persisted.recordId,
    recordType: "photograph",
    operationType: "create",
    payload: { photographId: persisted.id, recordId: persisted.recordId },
    attempts: 0,
    status: "pending",
    createdAt: pending?.createdAt ?? now,
    updatedAt: now,
    nextAttemptAt: now,
  };
  await photographRepository.saveWithOperation(persisted, operation);
  return persisted;
}

export async function loadRemotePhotographs(recordId: string) {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.from("photographs")
    .select("id,record_id,owner_id,mime_type,size,captured_at,latitude,longitude,original_name,caption,order,storage_path,uploaded_at")
    .eq("record_id", recordId);
  if (error) throw error;

  for (const row of data ?? []) {
    const cached = await photographRepository.getById(row.id);
    if (cached?.uploadStatus === "uploaded" && cached.blob.size > 0) continue;
    const { data: blob, error: downloadError } = await supabase.storage
      .from("siga-photographs")
      .download(row.storage_path);
    if (downloadError || !blob) throw downloadError ?? new Error("Fotografia não encontrada.");
    await photographRepository.put({
      id: row.id,
      recordId: row.record_id,
      ownerId: row.owner_id,
      storagePath: row.storage_path,
      originalName: row.original_name ?? undefined,
      caption: row.caption ?? undefined,
      order: row.order,
      blob,
      mimeType: row.mime_type,
      size: row.size,
      capturedAt: row.captured_at,
      latitude: row.latitude ?? undefined,
      longitude: row.longitude ?? undefined,
      uploadStatus: "uploaded",
      uploadedAt: row.uploaded_at ?? undefined,
    });
  }
}
