"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/auth-provider";
import { isSigaAdmin } from "@/features/auth/admin";
import { AuthGuard } from "@/features/auth/auth-guard";
import { PageHeader } from "@/components/page-header";
import { anexoARepository, anexoBRepository, anexoCRepository, photographRepository } from "@/db/repositories";
import {
  getLocalRecords,
  putLocalRecord,
  updateLocalRecord,
} from "@/db/local-store";
import { exportPdf, generateRecordPdf, pdfFileName, type RecordPdfKind } from "@/features/pdf/service";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Records, type RecordItem, type RecordStatusFilter } from "@/features/records/components";
import type { Photograph, SyncStatus } from "@/domain/types";
import { SyncService } from "@/sync/sync-service";
import { createSupabaseSyncTransport } from "@/sync/supabase-transport";
import { LoadingIndicator, LoadingSpinner } from "@/components/loading-indicator";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

type AdminRecordRow = {
  record_id: string;
  record_type: "anexo_a" | "anexo_b" | "anexo_c";
  owner_id: string;
  schema_version: number;
  owner_email: string | null;
  data: Record<string, unknown>;
  sync_status: string;
  created_at: string;
  updated_at: string;
};

async function loadAdminPhotographs(recordId: string) {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.from("photographs").select("id,record_id,owner_id,mime_type,size,captured_at,latitude,longitude,original_name,caption,order,storage_path,uploaded_at").eq("record_id", recordId);
  if (error) throw error;
  for (const row of data ?? []) {
    const { data: blob, error: downloadError } = await supabase.storage.from("siga-photographs").download(row.storage_path);
    if (downloadError || !blob) throw downloadError ?? new Error("Foto não encontrada no armazenamento.");
    const photo: Photograph = {
      id: row.id, recordId: row.record_id, originalName: row.original_name ?? undefined,
      caption: row.caption ?? undefined,
      order: row.order, blob, mimeType: row.mime_type, size: row.size,
      capturedAt: row.captured_at, latitude: row.latitude ?? undefined,
      longitude: row.longitude ?? undefined, uploadStatus: "uploaded",
      uploadedAt: row.uploaded_at ?? undefined,
      ownerId: row.owner_id,
      storagePath: row.storage_path,
    };
    await photographRepository.put(photo);
  }
}

