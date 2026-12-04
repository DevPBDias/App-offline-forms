import type { AnexoARecord, AnexoBRecord, AnexoCRecord, SyncStatus } from "@/domain/types";
import { getLocalRecord, putLocalRecord } from "@/db/local-store";
import { isSigaAdmin } from "@/features/auth/admin";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type FormRecordTable = "anexoA" | "anexoB" | "anexoC";
type FormRecord = AnexoARecord | AnexoBRecord | AnexoCRecord;
type RemoteFormRecord = {
  id: string;
  owner_id: string;
  schema_version: number;
  data: Record<string, unknown>;
  sync_status: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export async function loadRecordWithRemoteFallback(table: FormRecordTable, id: string): Promise<FormRecord | undefined> {
  const local = await getLocalRecord<FormRecord>(table, id);
  const supabase = createSupabaseBrowserClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    if (local) return local;
    throw sessionError;
  }
  if (!session) return local;

  const admin = isSigaAdmin(session.user);
  if (!admin) {
    if (local?.ownerId === session.user.id) return local;
    if (local) return undefined;
  } else if (local && local.syncStatus !== "synced") {
    return local;
  }

  const remoteTable = table === "anexoA" ? "anexo_a" : table === "anexoB" ? "anexo_b" : "anexo_c";
  let query = supabase.from(remoteTable)
    .select("id,owner_id,schema_version,data,sync_status,created_at,updated_at,deleted_at")
    .eq("id", id);
  if (!admin) query = query.eq("owner_id", session.user.id);
  const { data, error } = await query.maybeSingle();
  if (error) {
    if (local) return local;
    throw error;
  }
  if (!data) return local;

  const row = data as unknown as RemoteFormRecord;
  const record = {
    id: row.id,
    ownerId: row.owner_id,
    schemaVersion: row.schema_version,
    data: row.data,
    syncStatus: row.sync_status as SyncStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  } as FormRecord;
  await putLocalRecord(table, record);
  return record;
}
