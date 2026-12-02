import { db } from "@/db/schema";
import type { SyncOperation } from "@/domain/types";

export interface SyncTransport {
  submit(operation: SyncOperation): Promise<void>;
}

export class SyncService {
  constructor(
    private readonly transport: SyncTransport,
    private readonly maxAttempts = 8,
  ) {}

  async resume(): Promise<number> {
    const now = Date.now();
    const operations = await db.syncOperations
      .where("status")
      .anyOf(["pending", "failed"])
      .toArray();

    let processed = 0;
    for (const operation of operations) {
      if (
        operation.attempts >= this.maxAttempts ||
        Date.parse(operation.nextAttemptAt) > now
      ) {
        continue;
      }

      await db.syncOperations.update(operation.id, {
        status: "syncing",
        updatedAt: new Date().toISOString(),
      });

      try {
        await this.transport.submit(operation);
        await db.transaction("rw", db.syncOperations, async () => {
          await db.syncOperations.update(operation.id, {
            status: "completed",
            attempts: operation.attempts + 1,
            updatedAt: new Date().toISOString(),
          });
        });
        if (operation.recordType !== "photograph") {
          const table =
            operation.recordType === "anexo_a"
              ? db.anexoA
              : operation.recordType === "anexo_b"
                ? db.anexoB
                : db.anexoC;
          await table.update(operation.recordId, { syncStatus: "synced" });
        }
        processed += 1;
      } catch (error) {
        const attempts = operation.attempts + 1;
        const delayMs = Math.min(60_000, 1_000 * 2 ** (attempts - 1));
        const message = error instanceof Error ? error.message : "Falha desconhecida";
        await db.syncOperations.update(operation.id, {
          status: attempts >= this.maxAttempts ? "failed" : "pending",
          attempts,
          lastError: message,
          nextAttemptAt: new Date(Date.now() + delayMs).toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    }
    return processed;
  }
}