function RecordsList() {
  const router = useRouter();
  const auth = useAuth();
  const admin = auth.status === "authenticated" && isSigaAdmin(auth.user);
  const currentUserId = auth.status === "authenticated" ? auth.user.id : null;
  const onlineSession = auth.status === "authenticated" && auth.mode === "online";
  const [items, setItems] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<RecordStatusFilter>("all");
  const [sort, setSort] = useState<"recent" | "oldest">("recent");
  const [generating, setGenerating] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");
  const [adminLoadError, setAdminLoadError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [syncHealth, setSyncHealth] = useState({ failed: 0, conflicts: 0 });
  const [openingRecordId, setOpeningRecordId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [a, b, c] = await Promise.all([
      getLocalRecords<import("@/domain/types").AnexoARecord>("anexoA"),
      getLocalRecords<import("@/domain/types").AnexoBRecord>("anexoB"),
      getLocalRecords<import("@/domain/types").AnexoCRecord>("anexoC"),
    ]);
    const localItems: RecordItem[] = [
      ...a.filter((record) => !record.deletedAt && (admin || record.ownerId === currentUserId)).map((record) => ({ id: record.id, type: "Anexo A" as const, table: "anexoA" as const, record })),
      ...b.filter((record) => !record.deletedAt && (admin || record.ownerId === currentUserId)).map((record) => ({ id: record.id, type: "Anexo B" as const, table: "anexoB" as const, record })),
      ...c.filter((record) => !record.deletedAt && (admin || record.ownerId === currentUserId)).map((record) => ({ id: record.id, type: "Anexo C" as const, table: "anexoC" as const, record })),
    ];
    if (currentUserId) {
      const health = await new SyncService(
        createSupabaseSyncTransport(currentUserId),
        8,
        { userId: currentUserId, isAdmin: admin },
      ).getHealth();
      setSyncHealth(health);
    } else {
      setSyncHealth({ failed: 0, conflicts: 0 });
    }
    if (admin) {
      const { data, error } = await createSupabaseBrowserClient().rpc("admin_list_records");
      if (error) {
        setAdminLoadError("Não foi possível carregar os formulários do Supabase. Tente novamente.");
        setItems(localItems);
        setLoading(false);
        return;
      }
      setAdminLoadError("");
      const cloudItems: RecordItem[] = ((data ?? []) as AdminRecordRow[]).map((row) => {
        const table = row.record_type === "anexo_a" ? "anexoA" : row.record_type === "anexo_b" ? "anexoB" : "anexoC";
        const type = table === "anexoA" ? "Anexo A" as const : table === "anexoB" ? "Anexo B" as const : "Anexo C" as const;
        const record = { id: row.record_id, ownerId: row.owner_id, schemaVersion: row.schema_version, syncStatus: row.sync_status as SyncStatus, createdAt: row.created_at, updatedAt: row.updated_at, data: row.data };
        return { id: row.record_id, type, table, record, authorEmail: row.owner_email, isRemote: true };
      });
      const cloudIds = new Set(cloudItems.map((item) => item.id));
      const localById = new Map(localItems.map((item) => [item.id, item]));
      const mergedCloud = cloudItems.map((cloudItem) => {
        const localItem = localById.get(cloudItem.id);
        if (localItem && localItem.record.syncStatus !== "synced") {
          return {
            ...localItem,
            authorEmail: cloudItem.authorEmail,
            isRemote: true,
          };
        }
        return cloudItem;
      });
      const unsyncedLocal = localItems.filter((item) =>
        !cloudIds.has(item.id) && item.record.syncStatus !== "synced"
      );
      setItems([...unsyncedLocal, ...mergedCloud]);
      setLoading(false);
      return;
    }
    setAdminLoadError("");
    setItems(localItems);
    setLoading(false);
  }, [admin, currentUserId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pt-BR");
    return items.filter((item) => {
      const completed = (item.record.data as Record<string, unknown>).completionStatus === "completed";
      if (status === "draft" && completed) return false;
      if (status === "completed" && !completed) return false;
      return !query || `${item.type} ${item.id} ${JSON.stringify(item.record.data)}`.toLocaleLowerCase("pt-BR").includes(query);
    }).sort((left, right) => {
      const order = left.record.updatedAt.localeCompare(right.record.updatedAt);
      return sort === "recent" ? -order : order;
    });
  }, [items, search, sort, status]);

  function kindFor(item: RecordItem): RecordPdfKind {
    return item.table === "anexoA" ? "anexo_a" : item.table === "anexoB" ? "anexo_b" : "anexo_c";
  }
  function annexFor(item: RecordItem) { return item.table === "anexoA" ? "A" : item.table === "anexoB" ? "B" : "C"; }

  async function remove(item: RecordItem) {
    if (!window.confirm(`Excluir o relatório ${item.type}? Ele será marcado como excluído no Supabase.`)) return;
    if (admin && item.isRemote) {
      const supabase = createSupabaseBrowserClient();
      const { data: photos, error: photoQueryError } = await supabase.from("photographs").select("id,storage_path").eq("record_id", item.id);
      if (photoQueryError) {
        setPdfMessage("Não foi possível localizar os anexos para excluir o relatório.");
        return;
      }
      if (photos?.length) {
        const { error: storageError } = await supabase.storage.from("siga-photographs").remove(photos.map((photo) => photo.storage_path));
        if (storageError) {
          setPdfMessage("Não foi possível excluir as fotografias do relatório.");
          return;
        }
        const { error: photoDeleteError } = await supabase.from("photographs").delete().eq("record_id", item.id);
        if (photoDeleteError) {
          setPdfMessage("As fotografias foram removidas do armazenamento, mas seus metadados não puderam ser excluídos.");
          return;
        }
      }
      const { error } = await supabase.rpc("admin_delete_record", {
        target_record_id: item.id,
        target_record_type: kindFor(item),
      });
      if (error) {
        setPdfMessage("Não foi possível excluir o relatório no Supabase.");
        return;
      }
      if (item.table === "anexoA") await updateLocalRecord("anexoA", item.id, { deletedAt: new Date().toISOString(), syncStatus: "synced" });
      if (item.table === "anexoB") await updateLocalRecord("anexoB", item.id, { deletedAt: new Date().toISOString(), syncStatus: "synced" });
      if (item.table === "anexoC") await updateLocalRecord("anexoC", item.id, { deletedAt: new Date().toISOString(), syncStatus: "synced" });
      await load();
      return;
    }
    if (item.table === "anexoA") await anexoARepository.delete(item.id, currentUserId ?? undefined);
    if (item.table === "anexoB") await anexoBRepository.delete(item.id, currentUserId ?? undefined);
    if (item.table === "anexoC") await anexoCRepository.delete(item.id, currentUserId ?? undefined);
    await photographRepository.deleteByRecordId(item.id, currentUserId ?? undefined);
    await load();
  }

  async function retryFailedOperations() {
    if (!currentUserId || !onlineSession) return;
    setRetrying(true);
    setSyncMessage("");
    try {
      const service = new SyncService(
        createSupabaseSyncTransport(currentUserId),
        8,
        { userId: currentUserId, isAdmin: admin },
      );
      const retried = await service.retryFailed();
      await service.resume();
      setSyncMessage(
        retried > 0
          ? `${retried} operação(ões) retornaram à fila.`
          : "Não há operações com falha que possam ser retomadas por esta conta.",
      );
      await load();
    } catch (error) {
      console.error("Falha ao retomar a sincronização.", error);
      setSyncMessage("Não foi possível retomar a sincronização. Tente novamente.");
    } finally {
      setRetrying(false);
    }
  }

  async function openItem(item: RecordItem) {
    setOpeningRecordId(item.id);
    try {
      if (item.isRemote && admin) {
        if (item.table === "anexoB") await loadAdminPhotographs(item.id);
        if (item.record.syncStatus === "synced") {
          if (item.table === "anexoA") await putLocalRecord("anexoA", item.record as import("@/domain/types").AnexoARecord);
          if (item.table === "anexoB") await putLocalRecord("anexoB", item.record as import("@/domain/types").AnexoBRecord);
          if (item.table === "anexoC") await putLocalRecord("anexoC", item.record as import("@/domain/types").AnexoCRecord);
        }
      }
      const path = item.table === "anexoA" ? "anexo-a" : item.table === "anexoB" ? "anexo-b" : "anexo-c";
      router.push(`/forms/${path}?id=${item.id}`);
    } catch {
      setPdfMessage("Não foi possível carregar as fotografias deste relatório.");
    } finally {
      setOpeningRecordId(null);
    }
  }

  async function generateOne(item: RecordItem) {
    setGenerating(true);
    setPdfMessage("Gerando PDF...");
    try {
      if (item.isRemote && admin && item.table === "anexoB") await loadAdminPhotographs(item.id);
      const document = await generateRecordPdf(kindFor(item), item.record);
      await exportPdf(document, pdfFileName(annexFor(item), item.record));
      setPdfMessage("PDF gerado com sucesso.");
    } catch (error) {
      setPdfMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível gerar o PDF. Verifique os dados e tente novamente.",
      );
    } finally { setGenerating(false); }
  }

  function getStatusLabel(item: RecordItem) {
    switch (item.record.syncStatus) {
      case "synced": return "Sincronizado";
      case "syncing": return "Sincronizando";
      case "error": return "Falha na sincronização";
      case "pending": return "Aguardando sincronização";
      default: return "Salvo neste aparelho";
    }
  }

  const compoundValue = {
    items: filteredItems, search, status, sort, generating, isAdmin: admin, openingRecordId,
    onSearchChange: setSearch, onStatusChange: setStatus, onSortChange: setSort,
    formatDate, getStatusLabel,
    onOpen: (item: RecordItem) => void openItem(item),
    onGenerateOne: (item: RecordItem) => void generateOne(item),
    onRemove: (item: RecordItem) => void remove(item),
  };

  return <Records value={compoundValue}>
    <main className="mx-auto w-full max-w-5xl px-4 pb-36 sm:px-6">
      <PageHeader title="Registros" />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">{admin ? "Todos os formulários" : "Seus formulários"}</h2><p className="mt-1 text-sm text-slate-600">{admin ? "Formulários sincronizados, com autor e data de criação." : "Acompanhe e continue seus registros ambientais."}</p></div></div>
      <Records.Search /><Records.Filters />
      {syncHealth.failed > 0 ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950" role="alert"><span>{syncHealth.failed} operação(ões) não foram sincronizadas.</span>{onlineSession ? <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white disabled:opacity-60" onClick={() => void retryFailedOperations()} disabled={retrying}>{retrying ? <><LoadingSpinner size="small" tone="inverse" />Retomando...</> : "Tentar novamente"}</button> : <span>Entre online para tentar novamente.</span>}</div> : null}
      {syncHealth.conflicts > 0 ? <p className="mt-3 rounded-xl bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-950" role="alert">{syncHealth.conflicts} conflito(s) precisam ser revisados. Abra o relatório e salve as alterações após conferir os dados.</p> : null}
      {syncMessage ? <p className="mt-3 rounded-xl bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900" role="status">{syncMessage}</p> : null}
      {adminLoadError ? <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900" role="alert">{adminLoadError}</p> : null}
      {pdfMessage ? <p className="mt-3 flex items-center gap-2 rounded-xl bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900" role="status">{generating ? <LoadingSpinner size="small" /> : null}{pdfMessage}</p> : null}
      {loading ? <LoadingIndicator label="Carregando registros salvos neste aparelho..." className="mt-5" /> : filteredItems.length === 0 ? <Records.Empty searching={items.length > 0} /> : <Records.List>{(item) => <Records.Card item={item} />}</Records.List>}
    </main>
  </Records>;
}

export default function RecordsPage() {
  return <AuthGuard><RecordsList /></AuthGuard>;
}
