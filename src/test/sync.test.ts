import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import { SyncService, type SyncTransport } from "@/sync/sync-service";
import { photographRepository } from "@/db/repositories";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("outbox synchronization", () => {
  it("retries and resumes a failed operation", async () => {
    const operation = {
      id: crypto.randomUUID(),
      idempotencyKey: "anexo_a:test",
      recordId: crypto.randomUUID(),
      recordType: "anexo_a" as const,
      operationType: "create" as const,
      payload: { test: true },
      attempts: 0,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    await db.syncOperations.put(operation);
    let calls = 0;
    const transport: SyncTransport = {
      submit: async () => {
        calls += 1;
        if (calls === 1) throw new Error("rede indisponivel");
      },
    };
    const service = new SyncService(transport, 3);
    await service.resume();
    expect((await db.syncOperations.get(operation.id))?.status).toBe("pending");
    await db.syncOperations.update(operation.id, { nextAttemptAt: new Date().toISOString() });
    await service.resume();
    expect((await db.syncOperations.get(operation.id))?.status).toBe("completed");
  });

  it("does not resend an operation after it is completed", async () => {
    let calls = 0;
    await db.syncOperations.put({
      id: crypto.randomUUID(),
      idempotencyKey: "anexo_b:completed",
      recordId: crypto.randomUUID(),
      recordType: "anexo_b",
      operationType: "create",
      payload: {},
      attempts: 1,
      status: "completed",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    });
    await new SyncService({ submit: async () => { calls += 1; } }).resume();
    expect(calls).toBe(0);
  });

  it("keeps a photograph available until a delete operation is confirmed", async () => {
    const photograph = {
      id: crypto.randomUUID(),
      recordId: crypto.randomUUID(),
      blob: new Blob(["foto"]),
      mimeType: "image/jpeg",
      size: 4,
      capturedAt: new Date().toISOString(),
      uploadStatus: "pending_upload" as const,
    };
    await photographRepository.put(photograph);
    await photographRepository.delete(photograph.id);
    expect(await db.photographs.get(photograph.id)).toBeTruthy();
    const operations = await db.syncOperations.toArray();
    expect(operations.some((operation) =>
      operation.recordType === "photograph"
      && operation.operationType === "delete"
      && operation.payload.photographId === photograph.id
    )).toBe(true);
  });

  it("preserves a deleted local record and creates a delete operation", async () => {
    const record = {
      id: crypto.randomUUID(),
      ownerId: crypto.randomUUID(),
      schemaVersion: 1,
      syncStatus: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: {},
    };
    await db.anexoA.put(record);
    const { anexoARepository } = await import("@/db/repositories");
    await anexoARepository.delete(record.id);
    expect((await db.anexoA.get(record.id))?.deletedAt).toBeTruthy();
    expect((await db.syncOperations.toArray()).some((operation) =>
      operation.operationType === "delete"
      && operation.recordId === record.id
    )).toBe(true);
  });
});
