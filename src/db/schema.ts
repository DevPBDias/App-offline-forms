import Dexie, { type EntityTable } from "dexie";
import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  Photograph,
  SyncOperation,
} from "@/domain/types";

export class SigaDatabase extends Dexie {
  anexoA!: EntityTable<AnexoARecord, "id">;
  anexoB!: EntityTable<AnexoBRecord, "id">;
  anexoC!: EntityTable<AnexoCRecord, "id">;
  photographs!: EntityTable<Photograph, "id">;
  syncOperations!: EntityTable<SyncOperation, "id">;

  constructor() {
    super("siga-offline");
    this.version(1).stores({
      anexoA: "id, ownerId, syncStatus, updatedAt, deletedAt",
      anexoB: "id, ownerId, syncStatus, updatedAt, deletedAt",
      anexoC: "id, ownerId, syncStatus, updatedAt, deletedAt",
      photographs:
        "id, recordId, uploadStatus, capturedAt, order",
      syncOperations:
        "id, idempotencyKey, recordId, recordType, status, nextAttemptAt, createdAt",
    });
  }
}

export const db = new SigaDatabase();
