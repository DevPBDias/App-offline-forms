import { db } from "@/db/schema";
import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  Photograph,
  SyncOperation,
} from "@/domain/types";
import {
  encodeLocalOperation,
  encodeLocalPhotograph,
  encodeLocalRecord,
  findLocalSyncOperation,
  getLocalPhotograph,
  getLocalPhotographsByRecordId,
  getLocalRecord,
  getLocalRecords,
  getLocalSyncOperationByIdempotencyKey,
  getLocalSyncOperations,
  getLocalSyncOperationsByRecordId,
  putLocalPhotograph,
  putLocalSyncOperation,
} from "@/db/local-store";

function utcNow() {
  return new Date().toISOString();
}

async function queuePhotographDelete(
  photograph: Photograph,
  actorId?: string,
) {
  const now = utcNow();
  const idempotencyKey = `photograph:${photograph.id}:delete`;
  const operation: SyncOperation = {
    id: crypto.randomUUID(),
    idempotencyKey,
    actorId: actorId ?? photograph.ownerId,
    recordId: photograph.recordId,
    recordType: "photograph",
    operationType: "delete",
    payload: { photographId: photograph.id, recordId: photograph.recordId },
    attempts: 0,
    status: "pending",
    createdAt: now,
    updatedAt: now,
    nextAttemptAt: now,
  };
  const storedOperation = await encodeLocalOperation(operation);

  await db.transaction("rw", db.photographs, db.syncOperations, async () => {
    const storedPhotograph = await db.photographs.get(photograph.id);
    if (!storedPhotograph) return;
    const existing = await db.syncOperations
      .where("idempotencyKey")
      .equals(idempotencyKey)
      .first();
    if (existing) return;

    await db.photographs.update(photograph.id, { uploadStatus: "pending_delete" });
    await db.syncOperations.add(storedOperation);
  });
}

async function getVisiblePhotographsByRecordId(recordId: string) {
  const [photographs, operations] = await Promise.all([
    getLocalPhotographsByRecordId(recordId),
    getLocalSyncOperationsByRecordId(recordId),
  ]);
  const deletedIds = new Set(
    operations
      .filter(
        (operation) =>
          operation.recordType === "photograph" &&
          operation.operationType === "delete",
      )
      .map((operation) => operation.payload.photographId)
      .filter((id): id is string => typeof id === "string"),
  );
  return photographs.filter((photograph) => !deletedIds.has(photograph.id));
}

async function putRecord<T extends AnexoARecord | AnexoBRecord | AnexoCRecord>(
  table: "anexoA" | "anexoB" | "anexoC",
  record: T,
  operationType: "create" | "update",
  actorId = record.ownerId,
) {
  const operation: SyncOperation = {
    id: crypto.randomUUID(),
    idempotencyKey: `${table}:${record.id}:${record.updatedAt}`,
    actorId,
    recordId: record.id,
    recordType: table === "anexoA" ? "anexo_a" : table === "anexoB" ? "anexo_b" : "anexo_c",
    operationType,
    payload: { id: record.id, data: record.data },
    attempts: 0,
    status: "pending",
    createdAt: utcNow(),
    updatedAt: utcNow(),
    nextAttemptAt: utcNow(),
  };

  const [storedRecord, storedOperation] = await Promise.all([
    encodeLocalRecord(table, record),
    encodeLocalOperation(operation),
  ]);
  await db.transaction("rw", db[table], db.syncOperations, async () => {
    await db[table].put(storedRecord);
    const existing = await db.syncOperations
      .where("idempotencyKey")
      .equals(operation.idempotencyKey)
      .first();
    if (!existing) await db.syncOperations.put(storedOperation);
  });
  return record;
}

export const anexoARepository = {
  getAll: () => getLocalRecords<AnexoARecord>("anexoA"),
  getById: (id: string) => getLocalRecord<AnexoARecord>("anexoA", id),
  create: (record: AnexoARecord) => putRecord("anexoA", record, "create"),
  update: (record: AnexoARecord, actorId?: string) =>
    putRecord("anexoA", { ...record, updatedAt: utcNow(), syncStatus: "pending" }, "update", actorId),
  delete: async (id: string, actorId?: string) => {
    const record = await getLocalRecord<AnexoARecord>("anexoA", id);
    if (!record) return;
    const now = utcNow();
    const operation: SyncOperation = {
      id: crypto.randomUUID(),
      idempotencyKey: `anexoA:${id}:delete:${now}`,
      actorId: actorId ?? record.ownerId,
      recordId: id,
      recordType: "anexo_a",
      operationType: "delete",
      payload: { id },
      attempts: 0,
      status: "pending",
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
    };
    const storedOperation = await encodeLocalOperation(operation);
    await db.transaction("rw", db.anexoA, db.syncOperations, async () => {
      await db.anexoA.update(id, { deletedAt: now, syncStatus: "pending", updatedAt: now });
      await db.syncOperations.put(storedOperation);
    });
  },
};

