import type {
  AnexoARecord,
  AnexoBRecord,
  AnexoCRecord,
  OfflineVault,
  PersistedVaultSession,
  StoredAnexoARecord,
  StoredAnexoBRecord,
  StoredAnexoCRecord,
} from "@/domain/types";
import { db } from "@/db/schema";
import {
  activateVault,
  createVaultSalt,
  deriveVaultKey,
  decryptJson,
  decryptJsonWithKey,
  hashVaultEmail,
  lockVault,
  encryptJson,
} from "@/db/vault-crypto";
import {
  decodeLocalRecord,
  decodeStoredPhotograph,
  decodeStoredSyncOperation,
  putLocalPhotograph,
  putLocalRecord,
  putLocalSyncOperation,
} from "@/db/local-store";

const PIN_PATTERN = /^\d{6}$/;

type VaultUser = { id: string; email: string };
type RecordTable = "anexoA" | "anexoB" | "anexoC";
type AnyStoredRecord =
  | StoredAnexoARecord
  | StoredAnexoBRecord
  | StoredAnexoCRecord;

export interface VaultResetImpact {
  records: number;
  unsyncedRecords: number;
  photographs: number;
  pendingPhotographs: number;
  pendingOperations: number;
}

function proofFor(userId: string) {
  return `siga-local-vault-v1:${userId}`;
}

export function validateOfflinePin(pin: string) {
  return PIN_PATTERN.test(pin);
}

export async function getOfflineVault(userId: string) {
  return db.offlineVaults.get(userId);
}

export async function getPersistedVaultSession(userId?: string) {
  const persisted = await db.persistedVaultSessions.get("active");
  if (!persisted || (userId && persisted.userId !== userId)) return null;

  const vault = await getOfflineVault(persisted.userId);
  if (!vault?.ready) return null;

  try {
    const proof = await decryptJsonWithKey<{ proof: string }>(
      persisted.key,
      {
        __sigaEncrypted: "aes-gcm-v1",
        iv: vault.checkIv,
        ciphertext: vault.checkCiphertext,
      },
      `vault-check:${vault.userId}`,
    );
    return proof.proof === proofFor(vault.userId) ? persisted : null;
  } catch {
    return null;
  }
}

export function activatePersistedVaultSession(
  persisted: PersistedVaultSession,
  allowForeignRecords = persisted.allowForeignRecords,
) {
  activateVault(persisted.userId, persisted.key, allowForeignRecords);
}

export async function clearPersistedVaultSession(userId?: string) {
  await db.transaction("rw", db.persistedVaultSessions, async () => {
    const active = await db.persistedVaultSessions.get("active");
    if (!userId || active?.userId === userId) {
      await db.persistedVaultSessions.delete("active");
    }
  });
}

async function persistUnlockedVault(
  user: VaultUser,
  key: CryptoKey,
  allowForeignRecords: boolean,
) {
  await db.persistedVaultSessions.put({
    id: "active",
    userId: user.id,
    email: user.email.trim(),
    key,
    allowForeignRecords,
    updatedAt: new Date().toISOString(),
  });
}

async function migrateExistingLocalData(userId: string) {
  const recordTables: RecordTable[] = ["anexoA", "anexoB", "anexoC"];
  for (const table of recordTables) {
    const records = await db[table].toArray();
    for (const stored of records) {
      if (stored.vaultUserId && stored.vaultUserId !== userId) continue;
      const record = await decodeLocalRecord(
        table,
        stored as AnyStoredRecord,
      ) as AnexoARecord | AnexoBRecord | AnexoCRecord;
      await putLocalRecord(table, record);
    }
  }

  const photographs = await db.photographs.toArray();
  for (const stored of photographs) {
    if (stored.vaultUserId && stored.vaultUserId !== userId) continue;
    const photograph = await decodeStoredPhotograph(stored);
    if (!photograph.ownerId) {
      for (const table of recordTables) {
        const record = await db[table].get(photograph.recordId);
        if (record?.ownerId) {
          photograph.ownerId = record.ownerId;
          break;
        }
      }
    }
    await putLocalPhotograph(photograph);
  }

  const operations = await db.syncOperations.toArray();
  for (const stored of operations) {
    if (stored.vaultUserId && stored.vaultUserId !== userId) continue;
    await putLocalSyncOperation(await decodeStoredSyncOperation(stored));
  }
}

async function finalizeVault(vault: OfflineVault) {
  await migrateExistingLocalData(vault.userId);
  await db.offlineVaults.update(vault.userId, {
    ready: true,
    updatedAt: new Date().toISOString(),
  });
}

