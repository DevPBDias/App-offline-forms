import { beforeEach, describe, expect, it } from "vitest";
import { db, SigaDatabase } from "@/db/schema";
import { anexoARepository, photographRepository, syncQueueRepository } from "@/db/repositories";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("IndexedDB foundation", () => {
  it("persists a record across database reopening", async () => {
    const record = {
      id: crypto.randomUUID(),
      ownerId: crypto.randomUUID(),
      schemaVersion: 1,
      syncStatus: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { test: true },
    };
    await anexoARepository.create(record);
    db.close();

    const reopened = new SigaDatabase();
    await reopened.open();
    expect(await reopened.anexoA.get(record.id)).toMatchObject({
      id: record.id,
      data: { test: true },
    });
    reopened.close();
  });

  it("persists and recovers a photograph Blob", async () => {
    const blob = new Blob(["foto-teste"], { type: "image/jpeg" });
    const photograph = {
      id: crypto.randomUUID(),
      recordId: crypto.randomUUID(),
      blob,
      mimeType: "image/jpeg",
      size: blob.size,
      capturedAt: new Date().toISOString(),
      uploadStatus: "pending_upload" as const,
    };
    await photographRepository.put(photograph);
    const recovered = await photographRepository.getById(photograph.id);
    expect(recovered?.blob).toBeInstanceOf(Blob);
    expect(await recovered?.blob.text()).toBe("foto-teste");
  });

  it("creates an outbox operation and preserves idempotency", async () => {
    const record = {
      id: crypto.randomUUID(),
      ownerId: crypto.randomUUID(),
      schemaVersion: 1,
      syncStatus: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: {},
    };
    await anexoARepository.create(record);
    await anexoARepository.update(record);
    const pending = await syncQueueRepository.getPending();
    expect(pending.length).toBeGreaterThan(0);
    expect(new Set(pending.map((operation) => operation.idempotencyKey)).size).toBe(pending.length);
  });
});
