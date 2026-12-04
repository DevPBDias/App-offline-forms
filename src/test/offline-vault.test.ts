// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import {
  getLocalRecords,
  getLocalPhotograph,
  getLocalRecord,
  getLocalSyncOperation,
  putLocalRecord,
} from "@/db/local-store";
import {
  activatePersistedVaultSession,
  clearPersistedVaultSession,
  getPersistedVaultSession,
  lockOfflineVault,
  provisionOfflineVault,
  resetOfflineVault,
  unlockOfflineVaultByEmail,
  validateOfflinePin,
} from "@/features/auth/offline-vault";
import {
  isEncryptedBlob,
  isEncryptedJson,
} from "@/db/vault-crypto";

beforeEach(async () => {
  lockOfflineVault();
  await db.delete();
  await db.open();
});

afterEach(() => {
  lockOfflineVault();
});

describe("offline PIN vault", () => {
  it("accepts only six numeric digits", () => {
    expect(validateOfflinePin("000123")).toBe(true);
    expect(validateOfflinePin("12345")).toBe(false);
    expect(validateOfflinePin("12a456")).toBe(false);
  });

  it("encrypts existing form data, photographs and outbox payloads and unlocks by email and PIN", async () => {
    const now = new Date().toISOString();
    const record = {
      id: "record-1",
      ownerId: "member-1",
      schemaVersion: 1,
      syncStatus: "pending" as const,
      createdAt: now,
      updatedAt: now,
      data: { cpf: "123.456.789-09", detail: "informação de campo" },
    };
    const photograph = {
      id: "photo-1",
      recordId: record.id,
      ownerId: record.ownerId,
      originalName: "coordenadas-nascente.jpg",
      blob: new Blob(["conteúdo da foto"], { type: "image/jpeg" }),
      mimeType: "image/jpeg",
      size: 17,
      capturedAt: now,
      latitude: -15.793889,
      longitude: -47.882778,
      uploadStatus: "pending_upload" as const,
    };
    const operation = {
      id: "operation-1",
      idempotencyKey: "create:record-1",
      actorId: record.ownerId,
      recordId: record.id,
      recordType: "anexo_a" as const,
      operationType: "create" as const,
      payload: { id: record.id, cpf: "123.456.789-09" },
      attempts: 0,
      status: "pending" as const,
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
    };
    await db.anexoA.put(record);
    await db.photographs.put(photograph);
    await db.syncOperations.put(operation);

    await provisionOfflineVault(
      { id: record.ownerId, email: "campo@example.com" },
      "004281",
    );

    const storedRecord = await db.anexoA.get(record.id);
    const storedPhotograph = await db.photographs.get(photograph.id);
    const storedOperation = await db.syncOperations.get(operation.id);
    expect(isEncryptedJson(storedRecord?.data)).toBe(true);
    expect(JSON.stringify(storedRecord?.data)).not.toContain("123.456.789-09");
    expect(isEncryptedBlob(storedPhotograph?.blob)).toBe(true);
    expect(storedPhotograph?.originalName).toBeUndefined();
    expect(storedPhotograph?.latitude).toBeUndefined();
    expect(JSON.stringify(storedPhotograph?.encryptedMetadata)).not.toContain(
      "coordenadas-nascente.jpg",
    );
    expect(isEncryptedJson(storedOperation?.payload)).toBe(true);
    expect(JSON.stringify(storedOperation?.payload)).not.toContain("123.456.789-09");

    expect((await getLocalRecord("anexoA", record.id))?.data).toEqual(record.data);
    expect(await (await getLocalPhotograph(photograph.id))?.blob.text()).toBe(
      "conteúdo da foto",
    );
    expect((await getLocalPhotograph(photograph.id))?.latitude).toBe(-15.793889);
    expect((await getLocalSyncOperation(operation.id))?.payload).toEqual(
      operation.payload,
    );

    lockOfflineVault();
    expect(await getLocalRecord("anexoA", record.id)).toBeUndefined();
    await expect(
      unlockOfflineVaultByEmail("campo@example.com", "999999"),
    ).rejects.toThrow("PIN incorreto");
    await unlockOfflineVaultByEmail("CAMPO@example.com", "004281");
    expect((await getLocalRecord("anexoA", record.id))?.data).toEqual(record.data);
  });

  it("keeps local records isolated between user vaults on the same device", async () => {
    await provisionOfflineVault(
      { id: "member-1", email: "one@example.com" },
      "111111",
    );
    lockOfflineVault();
    await db.anexoB.put({
      id: "record-2",
      ownerId: "member-2",
      schemaVersion: 1,
      syncStatus: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { secret: "member two" },
    });

    await provisionOfflineVault(
      { id: "member-2", email: "two@example.com" },
      "222222",
    );

    lockOfflineVault();
    await unlockOfflineVaultByEmail("one@example.com", "111111");
    expect(await getLocalRecord("anexoB", "record-2")).toBeUndefined();
  });

  it("restores the unlocked key after reopening IndexedDB and removes it on logout", async () => {
    const record = {
      id: "remembered-record",
      ownerId: "member-1",
      schemaVersion: 1,
      syncStatus: "pending" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { detail: "saved offline" },
    };
    await db.anexoA.put(record);
    await provisionOfflineVault(
      { id: record.ownerId, email: "one@example.com" },
      "111111",
    );

    lockOfflineVault();
    await db.close();
    await db.open();

    const persisted = await getPersistedVaultSession(record.ownerId);
    expect(persisted).not.toBeNull();
    if (!persisted) throw new Error("A sessão local deveria ter sido persistida.");
    activatePersistedVaultSession(persisted);
    expect((await getLocalRecord("anexoA", record.id))?.data).toEqual(record.data);

    await clearPersistedVaultSession();
    lockOfflineVault();
    expect(await getPersistedVaultSession()).toBeNull();
    expect(await getLocalRecord("anexoA", record.id)).toBeUndefined();
  });

  it("rejects malformed encrypted record envelopes", async () => {
    await provisionOfflineVault(
      { id: "member-1", email: "one@example.com" },
      "111111",
    );
    await db.anexoA.put({
      id: "corrupted-record",
      ownerId: "member-1",
      vaultUserId: "member-1",
      schemaVersion: 1,
      syncStatus: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { __sigaEncrypted: "aes-gcm-v1" },
    });

    await expect(getLocalRecord("anexoA", "corrupted-record")).rejects.toThrow(
      "formato criptografado inválido",
    );
  });

  it("limits an administrative vault to its owner's records in PIN-only offline mode", async () => {
    await provisionOfflineVault(
      { id: "admin-1", email: "admin@example.com" },
      "333333",
      true,
    );
    await putLocalRecord("anexoA", {
      id: "admin-record",
      ownerId: "admin-1",
      schemaVersion: 1,
      syncStatus: "synced",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { visible: true },
    });
    await putLocalRecord("anexoA", {
      id: "member-record",
      ownerId: "member-2",
      schemaVersion: 1,
      syncStatus: "synced",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { visible: false },
    });

    lockOfflineVault();
    await unlockOfflineVaultByEmail("admin@example.com", "333333");

    expect(await getLocalRecord("anexoA", "admin-record")).toBeDefined();
    expect(await getLocalRecord("anexoA", "member-record")).toBeUndefined();
    expect(
      (await getLocalRecords("anexoA")).map((record) => record.ownerId),
    ).toEqual(["admin-1"]);
  });

  it("deletes only the selected account's encrypted local cache during PIN recovery", async () => {
    await db.anexoA.put({
      id: "local-record",
      ownerId: "member-1",
      schemaVersion: 1,
      syncStatus: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: { private: "not yet synced" },
    });
    await provisionOfflineVault(
      { id: "member-1", email: "one@example.com" },
      "111111",
    );
    lockOfflineVault();

    const impact = await resetOfflineVault("member-1");

    expect(impact.unsyncedRecords).toBe(1);
    expect(await db.anexoA.get("local-record")).toBeUndefined();
    expect(await db.offlineVaults.get("member-1")).toBeUndefined();
    expect(await getPersistedVaultSession()).toBeNull();
  });
});
