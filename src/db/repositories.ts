import { db } from "@/db/schema";
import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  Photograph,
  SyncOperation,
} from "@/domain/types";

function utcNow() {
  return new Date().toISOString();
}

async function putRecord<T extends AnexoARecord | AnexoBRecord | AnexoCRecord>(
  table: "anexoA" | "anexoB" | "anexoC",
  record: T,
  operationType: "create" | "update",
) {
  const operation: SyncOperation = {
    id: crypto.randomUUID(),
    idempotencyKey: `${table}:${record.id}:${record.updatedAt}`,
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

  await db.transaction("rw", db[table], db.syncOperations, async () => {
    await db[table].put(record);
    const existing = await db.syncOperations
      .where("idempotencyKey")
      .equals(operation.idempotencyKey)
      .first();
    if (!existing) await db.syncOperations.put(operation);
  });
  return record;
}

export const anexoARepository = {
  getAll: () => db.anexoA.toArray(),
  getById: (id: string) => db.anexoA.get(id),
  create: (record: AnexoARecord) => putRecord("anexoA", record, "create"),
  update: (record: AnexoARecord) =>
    putRecord("anexoA", { ...record, updatedAt: utcNow(), syncStatus: "pending" }, "update"),
  delete: async (id: string) => {
    const record = await db.anexoA.get(id);
    if (!record) return;
    const now = utcNow();
    await db.transaction("rw", db.anexoA, db.syncOperations, async () => {
      await db.anexoA.update(id, { deletedAt: now, syncStatus: "pending", updatedAt: now });
      await db.syncOperations.put({
        id: crypto.randomUUID(),
        idempotencyKey: `anexoA:${id}:delete:${now}`,
        recordId: id,
        recordType: "anexo_a",
        operationType: "delete",
        payload: { id },
        attempts: 0,
        status: "pending",
        createdAt: now,
        updatedAt: now,
        nextAttemptAt: now,
      });
    });
  },
};

export const anexoBRepository = {
  getAll: () => db.anexoB.toArray(),
  getById: (id: string) => db.anexoB.get(id),
  create: (record: AnexoBRecord) => putRecord("anexoB", record, "create"),
  update: (record: AnexoBRecord) =>
    putRecord("anexoB", { ...record, updatedAt: utcNow(), syncStatus: "pending" }, "update"),
  delete: async (id: string) => {
    const record = await db.anexoB.get(id);
    if (!record) return;
    const now = utcNow();
    await db.transaction("rw", db.anexoB, db.syncOperations, async () => {
      await db.anexoB.update(id, { deletedAt: now, syncStatus: "pending", updatedAt: now });
      await db.syncOperations.put({
        id: crypto.randomUUID(),
        idempotencyKey: `anexoB:${id}:delete:${now}`,
        recordId: id,
        recordType: "anexo_b",
        operationType: "delete",
        payload: { id },
        attempts: 0,
        status: "pending",
        createdAt: now,
        updatedAt: now,
        nextAttemptAt: now,
      });
    });
  },
};

export const anexoCRepository = {
  getAll: () => db.anexoC.toArray(),
  getById: (id: string) => db.anexoC.get(id),
  create: (record: AnexoCRecord) => putRecord("anexoC", record, "create"),
  update: (record: AnexoCRecord) =>
    putRecord("anexoC", { ...record, updatedAt: utcNow(), syncStatus: "pending" }, "update"),
  delete: async (id: string) => {
    const record = await db.anexoC.get(id);
    if (!record) return;
    const now = utcNow();
    await db.transaction("rw", db.anexoC, db.syncOperations, async () => {
      await db.anexoC.update(id, { deletedAt: now, syncStatus: "pending", updatedAt: now });
      await db.syncOperations.put({
        id: crypto.randomUUID(),
        idempotencyKey: `anexoC:${id}:delete:${now}`,
        recordId: id,
        recordType: "anexo_c",
        operationType: "delete",
        payload: { id },
        attempts: 0,
        status: "pending",
        createdAt: now,
        updatedAt: now,
        nextAttemptAt: now,
      });
    });
  },
};

export const photographRepository = {
  getByRecordId: (recordId: string) =>
    db.photographs.where("recordId").equals(recordId).sortBy("capturedAt"),
  getById: (id: string) => db.photographs.get(id),
  put: (photo: Photograph) => db.photographs.put(photo),
  delete: async (id: string) => {
    const photograph = await db.photographs.get(id);
    if (!photograph) return;
    await db.transaction("rw", db.photographs, db.syncOperations, async () => {
      await db.photographs.update(id, { uploadStatus: "error_upload", error: "Exclusao pendente" });
      await db.syncOperations.put({
        id: crypto.randomUUID(),
        idempotencyKey: `photograph:${id}:delete:${utcNow()}`,
        recordId: photograph.recordId,
        recordType: "photograph",
        operationType: "delete",
        payload: { photographId: id, recordId: photograph.recordId },
        attempts: 0,
        status: "pending",
        createdAt: utcNow(),
        updatedAt: utcNow(),
        nextAttemptAt: utcNow(),
      });
    });
  },
};

export const syncQueueRepository = {
  getPending: () =>
    db.syncOperations
      .where("status")
      .anyOf(["pending", "failed"])
      .toArray(),
  getByIdempotencyKey: (key: string) =>
    db.syncOperations.where("idempotencyKey").equals(key).first(),
  put: (operation: SyncOperation) => db.syncOperations.put(operation),
};
