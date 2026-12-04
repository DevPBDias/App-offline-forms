import { db } from "@/db/schema";
import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  SyncOperation,
  SyncOperationStatus,
} from "@/domain/types";
import {
  SyncConflictError,
  SyncSessionChangedError,
} from "@/sync/sync-errors";
import {
  getLocalPhotograph,
  getLocalRecord,
  getLocalSyncOperation,
  getLocalSyncOperations,
  getLocalSyncOperationsByRecordId,
  updateLocalPhotograph,
  updateLocalRecord,
  updateLocalSyncOperation,
} from "@/db/local-store";

export interface SyncTransport {
  submit(operation: SyncOperation): Promise<void>;
  pull(): Promise<number>;
}

export interface SyncPrincipal {
  userId: string;
  isAdmin: boolean;
}

export interface SyncHealth {
  failed: number;
  conflicts: number;
}

const STALE_OPERATION_MS = 5 * 60_000;

export class SyncService {
  constructor(
    private readonly transport: SyncTransport,
    private readonly maxAttempts = 8,
    private readonly principal?: SyncPrincipal,
  ) {}

  async resume(): Promise<number> {
    await this.recoverStaleOperations();
    const now = Date.now();
    const operations = (await getLocalSyncOperations(["pending", "failed"])).sort(
      (left, right) =>
        Number(
          left.recordType === "photograph" && left.operationType !== "delete",
        ) -
          Number(
            right.recordType === "photograph" && right.operationType !== "delete",
          ) || left.createdAt.localeCompare(right.createdAt),
    );

    let processed = 0;
    for (const operation of operations) {
      if (
        operation.attempts >= this.maxAttempts ||
        Date.parse(operation.nextAttemptAt) > now ||
        !(await this.canSubmit(operation))
      ) {
        continue;
      }

      const claimed = await this.claim(operation.id);
      if (!claimed) continue;
      if (!(await this.canSubmit(claimed))) {
        await updateLocalSyncOperation(claimed.id, {
          status: "pending",
          updatedAt: new Date().toISOString(),
        });
        continue;
      }

      try {
        await this.transport.submit(claimed);
        await this.completeOperation(claimed);
        processed += 1;
      } catch (error) {
        if (error instanceof SyncSessionChangedError) {
          await updateLocalSyncOperation(claimed.id, {
            status: "pending",
            nextAttemptAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          throw error;
        }
        const message = error instanceof Error ? error.message : "Falha desconhecida";
        const conflict = error instanceof SyncConflictError;
        const attempts = claimed.attempts + (conflict ? 0 : 1);
        const delayMs = Math.min(60_000, 1_000 * 2 ** Math.max(0, attempts - 1));
        const status: SyncOperationStatus = conflict
          ? "conflict"
          : attempts >= this.maxAttempts
            ? "failed"
            : "pending";
        await updateLocalSyncOperation(operation.id, {
          status,
          attempts,
          lastError: message,
          nextAttemptAt: new Date(Date.now() + delayMs).toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (claimed.recordType === "photograph") {
          const photographId = String(claimed.payload.photographId ?? "");
          if (photographId) {
            await updateLocalPhotograph(photographId, {
              uploadStatus: claimed.operationType === "delete"
                ? "error_delete"
                : "error_upload",
              error: message,
            });
          }
        } else if (status === "failed") {
          await updateLocalRecord(
            claimed.recordType === "anexo_a"
              ? "anexoA"
              : claimed.recordType === "anexo_b"
                ? "anexoB"
                : "anexoC",
            claimed.recordId,
            { syncStatus: "error" },
          );
        }
      }
    }

    return processed + await this.transport.pull();
  }

  async retryFailed(): Promise<number> {
    const failed = await getLocalSyncOperations(["failed"]);
    let retried = 0;
    for (const operation of failed) {
      if (!(await this.canSubmit(operation))) continue;
      await updateLocalSyncOperation(operation.id, {
        status: "pending",
        attempts: 0,
        lastError: undefined,
        nextAttemptAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      if (operation.recordType === "photograph") {
        await updateLocalPhotograph(String(operation.payload.photographId), {
          uploadStatus: operation.operationType === "delete"
            ? "pending_delete"
            : "pending_upload",
          error: undefined,
        });
      } else {
        await updateLocalRecord(
          operation.recordType === "anexo_a"
            ? "anexoA"
            : operation.recordType === "anexo_b"
              ? "anexoB"
              : "anexoC",
          operation.recordId,
          { syncStatus: "pending" },
        );
      }
      retried += 1;
    }
    return retried;
  }

  async getHealth(): Promise<SyncHealth> {
    const operations = await getLocalSyncOperations(["failed", "conflict"]);
    const health: SyncHealth = { failed: 0, conflicts: 0 };
    for (const operation of operations) {
      if (!(await this.canSubmit(operation))) continue;
      if (operation.status === "conflict") health.conflicts += 1;
      else health.failed += 1;
    }
    return health;
  }

  private async recoverStaleOperations() {
    const cutoff = Date.now() - STALE_OPERATION_MS;
    const syncing = await getLocalSyncOperations(["syncing"]);
    for (const operation of syncing) {
      const updatedAt = Date.parse(operation.updatedAt);
      if (!Number.isFinite(updatedAt) || updatedAt < cutoff) {
        await updateLocalSyncOperation(operation.id, {
          status: "pending",
          lastError: "Operacao interrompida; retomando sincronizacao.",
          nextAttemptAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }

  private async claim(operationId: string): Promise<SyncOperation | undefined> {
    const didClaim = await db.transaction("rw", db.syncOperations, async () => {
      const operation = await db.syncOperations.get(operationId);
      if (!operation || !["pending", "failed"].includes(operation.status)) return undefined;
      if (
        operation.attempts >= this.maxAttempts ||
        Date.parse(operation.nextAttemptAt) > Date.now()
      ) {
        return undefined;
      }
      const claimed = { ...operation, status: "syncing" as const, updatedAt: new Date().toISOString() };
      await db.syncOperations.put(claimed);
      return true;
    });
    if (!didClaim) return undefined;
    return getLocalSyncOperation(operationId);
  }

  private async canSubmit(operation: SyncOperation) {
    if (
      operation.recordType === "photograph" &&
      operation.operationType !== "delete"
    ) {
      const photograph = await getLocalPhotograph(
        String(operation.payload.photographId),
      );
      const parentRecord = await this.localRecordFor(operation.recordId);
      if (
        !photograph ||
        !parentRecord ||
        parentRecord.ownerId !== photograph.ownerId ||
        parentRecord.deletedAt ||
        parentRecord.syncStatus !== "synced"
      ) {
        return false;
      }
    }

    if (!this.principal) return true;
    if (operation.actorId) {
      if (operation.actorId !== this.principal.userId) return false;
      return this.principal.isAdmin ||
        (await this.ownerFor(operation)) === this.principal.userId;
    }
    if (this.principal.isAdmin) return false;
    return (await this.ownerFor(operation)) === this.principal.userId;
  }

  private async ownerFor(operation: SyncOperation): Promise<string | undefined> {
    if (operation.recordType === "photograph") {
      const photograph = await getLocalPhotograph(String(operation.payload.photographId));
      if (photograph?.ownerId) return photograph.ownerId;
    } else {
      return (await getLocalRecord<
        AnexoARecord | AnexoBRecord | AnexoCRecord
      >(
        operation.recordType === "anexo_a"
          ? "anexoA"
          : operation.recordType === "anexo_b"
            ? "anexoB"
            : "anexoC",
        operation.recordId,
      ))?.ownerId;
    }
    for (const table of ["anexoA", "anexoB", "anexoC"] as const) {
      const record = await getLocalRecord<
        AnexoARecord | AnexoBRecord | AnexoCRecord
      >(table, operation.recordId);
      if (record) return record.ownerId;
    }
    return undefined;
  }

  private async localRecordFor(
    recordId: string,
  ): Promise<AnexoARecord | AnexoBRecord | AnexoCRecord | undefined> {
    for (const table of ["anexoA", "anexoB", "anexoC"] as const) {
      const record = await getLocalRecord<
        AnexoARecord | AnexoBRecord | AnexoCRecord
      >(table, recordId);
      if (record) return record;
    }
    return undefined;
  }

  private async completeOperation(operation: SyncOperation) {
    const updatedAt = new Date().toISOString();
    await updateLocalSyncOperation(operation.id, {
      status: "completed",
      attempts: operation.attempts + 1,
      lastError: undefined,
      updatedAt,
    });
    if (operation.recordType === "photograph") return;

    const remaining = (await getLocalSyncOperationsByRecordId(operation.recordId)).find((candidate) =>
      candidate.id !== operation.id &&
      candidate.recordType === operation.recordType &&
      ["pending", "syncing", "failed", "conflict"].includes(candidate.status),
    );
    if (!remaining) {
      await updateLocalRecord(
        operation.recordType === "anexo_a"
          ? "anexoA"
          : operation.recordType === "anexo_b"
            ? "anexoB"
            : "anexoC",
        operation.recordId,
        { syncStatus: "synced" },
      );
    }
  }
}
