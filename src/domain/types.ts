export type SyncStatus =
  | "local_only"
  | "pending"
  | "syncing"
  | "synced"
  | "error";

export type UploadStatus =
  | "pending_upload"
  | "uploading"
  | "uploaded"
  | "error_upload"
  | "pending_delete"
  | "error_delete";

interface BaseRecord {
  id: string;
  ownerId: string;
  schemaVersion: number;
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface AnexoARecord extends BaseRecord {
  data: Record<string, unknown>;
}

export interface AnexoBRecord extends BaseRecord {
  data: Record<string, unknown>;
}

export interface AnexoCRecord extends BaseRecord {
  data: Record<string, unknown>;
}

export interface Photograph {
  id: string;
  recordId: string;
  originalName?: string;
  caption?: string;
  order?: number;
  blob: Blob;
  mimeType: string;
  size: number;
  capturedAt: string;
  latitude?: number;
  longitude?: number;
  uploadStatus: UploadStatus;
  uploadedAt?: string;
  error?: string;
  ownerId?: string;
  storagePath?: string;
}

export type SyncOperationStatus =
  | "pending"
  | "syncing"
  | "completed"
  | "failed"
  | "conflict";

export interface SyncOperation {
  id: string;
  idempotencyKey: string;
  actorId?: string;
  vaultUserId?: string;
  recordId: string;
  recordType: "anexo_a" | "anexo_b" | "anexo_c" | "photograph";
  operationType: "create" | "update" | "delete";
  payload: Record<string, unknown>;
  attempts: number;
  status: SyncOperationStatus;
  createdAt: string;
  updatedAt: string;
  nextAttemptAt: string;
  lastError?: string;
}

export interface EncryptedJson {
  __sigaEncrypted: "aes-gcm-v1";
  iv: string;
  ciphertext: string;
}

export interface EncryptedBlob {
  __sigaEncrypted: "aes-gcm-v1";
  iv: string;
  ciphertext: Blob;
}

export type StoredAnexoARecord = Omit<AnexoARecord, "data"> & {
  data: AnexoARecord["data"] | EncryptedJson;
  vaultUserId?: string;
};

export type StoredAnexoBRecord = Omit<AnexoBRecord, "data"> & {
  data: AnexoBRecord["data"] | EncryptedJson;
  vaultUserId?: string;
};

export type StoredAnexoCRecord = Omit<AnexoCRecord, "data"> & {
  data: AnexoCRecord["data"] | EncryptedJson;
  vaultUserId?: string;
};

export type StoredPhotograph = Omit<Photograph, "blob"> & {
  blob: Photograph["blob"] | EncryptedBlob;
  vaultUserId?: string;
  encryptedMetadata?: EncryptedJson;
};

export type StoredSyncOperation = Omit<SyncOperation, "payload"> & {
  payload: SyncOperation["payload"] | EncryptedJson;
};

export interface OfflineVault {
  userId: string;
  emailHash: string;
  salt: string;
  checkIv: string;
  checkCiphertext: string;
  ready: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedVaultSession {
  id: "active";
  userId: string;
  email: string;
  key: CryptoKey;
  allowForeignRecords: boolean;
  updatedAt: string;
}
