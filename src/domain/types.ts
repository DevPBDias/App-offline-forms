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
  | "error_upload";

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
}

export type SyncOperationStatus =
  | "pending"
  | "syncing"
  | "completed"
  | "failed";

export interface SyncOperation {
  id: string;
  idempotencyKey: string;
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