export async function provisionOfflineVault(
  user: VaultUser,
  pin: string,
  allowForeignRecords = false,
) {
  if (!validateOfflinePin(pin)) {
    throw new Error("O PIN deve conter exatamente seis números.");
  }
  const existing = await getOfflineVault(user.id);
  if (existing) {
    if (existing.ready) {
      throw new Error("Este usuário já possui um PIN local configurado.");
    }
    const key = await unlockVault(existing, pin, user.email, allowForeignRecords);
    await persistUnlockedVault(user, key, allowForeignRecords);
    return;
  }

  try {
    const salt = createVaultSalt();
    const key = await deriveVaultKey(pin, salt);
    activateVault(user.id, key, allowForeignRecords);
    const check = await encryptJson(
      user.id,
      { proof: proofFor(user.id) },
      `vault-check:${user.id}`,
    );
    const now = new Date().toISOString();
    const vault: OfflineVault = {
      userId: user.id,
      emailHash: await hashVaultEmail(user.email),
      salt,
      checkIv: check.iv,
      checkCiphertext: check.ciphertext,
      ready: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.offlineVaults.add(vault);
    await persistUnlockedVault(user, key, allowForeignRecords);
    await finalizeVault(vault);
  } catch (error) {
    lockVault();
    throw error;
  }
}

async function unlockVault(
  vault: OfflineVault,
  pin: string,
  email?: string,
  allowForeignRecords = false,
): Promise<CryptoKey> {
  if (!validateOfflinePin(pin)) {
    throw new Error("Informe um PIN numérico de seis dígitos.");
  }

  lockVault();
  const key = await deriveVaultKey(pin, vault.salt);
  activateVault(vault.userId, key, allowForeignRecords);
  try {
    const proof = await decryptJson<{ proof: string }>(
      vault.userId,
      {
        __sigaEncrypted: "aes-gcm-v1",
        iv: vault.checkIv,
        ciphertext: vault.checkCiphertext,
      },
      `vault-check:${vault.userId}`,
    );
    if (proof.proof !== proofFor(vault.userId)) {
      throw new Error("PIN inválido.");
    }

    if (email) {
      const emailHash = await hashVaultEmail(email);
      if (emailHash !== vault.emailHash) {
        await db.offlineVaults.update(vault.userId, {
          emailHash,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    if (!vault.ready) await finalizeVault(vault);
    return key;
  } catch {
    lockVault();
    throw new Error("PIN incorreto ou cofre local indisponível.");
  }
}

export async function unlockOfflineVaultForUser(
  user: VaultUser,
  pin: string,
  allowForeignRecords = false,
) {
  const vault = await getOfflineVault(user.id);
  if (!vault) throw new Error("Configure um PIN local antes de usar o acesso offline.");
  const key = await unlockVault(vault, pin, user.email, allowForeignRecords);
  try {
    await persistUnlockedVault(user, key, allowForeignRecords);
  } catch (error) {
    lockVault();
    throw error;
  }
}

export async function unlockOfflineVaultByEmail(email: string, pin: string) {
  const emailHash = await hashVaultEmail(email);
  const vault = await db.offlineVaults
    .where("emailHash")
    .equals(emailHash)
    .first();
  if (!vault) {
    throw new Error("Não há um cofre offline configurado para este e-mail.");
  }
  const user = { id: vault.userId, email: email.trim() };
  const key = await unlockVault(vault, pin, email);
  try {
    await persistUnlockedVault(user, key, false);
  } catch (error) {
    lockVault();
    throw error;
  }
  return user;
}

export async function resetOfflineVault(userId: string): Promise<VaultResetImpact> {
  const impact = await db.transaction(
    "rw",
    db.anexoA,
    db.anexoB,
    db.anexoC,
    db.photographs,
    db.syncOperations,
    async () => {
      const [a, b, c, photographs, operations] = await Promise.all([
        db.anexoA.toArray(),
        db.anexoB.toArray(),
        db.anexoC.toArray(),
        db.photographs.toArray(),
        db.syncOperations.toArray(),
      ]);
      const belongsToVault = (record: AnyStoredRecord) =>
        record.vaultUserId === userId ||
        (!record.vaultUserId && record.ownerId === userId);
      const recordsA = a.filter(belongsToVault);
      const recordsB = b.filter(belongsToVault);
      const recordsC = c.filter(belongsToVault);
      const records = [...recordsA, ...recordsB, ...recordsC];
      const localPhotographs = photographs.filter(
        (photograph) =>
          photograph.vaultUserId === userId ||
          (!photograph.vaultUserId && photograph.ownerId === userId),
      );
      const localOperations = operations.filter(
        (operation) =>
          operation.vaultUserId === userId ||
          (!operation.vaultUserId && operation.actorId === userId),
      );
      const impact: VaultResetImpact = {
        records: records.length,
        unsyncedRecords: records.filter((record) => record.syncStatus !== "synced").length,
        photographs: localPhotographs.length,
        pendingPhotographs: localPhotographs.filter(
          (photograph) => photograph.uploadStatus !== "uploaded",
        ).length,
        pendingOperations: localOperations.filter(
          (operation) => operation.status !== "completed",
        ).length,
      };

      await Promise.all([
        db.anexoA.bulkDelete(recordsA.map((record) => record.id)),
        db.anexoB.bulkDelete(recordsB.map((record) => record.id)),
        db.anexoC.bulkDelete(recordsC.map((record) => record.id)),
        db.photographs.bulkDelete(localPhotographs.map((photograph) => photograph.id)),
        db.syncOperations.bulkDelete(localOperations.map((operation) => operation.id)),
      ]);
      return impact;
    },
  );
  await clearPersistedVaultSession(userId);
  await db.offlineVaults.delete(userId);
  return impact;
}

export function lockOfflineVault() {
  lockVault();
}
