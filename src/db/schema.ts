import Dexie, { type EntityTable } from "dexie";
import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  OfflineVault,
  PersistedVaultSession,
  Photograph,
  StoredAnexoARecord,
  StoredAnexoBRecord,
  StoredAnexoCRecord,
  StoredPhotograph,
  StoredSyncOperation,
  SyncOperation,
} from "@/domain/types";

export class SigaDatabase extends Dexie {
  anexoA!: EntityTable<StoredAnexoARecord, "id">;
  anexoB!: EntityTable<StoredAnexoBRecord, "id">;
  anexoC!: EntityTable<StoredAnexoCRecord, "id">;
  photographs!: EntityTable<StoredPhotograph, "id">;
  syncOperations!: EntityTable<StoredSyncOperation, "id">;
  offlineVaults!: EntityTable<OfflineVault, "userId">;
  persistedVaultSessions!: EntityTable<PersistedVaultSession, "id">;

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
    this.version(2).stores({
      anexoA: "id, ownerId, syncStatus, updatedAt, deletedAt",
      anexoB: "id, ownerId, syncStatus, updatedAt, deletedAt",
      anexoC: "id, ownerId, syncStatus, updatedAt, deletedAt",
      photographs:
        "id, recordId, uploadStatus, capturedAt, order",
      syncOperations:
        "id, idempotencyKey, actorId, recordId, recordType, status, nextAttemptAt, createdAt",
    });
    this.version(3).stores({
      anexoA: "id, ownerId, vaultUserId, syncStatus, updatedAt, deletedAt",
      anexoB: "id, ownerId, vaultUserId, syncStatus, updatedAt, deletedAt",
      anexoC: "id, ownerId, vaultUserId, syncStatus, updatedAt, deletedAt",
      photographs:
        "id, recordId, ownerId, vaultUserId, uploadStatus, capturedAt, order",
      syncOperations:
        "id, idempotencyKey, actorId, vaultUserId, recordId, recordType, status, nextAttemptAt, createdAt",
      offlineVaults: "userId, &emailHash",
    });
    this.version(4).stores({
      anexoA: "id, ownerId, vaultUserId, syncStatus, updatedAt, deletedAt",
      anexoB: "id, ownerId, vaultUserId, syncStatus, updatedAt, deletedAt",
      anexoC: "id, ownerId, vaultUserId, syncStatus, updatedAt, deletedAt",
      photographs:
        "id, recordId, ownerId, vaultUserId, uploadStatus, capturedAt, order",
      syncOperations:
        "id, idempotencyKey, actorId, vaultUserId, recordId, recordType, status, nextAttemptAt, createdAt",
      offlineVaults: "userId, &emailHash",
      persistedVaultSessions: "id",
    });
  }
}

export const db = new SigaDatabase();
