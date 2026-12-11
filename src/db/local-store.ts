import {
  type AnexoARecord,
  type AnexoBRecord,
  type AnexoCRecord,
  type Photograph,
  type StoredAnexoARecord,
  type StoredAnexoBRecord,
  type StoredAnexoCRecord,
  type StoredPhotograph,
  type StoredSyncOperation,
  type SyncOperation,
  type SyncOperationStatus,
} from "@/domain/types";
import { db } from "@/db/schema";
import {
  activeVaultUserId,
  activeVaultAllowsForeignRecords,
  decryptBlob,
  decryptJson,
  encryptBlob,
  encryptJson,
  isEncryptedBlob,
  isEncryptedJson,
} from "@/db/vault-crypto";

export type RecordTable = "anexoA" | "anexoB" | "anexoC";
type PlainRecord = AnexoARecord | AnexoBRecord | AnexoCRecord;
type StoredRecord =
  | StoredAnexoARecord
  | StoredAnexoBRecord
  | StoredAnexoCRecord;

function recordContext(table: RecordTable, id: string) {
  return `record:${table}:${id}:data`;
}

function operationContext(id: string) {
  return `operation:${id}:payload`;
}

function photographContext(id: string) {
  return `photograph:${id}:blob`;
}

function photographMetadataContext(id: string) {
  return `photograph:${id}:metadata`;
}

function isOwnedByActiveVault(vaultUserId?: string) {
  const activeUserId = activeVaultUserId();
  return vaultUserId ? vaultUserId === activeUserId : !activeUserId;
}

function recordVisibleToActiveUser(ownerId: string) {
  const activeUserId = activeVaultUserId();
  return !activeUserId ||
    activeVaultAllowsForeignRecords() ||
    ownerId === activeUserId;
}

async function vaultIsLocked() {
  return !activeVaultUserId() && (await db.offlineVaults.count()) > 0;
}

async function encodeRecord<T extends PlainRecord>(
  table: RecordTable,
  record: T,
): Promise<StoredRecord> {
  const userId = activeVaultUserId();
  if (!userId) {
    if (await vaultIsLocked()) {
      throw new Error("Desbloqueie o cofre local antes de salvar dados.");
    }
    return record as StoredRecord;
  }
  return {
    ...record,
    vaultUserId: userId,
    data: await encryptJson(userId, record.data, recordContext(table, record.id)),
  } as StoredRecord;
}

async function decodeRecord<T extends PlainRecord>(
  table: RecordTable,
  record: StoredRecord,
): Promise<T> {
  if (record.vaultUserId && !isOwnedByActiveVault(record.vaultUserId)) {
    throw new Error("O registro pertence a outro cofre local.");
  }
  if (!isEncryptedJson(record.data)) {
    if (
      record.data &&
      typeof record.data === "object" &&
      "__sigaEncrypted" in record.data
    ) {
      throw new Error("O registro local possui um formato criptografado inválido.");
    }
    return record as T;
  }
  if (!record.vaultUserId) {
    throw new Error("O registro criptografado não possui proprietário local.");
  }
  return {
    ...record,
    data: await decryptJson<Record<string, unknown>>(
      record.vaultUserId,
      record.data,
      recordContext(table, record.id),
    ),
  } as T;
}

export async function getLocalRecord<T extends PlainRecord>(
  table: RecordTable,
  id: string,
): Promise<T | undefined> {
  if (await vaultIsLocked()) return undefined;
  const record = await db[table].get(id);
  if (!record || !isOwnedByActiveVault(record.vaultUserId)) return undefined;
  const decoded = await decodeRecord<T>(table, record);
  return recordVisibleToActiveUser(decoded.ownerId) ? decoded : undefined;
}

export async function getLocalRecords<T extends PlainRecord>(
  table: RecordTable,
): Promise<T[]> {
  if (await vaultIsLocked()) return [];
  const records = await db[table].toArray();
  const decoded = await Promise.all(
    records
      .filter((record) => isOwnedByActiveVault(record.vaultUserId))
      .map((record) => decodeRecord<T>(table, record)),
  );
  return decoded.filter((record) => recordVisibleToActiveUser(record.ownerId));
}

export async function putLocalRecord<T extends PlainRecord>(
  table: RecordTable,
  record: T,
) {
  return db[table].put(await encodeRecord(table, record));
}

export async function encodeLocalRecord<T extends PlainRecord>(
  table: RecordTable,
  record: T,
) {
  return encodeRecord(table, record);
}

export async function decodeLocalRecord<T extends PlainRecord>(
  table: RecordTable,
  record: StoredRecord,
) {
  return decodeRecord<T>(table, record);
}

export async function updateLocalRecord(
  table: RecordTable,
  id: string,
  changes: Partial<StoredRecord>,
) {
  if (await vaultIsLocked()) return 0;
  const current = await db[table].get(id);
  if (!current || !isOwnedByActiveVault(current.vaultUserId)) return 0;
  return db[table].update(id, changes);
}