export const anexoBRepository = {
  getAll: () => getLocalRecords<AnexoBRecord>("anexoB"),
  getById: (id: string) => getLocalRecord<AnexoBRecord>("anexoB", id),
  create: (record: AnexoBRecord) => putRecord("anexoB", record, "create"),
  update: (record: AnexoBRecord, actorId?: string) =>
    putRecord("anexoB", { ...record, updatedAt: utcNow(), syncStatus: "pending" }, "update", actorId),
  delete: async (id: string, actorId?: string) => {
    const record = await getLocalRecord<AnexoBRecord>("anexoB", id);
    if (!record) return;
    const now = utcNow();
    const operation: SyncOperation = {
      id: crypto.randomUUID(),
      idempotencyKey: `anexoB:${id}:delete:${now}`,
      actorId: actorId ?? record.ownerId,
      recordId: id,
      recordType: "anexo_b",
      operationType: "delete",
      payload: { id },
      attempts: 0,
      status: "pending",
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
    };
    const storedOperation = await encodeLocalOperation(operation);
    await db.transaction("rw", db.anexoB, db.syncOperations, async () => {
      await db.anexoB.update(id, { deletedAt: now, syncStatus: "pending", updatedAt: now });
      await db.syncOperations.put(storedOperation);
    });
  },
};

export const anexoCRepository = {
  getAll: () => getLocalRecords<AnexoCRecord>("anexoC"),
  getById: (id: string) => getLocalRecord<AnexoCRecord>("anexoC", id),
  create: (record: AnexoCRecord) => putRecord("anexoC", record, "create"),
  update: (record: AnexoCRecord, actorId?: string) =>
    putRecord("anexoC", { ...record, updatedAt: utcNow(), syncStatus: "pending" }, "update", actorId),
  delete: async (id: string, actorId?: string) => {
    const record = await getLocalRecord<AnexoCRecord>("anexoC", id);
    if (!record) return;
    const now = utcNow();
    const operation: SyncOperation = {
      id: crypto.randomUUID(),
      idempotencyKey: `anexoC:${id}:delete:${now}`,
      actorId: actorId ?? record.ownerId,
      recordId: id,
      recordType: "anexo_c",
      operationType: "delete",
      payload: { id },
      attempts: 0,
      status: "pending",
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
    };
    const storedOperation = await encodeLocalOperation(operation);
    await db.transaction("rw", db.anexoC, db.syncOperations, async () => {
      await db.anexoC.update(id, { deletedAt: now, syncStatus: "pending", updatedAt: now });
      await db.syncOperations.put(storedOperation);
    });
  },
};

export const photographRepository = {
  getByRecordId: getVisiblePhotographsByRecordId,
  getById: (id: string) => getLocalPhotograph(id),
  put: (photo: Photograph) => putLocalPhotograph(photo),
  encode: (photo: Photograph) => encodeLocalPhotograph(photo),
  saveWithOperation: async (
    photo: Photograph,
    operation: SyncOperation,
  ) => {
    const [storedPhoto, storedOperation] = await Promise.all([
      encodeLocalPhotograph(photo),
      encodeLocalOperation(operation),
    ]);
    await db.transaction("rw", db.photographs, db.syncOperations, async () => {
      await db.photographs.put(storedPhoto);
      await db.syncOperations.put(storedOperation);
    });
  },
  delete: async (id: string, actorId?: string) => {
    const photograph = await getLocalPhotograph(id);
    if (!photograph) return;
    await queuePhotographDelete(photograph, actorId);
  },
  deleteByRecordId: async (recordId: string, actorId?: string) => {
    const photographs = await getVisiblePhotographsByRecordId(recordId);
    for (const photograph of photographs) {
      await queuePhotographDelete(photograph, actorId);
    }
  },
};

export const syncQueueRepository = {
  getPending: () => getLocalSyncOperations(["pending", "failed"]),
  getByIdempotencyKey: (key: string) =>
    getLocalSyncOperationByIdempotencyKey(key),
  find: (recordId: string, predicate: (operation: SyncOperation) => boolean) =>
    findLocalSyncOperation(recordId, predicate),
  put: (operation: SyncOperation) => putLocalSyncOperation(operation),
};
