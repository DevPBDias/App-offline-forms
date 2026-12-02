"use client";

import { useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/features/auth/auth-guard";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db/schema";
import {
  anexoARepository,
  anexoBRepository,
  anexoCRepository,
} from "@/db/repositories";
import {
  exportPdf,
  generateCombinedPdf,
  generateRecordPdf,
  pdfFileName,
  type RecordPdfKind,
} from "@/features/pdf/service";
import type { PdfAnnex } from "@/features/pdf/types";
import {
  Records,
  type RecordItem,
  type RecordStatusFilter,
} from "@/features/records/components";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function RecordsList() {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<RecordStatusFilter>("all");
  const [sort, setSort] = useState<"recent" | "oldest">("recent");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectedAnnexes, setSelectedAnnexes] = useState<Set<PdfAnnex>>(
    new Set(["A", "B", "C"]),
  );
  const [generating, setGenerating] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");

  async function load() {
    setLoading(true);
    const [a, b, c] = await Promise.all([
      db.anexoA.filter((record) => !record.deletedAt).toArray(),
      db.anexoB.filter((record) => !record.deletedAt).toArray(),
      db.anexoC.filter((record) => !record.deletedAt).toArray(),
    ]);
    const result: RecordItem[] = [
      ...a.map((record) => ({
        id: record.id,
        type: "Anexo A" as const,
        table: "anexoA" as const,
        record,
      })),
      ...b.map((record) => ({
        id: record.id,
        type: "Anexo B" as const,
        table: "anexoB" as const,
        record,
      })),
      ...c.map((record) => ({
        id: record.id,
        type: "Anexo C" as const,
        table: "anexoC" as const,
        record,
      })),
    ];
    setItems(result);
    setLoading(false);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pt-BR");
    return items
      .filter((item) => {
        const completed =
          (item.record.data as Record<string, unknown>).completionStatus ===
          "completed";
        if (status === "draft" && completed) return false;
        if (status === "completed" && !completed) return false;
        if (!query) return true;
        const searchable = `${item.type} ${item.id} ${JSON.stringify(item.record.data)}`;
        return searchable.toLocaleLowerCase("pt-BR").includes(query);
      })
      .sort((left, right) => {
        const order = left.record.updatedAt.localeCompare(
          right.record.updatedAt,
        );
        return sort === "recent" ? -order : order;
      });
  }, [items, search, sort, status]);

  function clearSelection() {
    setSelected(new Set());
  }

  function updateSearch(value: string) {
    setSearch(value);
    clearSelection();
  }

  function updateStatus(value: RecordStatusFilter) {
    setStatus(value);
    clearSelection();
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAnnex(annex: PdfAnnex) {
    setSelectedAnnexes((current) => {
      const next = new Set(current);
      if (next.has(annex)) next.delete(annex);
      else next.add(annex);
      return next;
    });
  }

  function kindFor(item: RecordItem): RecordPdfKind {
    return item.table === "anexoA"
      ? "anexo_a"
      : item.table === "anexoB"
        ? "anexo_b"
        : "anexo_c";
  }

  function annexFor(item: RecordItem): PdfAnnex {
    return item.table === "anexoA" ? "A" : item.table === "anexoB" ? "B" : "C";
  }

  async function remove(item: RecordItem) {
    if (
      !window.confirm(
        `Excluir o registro ${item.type}? Esta ação não pode ser desfeita neste aparelho.`,
      )
    ) {
      return;
    }
    if (item.table === "anexoA") await anexoARepository.delete(item.id);
    if (item.table === "anexoB") await anexoBRepository.delete(item.id);
    if (item.table === "anexoC") await anexoCRepository.delete(item.id);
    await db.photographs.where("recordId").equals(item.id).delete();
    clearSelection();
    await load();
  }

  async function generateOne(item: RecordItem) {
    setGenerating(true);
    setPdfMessage("Gerando PDF...");
    try {
      const document = await generateRecordPdf(kindFor(item), item.record);
      await exportPdf(document, pdfFileName(annexFor(item), item.record));
      setPdfMessage("PDF gerado com sucesso.");
    } catch {
      setPdfMessage(
        "Não foi possível gerar o PDF. Verifique os dados e tente novamente.",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function generateCombined() {
    const chosen = filteredItems.filter(
      (item) => selected.has(item.id) && selectedAnnexes.has(annexFor(item)),
    );
    if (!chosen.length) {
      setPdfMessage(
        "Selecione ao menos um anexo correspondente aos registros.",
      );
      return;
    }
    setGenerating(true);
    setPdfMessage("Gerando documento completo...");
    try {
      const document = await generateCombinedPdf(
        chosen.map((item) => ({ kind: kindFor(item), record: item.record })),
      );
      await exportPdf(document, "SIGA-Anexos-selecionados.pdf");
      setPdfMessage("PDF gerado com sucesso.");
    } catch {
      setPdfMessage("Não foi possível gerar o documento completo.");
    } finally {
      setGenerating(false);
    }
  }

  function getStatusLabel(item: RecordItem) {
    switch (item.record.syncStatus) {
      case "synced":
        return "Sincronizado";
      case "syncing":
        return "Sincronizando";
      case "error":
        return "Falha na sincronização";
      case "pending":
        return "Aguardando sincronização";
      default:
        return "Salvo neste aparelho";
    }
  }

  const compoundValue = {
    items: filteredItems,
    selected,
    selectedAnnexes,
    search,
    status,
    sort,
    generating,
    onSearchChange: updateSearch,
    onStatusChange: updateStatus,
    onSortChange: setSort,
    onToggleSelected: toggleSelected,
    onToggleAnnex: toggleAnnex,
    onClearSelection: clearSelection,
    onSelectAll: () =>
      setSelected(new Set(filteredItems.map((item) => item.id))),
    onGenerateCombined: () => void generateCombined(),
    formatDate,
    getStatusLabel,
    onGenerateOne: (item: RecordItem) => void generateOne(item),
    onRemove: (item: RecordItem) => void remove(item),
  };

  return (
    <Records value={compoundValue}>
      <main className="mx-auto w-full max-w-5xl px-4 pb-36 sm:px-6">
        <PageHeader title="Registros" />
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Seus formulários
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Acompanhe e continue seus registros ambientais.
            </p>
          </div>
        </div>

        <Records.Search />

        <Records.Filters />

        {pdfMessage ? (
          <p
            className="mt-3 rounded-xl bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900"
            role="status"
          >
            {pdfMessage}
          </p>
        ) : null}

        {loading ? (
          <p className="mt-5 text-sm text-slate-600" role="status">
            Carregando registros salvos neste aparelho...
          </p>
        ) : filteredItems.length === 0 ? (
          <Records.Empty searching={items.length > 0} />
        ) : (
          <Records.List>{(item) => <Records.Card item={item} />}</Records.List>
        )}

        <Records.SelectionBar />
      </main>
    </Records>
  );
}

export default function RecordsPage() {
  return (
    <AuthGuard>
      <RecordsList />
    </AuthGuard>
  );
}