async function encodePhotograph(photograph: Photograph): Promise<StoredPhotograph> {
  const userId = activeVaultUserId();
  if (!userId) {
    if (await vaultIsLocked()) {
      throw new Error("Desbloqueie o cofre local antes de salvar fotografias.");
    }
    return photograph;
  }
  const {
    originalName,
    caption,
    mimeType,
    size,
    capturedAt,
    latitude,
    longitude,
    uploadedAt,
    ownerId,
    storagePath,
    error,
  } = photograph;
  return {
    ...photograph,
    vaultUserId: userId,
    originalName: undefined,
    caption: undefined,
    mimeType: "application/octet-stream",
    size: 0,
    capturedAt: "",
    latitude: undefined,
    longitude: undefined,
    uploadedAt: undefined,
    ownerId: undefined,
    storagePath: undefined,
    error: undefined,
    encryptedMetadata: await encryptJson(
      userId,
      {
        originalName,
        caption,
        mimeType,
        size,
        capturedAt,
        latitude,
        longitude,
        uploadedAt,
        ownerId,
        storagePath,
        error,
      },
      photographMetadataContext(photograph.id),
    ),
    blob: await encryptBlob(
      userId,
      photograph.blob,
      photographContext(photograph.id),
    ),
  };
}

export function encodeLocalPhotograph(photograph: Photograph) {
  return encodePhotograph(photograph);
}

async function decodePhotograph(photograph: StoredPhotograph): Promise<Photograph> {
  if (photograph.vaultUserId && !isOwnedByActiveVault(photograph.vaultUserId)) {
    throw new Error("A fotografia pertence a outro cofre local.");
  }
  if (photograph.blob instanceof Blob) return photograph as Photograph;
  if (!isEncryptedBlob(photograph.blob)) {
    throw new Error("A fotografia local possui um formato criptografado inválido.");
  }
  if (!photograph.vaultUserId) {
    throw new Error("A fotografia criptografada não possui proprietário local.");
  }
  if (!photograph.encryptedMetadata) {
    throw new Error("Os metadados criptografados da fotografia não foram encontrados.");
  }
  const metadata = await decryptJson<
    Pick<
      Photograph,
      | "originalName"
      | "caption"
      | "mimeType"
      | "size"
      | "capturedAt"
      | "latitude"
      | "longitude"
      | "uploadedAt"
      | "ownerId"
      | "storagePath"
      | "error"
    >
  >(
    photograph.vaultUserId,
    photograph.encryptedMetadata,
    photographMetadataContext(photograph.id),
  );
  return {
    id: photograph.id,
    recordId: photograph.recordId,
    originalName: metadata.originalName,
    caption: metadata.caption,
    order: photograph.order,
    blob: await decryptBlob(
      photograph.vaultUserId,
      photograph.blob,
      photographContext(photograph.id),
      metadata.mimeType ?? photograph.mimeType,
    ),
    mimeType: metadata.mimeType ?? photograph.mimeType,
    size: metadata.size ?? photograph.size,
    capturedAt: metadata.capturedAt ?? photograph.capturedAt,
    latitude: metadata.latitude,
    longitude: metadata.longitude,
    uploadStatus: photograph.uploadStatus,
    uploadedAt: metadata.uploadedAt,
    error: metadata.error,
    ownerId: metadata.ownerId,
    storagePath: metadata.storagePath,
  };
}

export function decodeStoredPhotograph(photograph: StoredPhotograph) {
  return decodePhotograph(photograph);
}

export async function getLocalPhotograph(id: string) {
  if (await vaultIsLocked()) return undefined;
  const photograph = await db.photographs.get(id);
  if (!photograph || !isOwnedByActiveVault(photograph.vaultUserId)) return undefined;
  const decoded = await decodePhotograph(photograph);
  if (
    activeVaultUserId() &&
    (!decoded.ownerId || !recordVisibleToActiveUser(decoded.ownerId))
  ) return undefined;
  return decoded;
}

export async function getLocalPhotographsByRecordId(recordId: string) {
  if (await vaultIsLocked()) return [];
  const photographs = await db.photographs
    .where("recordId")
    .equals(recordId)
    .toArray();
  const decoded = await Promise.all(
    photographs
      .filter((photograph) => isOwnedByActiveVault(photograph.vaultUserId))
      .map(decodePhotograph),
  );
  return decoded
    .filter((photograph) =>
      !activeVaultUserId() ||
      Boolean(photograph.ownerId && recordVisibleToActiveUser(photograph.ownerId)),
    )
    .sort((left, right) => left.capturedAt.localeCompare(right.capturedAt));
}

