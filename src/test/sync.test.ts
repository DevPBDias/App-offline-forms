import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import { SyncService, type SyncTransport } from "@/sync/sync-service";
import { mergeRemoteRecords } from "@/sync/supabase-transport";
import { photographRepository } from "@/db/repositories";
import { savePhotograph } from "@/features/photographs/photograph-service";
import {
  SyncConflictError,
  SyncSessionChangedError,
} from "@/sync/sync-errors";
import {
  deleteLocalPhotograph,
  getLocalPhotograph,
  getLocalRecord,
  getLocalSyncOperations,
  updateLocalPhotograph,
} from "@/db/local-store";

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
      pull: async () => 0,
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
    await new SyncService({
      submit: async () => { calls += 1; },
      pull: async () => 0,
    }).resume();
    expect(calls).toBe(0);
  });

  it("does not submit legacy operations for administrators", async () => {
    const operation = {
      id: crypto.randomUUID(),
      idempotencyKey: "anexo_a:admin-local",
      recordId: crypto.randomUUID(),
      recordType: "anexo_a" as const,
      operationType: "create" as const,
      payload: {},
      attempts: 0,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    await db.syncOperations.put(operation);
    let uploads = 0;
    let pulls = 0;

    await new SyncService({
      submit: async () => { uploads += 1; },
      pull: async () => { pulls += 1; return 2; },
    }, 8, { userId: "admin-1", isAdmin: true }).resume();

    expect(uploads).toBe(0);
    expect(pulls).toBe(1);
    expect((await db.syncOperations.get(operation.id))?.status).toBe("pending");
  });

  it("lets administrators submit only operations created by their own account", async () => {
    const adminOperation = {
      id: crypto.randomUUID(),
      idempotencyKey: "admin-operation",
      actorId: "admin-1",
      recordId: crypto.randomUUID(),
      recordType: "anexo_a" as const,
      operationType: "update" as const,
      payload: {},
      attempts: 0,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    const otherOperation = {
      ...adminOperation,
      id: crypto.randomUUID(),
      idempotencyKey: "other-operation",
      actorId: "user-2",
    };
    await db.syncOperations.bulkPut([adminOperation, otherOperation]);
    const submitted: string[] = [];

    await new SyncService({
      submit: async (operation) => { submitted.push(operation.id); },
      pull: async () => 0,
    }, 8, { userId: "admin-1", isAdmin: true }).resume();

    expect(submitted).toEqual([adminOperation.id]);
    expect((await db.syncOperations.get(otherOperation.id))?.status).toBe("pending");
  });

  it("prevents a regular user from submitting an operation for another owner", async () => {
    const recordId = crypto.randomUUID();
    await db.anexoA.put({
      id: recordId,
      ownerId: "user-2",
      schemaVersion: 1,
      syncStatus: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: {},
    });
    const operation = {
      id: crypto.randomUUID(),
      idempotencyKey: "foreign-owner-operation",
      actorId: "user-1",
      recordId,
      recordType: "anexo_a" as const,
      operationType: "update" as const,
      payload: {},
      attempts: 0,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    await db.syncOperations.put(operation);
    let calls = 0;

    await new SyncService({
      submit: async () => { calls += 1; },
      pull: async () => 0,
    }, 8, { userId: "user-1", isAdmin: false }).resume();

    expect(calls).toBe(0);
    expect((await db.syncOperations.get(operation.id))?.status).toBe("pending");
  });

  it("allows manual retry only for failed operations owned by the active account", async () => {
    const ownRecordId = crypto.randomUUID();
    const foreignRecordId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.anexoA.bulkPut([
      {
        id: ownRecordId,
        ownerId: "user-1",
        schemaVersion: 1,
        syncStatus: "error",
        createdAt: now,
        updatedAt: now,
        data: {},
      },
      {
        id: foreignRecordId,
        ownerId: "user-2",
        schemaVersion: 1,
        syncStatus: "error",
        createdAt: now,
        updatedAt: now,
        data: {},
      },
    ]);
    const makeOperation = (recordId: string, idempotencyKey: string) => ({
      id: crypto.randomUUID(),
      idempotencyKey,
      actorId: "user-1",
      recordId,
      recordType: "anexo_a" as const,
      operationType: "update" as const,
      payload: {},
      attempts: 8,
      status: "failed" as const,
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
    });
    const ownOperation = makeOperation(ownRecordId, "own-failed");
    const foreignOperation = makeOperation(foreignRecordId, "foreign-failed");
    await db.syncOperations.bulkPut([ownOperation, foreignOperation]);
    let calls = 0;
    const service = new SyncService({
      submit: async () => { calls += 1; },
      pull: async () => 0,
    }, 8, { userId: "user-1", isAdmin: false });

    expect(await service.getHealth()).toEqual({ failed: 1, conflicts: 0 });
    expect(await service.retryFailed()).toBe(1);
    await service.resume();

    expect(calls).toBe(1);
    expect((await db.syncOperations.get(ownOperation.id))?.status).toBe("completed");
    expect((await db.syncOperations.get(foreignOperation.id))?.status).toBe("failed");
  });

  it("recovers an operation left syncing after the app was closed", async () => {
    const operation = {
      id: crypto.randomUUID(),
      idempotencyKey: "interrupted-operation",
      recordId: crypto.randomUUID(),
      recordType: "anexo_a" as const,
      operationType: "create" as const,
      payload: {},
      attempts: 0,
      status: "syncing" as const,
      createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      updatedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    await db.syncOperations.put(operation);
    let calls = 0;

    await new SyncService({
      submit: async () => { calls += 1; },
      pull: async () => 0,
    }).resume();

    expect(calls).toBe(1);
    expect((await db.syncOperations.get(operation.id))?.status).toBe("completed");
  });

  it("claims a pending operation once when two sync runs overlap", async () => {
    const operation = {
      id: crypto.randomUUID(),
      idempotencyKey: "concurrent-operation",
      recordId: crypto.randomUUID(),
      recordType: "anexo_a" as const,
      operationType: "create" as const,
      payload: {},
      attempts: 0,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    await db.syncOperations.put(operation);
    let calls = 0;
    let releaseSubmit = () => {};
    const submitBarrier = new Promise<void>((resolve) => { releaseSubmit = resolve; });
    const service = new SyncService({
      submit: async () => {
        calls += 1;
        await submitBarrier;
      },
      pull: async () => 0,
    });

    const first = service.resume();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = service.resume();
    await new Promise((resolve) => setTimeout(resolve, 0));
    releaseSubmit();
    await Promise.all([first, second]);

    expect(calls).toBe(1);
  });

  it("does not consume a retry when the authenticated session changes", async () => {
    const recordId = crypto.randomUUID();
    const operationId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.anexoA.put({
      id: recordId,
      ownerId: "user-1",
      schemaVersion: 1,
      syncStatus: "pending",
      createdAt: now,
      updatedAt: now,
      data: {},
    });
    await db.syncOperations.put({
      id: operationId,
      idempotencyKey: "session-changed",
      actorId: "user-1",
      recordId,
      recordType: "anexo_a",
      operationType: "create",
      payload: {},
      attempts: 0,
      status: "pending",
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
    });
    let pulls = 0;
    const service = new SyncService({
      submit: async () => { throw new SyncSessionChangedError(); },
      pull: async () => { pulls += 1; return 0; },
    }, 8, { userId: "user-1", isAdmin: false });

    await expect(service.resume()).rejects.toBeInstanceOf(SyncSessionChangedError);

    expect(await db.syncOperations.get(operationId)).toMatchObject({
      status: "pending",
      attempts: 0,
    });
    expect(pulls).toBe(0);
  });

  it("stores conflicts as terminal until a user edits and retries the record", async () => {
    const operation = {
      id: crypto.randomUUID(),
      idempotencyKey: "conflicted-operation",
      recordId: crypto.randomUUID(),
      recordType: "anexo_a" as const,
      operationType: "update" as const,
      payload: {},
      attempts: 0,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextAttemptAt: new Date().toISOString(),
    };
    await db.syncOperations.put(operation);
    let calls = 0;
    const service = new SyncService({
      submit: async () => {
        calls += 1;
        throw new SyncConflictError(operation.recordId);
      },
      pull: async () => 0,
    });

    await service.resume();
    await service.resume();

    expect(calls).toBe(1);
    expect((await db.syncOperations.get(operation.id))?.status).toBe("conflict");
  });

  it("imports remote forms without replacing pending or newer local records", async () => {
    const pendingId = crypto.randomUUID();
    const newerLocalId = crypto.randomUUID();
    const sameTimestampId = crypto.randomUUID();
    await db.anexoA.bulkPut([
      {
        id: pendingId,
        ownerId: "user-1",
        schemaVersion: 1,
        syncStatus: "pending",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-03T00:00:00.000Z",
        data: { source: "local-pending" },
      },
      {
        id: newerLocalId,
        ownerId: "user-1",
        schemaVersion: 1,
        syncStatus: "synced",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-05T00:00:00.000Z",
        data: { source: "newer-local" },
      },
      {
        id: sameTimestampId,
        ownerId: "user-1",
        schemaVersion: 1,
        syncStatus: "synced",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-06T00:00:00.000Z",
        data: { source: "local-same-time" },
      },
    ]);

    const imported = await mergeRemoteRecords(db.anexoA, [
      {
        id: pendingId,
        owner_id: "user-1",
        schema_version: 1,
        data: { source: "remote" },
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-04T00:00:00.000Z",
        deleted_at: null,
      },
      {
        id: newerLocalId,
        owner_id: "user-1",
        schema_version: 1,
        data: { source: "older-remote" },
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-04T00:00:00.000Z",
        deleted_at: null,
      },
      {
        id: sameTimestampId,
        owner_id: "user-1",
        schema_version: 1,
        data: { source: "remote-same-time" },
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-06T00:00:00.000Z",
        deleted_at: null,
      },
      {
        id: crypto.randomUUID(),
        owner_id: "user-1",
        schema_version: 1,
        data: { source: "new-remote" },
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-04T00:00:00.000Z",
        deleted_at: null,
      },
    ]);

    expect(imported).toBe(1);
    expect((await getLocalRecord("anexoA", pendingId))?.data).toEqual({ source: "local-pending" });
    expect((await getLocalRecord("anexoA", newerLocalId))?.data).toEqual({ source: "newer-local" });
    expect((await getLocalRecord("anexoA", sameTimestampId))?.data).toEqual({ source: "local-same-time" });
    expect((await Promise.all(
      (await db.anexoA.toArray()).map((record) => getLocalRecord("anexoA", record.id)),
    )).some((record) => record?.data.source === "new-remote")).toBe(true);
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
    expect(await photographRepository.getByRecordId(photograph.recordId)).toEqual([]);
    const operations = await getLocalSyncOperations();
    expect(operations.some((operation) =>
      operation.recordType === "photograph"
      && operation.operationType === "delete"
      && operation.payload.photographId === photograph.id
    )).toBe(true);
  });

  it("persists a photograph and its actor-scoped upload operation together", async () => {
    const photograph = {
      id: crypto.randomUUID(),
      recordId: crypto.randomUUID(),
      ownerId: "record-owner",
      blob: new Blob(["foto"]),
      mimeType: "image/jpeg",
      capturedAt: new Date().toISOString(),
    };

    await savePhotograph({ ...photograph, actorId: "admin-1" });
    await savePhotograph({ ...photograph, actorId: "admin-1" });

    const saved = await getLocalPhotograph(photograph.id);
    const operations = await db.syncOperations
      .where("recordId")
      .equals(photograph.recordId)
      .toArray();
    expect(saved?.blob.size).toBe(4);
    expect(operations).toHaveLength(1);
    expect(operations[0]).toMatchObject({
      actorId: "admin-1",
      recordType: "photograph",
      status: "pending",
    });
  });

  it("waits for the parent form before uploading its photograph", async () => {
    const recordId = crypto.randomUUID();
    const photograph = {
      id: crypto.randomUUID(),
      recordId,
      ownerId: "user-1",
      blob: new Blob(["photo"]),
      mimeType: "image/jpeg",
      capturedAt: new Date().toISOString(),
    };
    await db.anexoA.put({
      id: recordId,
      ownerId: "user-1",
      schemaVersion: 1,
      syncStatus: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: {},
    });
    await savePhotograph({ ...photograph, actorId: "user-1" });
    let calls = 0;
    const service = new SyncService({
      submit: async () => { calls += 1; },
      pull: async () => 0,
    }, 8, { userId: "user-1", isAdmin: false });

    await service.resume();
    expect(calls).toBe(0);
    expect((await db.syncOperations.toArray()).every((operation) =>
      operation.recordType !== "photograph" || operation.status === "pending"
    )).toBe(true);

    await db.anexoA.update(recordId, { syncStatus: "synced" });
    await service.resume();
    expect(calls).toBe(1);
  });

  it("retains a photo blob and retries after upload metadata fails", async () => {
    const recordId = crypto.randomUUID();
    const photograph = {
      id: crypto.randomUUID(),
      recordId,
      ownerId: "user-1",
      blob: new Blob(["photo"]),
      mimeType: "image/jpeg",
      capturedAt: new Date().toISOString(),
    };
    await db.anexoB.put({
      id: recordId,
      ownerId: "user-1",
      schemaVersion: 1,
      syncStatus: "synced",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: {},
    });
    await savePhotograph({ ...photograph, actorId: "user-1" });
    const operation = (await getLocalSyncOperations())[0];
    let attempts = 0;
    const service = new SyncService({
      submit: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("metadata confirmation failed");
        await updateLocalPhotograph(photograph.id, { uploadStatus: "uploaded" });
      },
      pull: async () => 0,
    }, 8, { userId: "user-1", isAdmin: false });

    await service.resume();
    expect((await getLocalPhotograph(photograph.id))?.blob.size).toBe(5);
    expect((await getLocalPhotograph(photograph.id))?.uploadStatus).toBe("error_upload");
    await db.syncOperations.update(operation.id, { nextAttemptAt: new Date().toISOString() });
    await service.resume();

    expect(attempts).toBe(2);
    expect((await db.syncOperations.get(operation.id))?.status).toBe("completed");
    expect((await getLocalPhotograph(photograph.id))?.blob.size).toBe(5);
  });

  it("preserves a photo blob while a delete is pending or fails", async () => {
    const photograph = {
      id: crypto.randomUUID(),
      recordId: crypto.randomUUID(),
      ownerId: "user-1",
      blob: new Blob(["photo"]),
      mimeType: "image/jpeg",
      size: 5,
      capturedAt: new Date().toISOString(),
      uploadStatus: "uploaded" as const,
    };
    await photographRepository.put(photograph);
    await photographRepository.delete(photograph.id, "user-1");
    let calls = 0;
    const service = new SyncService({
      submit: async () => {
        calls += 1;
        if (calls === 1) throw new Error("metadata delete failed");
        await deleteLocalPhotograph(photograph.id);
      },
      pull: async () => 0,
    }, 1, { userId: "user-1", isAdmin: false });

    await service.resume();
    expect((await getLocalPhotograph(photograph.id))?.blob.size).toBe(5);
    expect((await getLocalPhotograph(photograph.id))?.uploadStatus).toBe("error_delete");

    expect(await service.retryFailed()).toBe(1);
    expect((await getLocalPhotograph(photograph.id))?.uploadStatus).toBe("pending_delete");
    await service.resume();

    expect(calls).toBe(2);
    expect(await getLocalPhotograph(photograph.id)).toBeUndefined();
  });

  it("queues record-associated photo deletions without discarding local blobs", async () => {
    const recordId = crypto.randomUUID();
    const photographs = ["photo-a", "photo-b"].map((id) => ({
      id,
      recordId,
      ownerId: "user-1",
      blob: new Blob([id]),
      mimeType: "image/jpeg",
      size: id.length,
      capturedAt: new Date().toISOString(),
      uploadStatus: "uploaded" as const,
    }));
    await Promise.all(photographs.map((photograph) => photographRepository.put(photograph)));

    await photographRepository.deleteByRecordId(recordId, "user-1");
    await photographRepository.deleteByRecordId(recordId, "user-1");

    expect(await Promise.all(
      photographs.map((photograph) => getLocalPhotograph(photograph.id)),
    )).toHaveLength(2);
    expect(await photographRepository.getByRecordId(recordId)).toEqual([]);
    const operations = await getLocalSyncOperations();
    expect(operations.filter((operation) =>
      operation.recordType === "photograph" && operation.operationType === "delete"
    )).toHaveLength(2);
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
