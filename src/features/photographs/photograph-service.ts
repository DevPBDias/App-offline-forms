import { photographRepository } from "@/db/repositories";
import { db } from "@/db/schema";
import type { Photograph } from "@/domain/types";

export async function savePhotograph(
  photograph: Omit<Photograph, "size" | "uploadStatus"> & { blob: Blob },
) {
  const persisted: Photograph = {
    ...photograph,
    size: photograph.blob.size,
    mimeType: photograph.blob.type || photograph.mimeType,
    uploadStatus: "pending_upload",
  };
  await photographRepository.put(persisted);
  await db.syncOperations.put({
    id: crypto.randomUUID(),
    idempotencyKey: `photograph:${persisted.id}:create`,
    recordId: persisted.recordId,
    recordType: "photograph",
    operationType: "create",
    payload: { photographId: persisted.id, recordId: persisted.recordId },
    attempts: 0,
    status: "pending",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    nextAttemptAt: new Date().toISOString(),
  });
  return persisted;
}