export async function putLocalPhotograph(photograph: Photograph) {
  return db.photographs.put(await encodePhotograph(photograph));
}

export async function updateLocalPhotograph(
  id: string,
  changes: Partial<StoredPhotograph>,
) {
  if (await vaultIsLocked()) return 0;
  const current = await db.photographs.get(id);
  if (!current || !isOwnedByActiveVault(current.vaultUserId)) return 0;
  return db.photographs.update(id, changes);
}

export async function deleteLocalPhotograph(id: string) {
  if (await vaultIsLocked()) return 0;
  const current = await db.photographs.get(id);
  if (!current || !isOwnedByActiveVault(current.vaultUserId)) return 0;
  return db.photographs.delete(id);
}

async function encodeOperation(
  operation: SyncOperation,
): Promise<StoredSyncOperation> {
  const userId = activeVaultUserId();
  if (!userId) {
    if (await vaultIsLocked()) {
      throw new Error("Desbloqueie o cofre local antes de salvar operações.");
    }
    return operation;
  }
  return {
    ...operation,
    vaultUserId: userId,
    payload: await encryptJson(
      userId,
      operation.payload,
      operationContext(operation.id),
    ),
  };
}

async function decodeOperation(
  operation: StoredSyncOperation,
): Promise<SyncOperation> {
  if (operation.vaultUserId && !isOwnedByActiveVault(operation.vaultUserId)) {
    throw new Error("A operação pertence a outro cofre local.");
  }
  if (!isEncryptedJson(operation.payload)) {
    if (
      operation.payload &&
      typeof operation.payload === "object" &&
      !("__sigaEncrypted" in operation.payload)
    ) {
      return {
        ...operation,
        payload: operation.payload as Record<string, unknown>,
      };
    }
    throw new Error("A operação local possui um formato criptografado inválido.");
  }
  if (!operation.vaultUserId) {
    throw new Error("A operação criptografada não possui proprietário local.");
  }
  return {
    ...operation,
    payload: await decryptJson<Record<string, unknown>>(
      operation.vaultUserId,
      operation.payload,
      operationContext(operation.id),
    ),
  };
}

export function decodeStoredSyncOperation(operation: StoredSyncOperation) {
  return decodeOperation(operation);
}

export async function getLocalSyncOperation(id: string) {
  if (await vaultIsLocked()) return undefined;
  const operation = await db.syncOperations.get(id);
  if (!operation || !isOwnedByActiveVault(operation.vaultUserId)) return undefined;
  return decodeOperation(operation);
}

export async function getLocalSyncOperations(
  statuses?: SyncOperationStatus[],
) {
  if (await vaultIsLocked()) return [];
  const operations = statuses
    ? await db.syncOperations.where("status").anyOf(statuses).toArray()
    : await db.syncOperations.toArray();
  return Promise.all(
    operations
      .filter((operation) => isOwnedByActiveVault(operation.vaultUserId))
      .map(decodeOperation),
  );
}

export async function getLocalSyncOperationsByRecordId(recordId: string) {
  if (await vaultIsLocked()) return [];
  const operations = await db.syncOperations
    .where("recordId")
    .equals(recordId)
    .toArray();
  return Promise.all(
    operations
      .filter((operation) => isOwnedByActiveVault(operation.vaultUserId))
      .map(decodeOperation),
  );
}

export async function putLocalSyncOperation(operation: SyncOperation) {
  return db.syncOperations.put(await encodeOperation(operation));
}

export function encodeLocalOperation(operation: SyncOperation) {
  return encodeOperation(operation);
}

export async function encodeLocalSyncOperation(operation: SyncOperation) {
  return encodeOperation(operation);
}

export async function updateLocalSyncOperation(
  id: string,
  changes: Partial<StoredSyncOperation>,
) {
  if (await vaultIsLocked()) return 0;
  const current = await db.syncOperations.get(id);
  if (!current || !isOwnedByActiveVault(current.vaultUserId)) return 0;
  return db.syncOperations.update(id, changes);
}

export async function getLocalSyncOperationByIdempotencyKey(key: string) {
  if (await vaultIsLocked()) return undefined;
  const operation = await db.syncOperations
    .where("idempotencyKey")
    .equals(key)
    .first();
  if (!operation || !isOwnedByActiveVault(operation.vaultUserId)) return undefined;
  return decodeOperation(operation);
}

export async function findLocalSyncOperation(
  recordId: string,
  predicate: (operation: SyncOperation) => boolean,
) {
  if (await vaultIsLocked()) return undefined;
  const operations = await db.syncOperations
    .where("recordId")
    .equals(recordId)
    .toArray();
  const visible = operations.filter((operation) =>
    isOwnedByActiveVault(operation.vaultUserId),
  );
  for (const operation of visible) {
    const decoded = await decodeOperation(operation);
    if (predicate(decoded)) return decoded;
  }
  return undefined;
}
