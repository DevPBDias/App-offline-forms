"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDownToLine, FileText, Search, X } from "lucide-react";
import type { AnexoARecord, AnexoBRecord, AnexoCRecord } from "@/domain/types";
import { LoadingSpinner } from "@/components/loading-indicator";

export type RecordItem = {
  id: string;
  type: "Anexo A" | "Anexo B" | "Anexo C";
  table: "anexoA" | "anexoB" | "anexoC";
  record: AnexoARecord | AnexoBRecord | AnexoCRecord;
  authorEmail?: string | null;
  isRemote?: boolean;
};

export type RecordStatusFilter = "all" | "draft" | "completed";

type RecordsContextValue = {
  items: RecordItem[];
  search: string;
  status: RecordStatusFilter;
  sort: "recent" | "oldest";
  generating: boolean;
  isAdmin: boolean;
  openingRecordId: string | null;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: RecordStatusFilter) => void;
  onSortChange: (value: "recent" | "oldest") => void;
  formatDate: (value: string) => string;
  onGenerateOne: (item: RecordItem) => void;
  onOpen: (item: RecordItem) => void;
  onRemove: (item: RecordItem) => void;
};

const RecordsContext = createContext<RecordsContextValue | null>(null);

function useRecords() {
  const value = useContext(RecordsContext);
  if (!value)
    throw new Error("Os componentes de registros precisam de Records.Root.");
  return value;
}

function Root({
  value,
  children,
}: {
  value: RecordsContextValue;
  children: ReactNode;
}) {
  return (
    <RecordsContext.Provider value={value}>{children}</RecordsContext.Provider>
  );
}

function SearchField() {
  const { search, onSearchChange } = useRecords();
  return (
    <label className="relative block mt-4">
      <span className="sr-only">Buscar registros</span>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-700"
        size={19}
        aria-hidden="true"
      />
      <input
        type="search"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder="Buscar por formulário"
        className="min-h-10 w-full rounded-xl border border-teal-200 bg-white pl-10 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-500 focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
      />
    </label>
  );
}

function Filters() {
  const { status, onStatusChange, sort, onSortChange, items } = useRecords();
  const filters: { value: RecordStatusFilter; label: string }[] = [
    { value: "all", label: "Todos" },
    { value: "draft", label: "Rascunhos" },
    { value: "completed", label: "Concluídos" },
  ];
  return (
    <div className="mt-3 flex flex-col flex-wrap items-start justify-center gap-3">
      <div
        className="w-full grid grid-cols-3 gap-2 rounded-xl bg-teal-50 p-1"
        role="group"
        aria-label="Filtrar registros"
      >
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={status === filter.value}
            onClick={() => onStatusChange(filter.value)}
            className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition-colors ${status === filter.value ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-teal-800"}`}
          >
            {filter.label}
          </button>
        ))}
      </div>
      <div className="flex w-full items-center justify-between">
        <label className="flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600">
          <span className="sr-only">Ordenar registros</span>
          <select
            aria-label="Ordenar registros"
            value={sort}
            onChange={(event) =>
              onSortChange(event.target.value as "recent" | "oldest")
            }
            disabled={items.length < 2}
            className="rounded-lg border border-teal-100 bg-white px-3 py-2 text-slate-700 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100 disabled:opacity-60"
          >
            <option value="recent">Mais recentes</option>
            <option value="oldest">Mais antigos</option>
          </select>
        </label>
        <Count />
      </div>
    </div>
  );
}

function Count() {
  const { items } = useRecords();
  return (
    <p className="text-sm font-medium text-slate-700" aria-live="polite">
      {items.length} {items.length === 1 ? "registro" : "registros"}
    </p>
  );
}

function List({ children }: { children: (item: RecordItem) => ReactNode }) {
  const { items } = useRecords();
  return (
    <div className="mt-3 grid gap-3">
      {items.map((item) => (
        <div key={item.id}>{children(item)}</div>
      ))}
    </div>
  );
}

function Card({ item }: { item: RecordItem }) {
  const {
    generating,
    isAdmin,
    openingRecordId,
    formatDate,
    onGenerateOne,
    onOpen,
    onRemove,
  } = useRecords();
  const completed =
    (item.record.data as Record<string, unknown>).completionStatus ===
    "completed";
  const href = `/forms/${item.table === "anexoA" ? "anexo-a" : item.table === "anexoB" ? "anexo-b" : "anexo-c"}?id=${item.id}`;
  const opening = openingRecordId === item.id;

  return (
    <article className="grid gap-3 rounded-2xl border border-teal-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
          {item.type}
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${completed ? "bg-teal-100 text-teal-900" : "bg-teal-50 text-teal-800"}`}
        >
          {completed ? "Concluído" : "Rascunho"}
        </span>
      </div>

      <div className="min-w-0">
        <div className="flex flex-col items-start">
          {item.isRemote ? (
            <button
              type="button"
              disabled={opening}
              onClick={() => onOpen(item)}
              className="inline-flex items-center gap-2 text-left text-base font-bold text-slate-900 underline-offset-4 hover:text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-60"
            >
              {opening ? <LoadingSpinner size="small" /> : null}
              {item.type === "Anexo A"
                ? "Diagnóstico de nascente"
                : item.type === "Anexo B"
                  ? "Perfil ambiental"
                  : "Propriedade rural"}
            </button>
          ) : (
            <Link
              href={href}
              className="text-base font-bold text-slate-900 decoration-teal-600 underline-offset-4 hover:text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-teal-700"
            >
              {item.type === "Anexo A"
                ? "Diagnóstico de nascente"
                : item.type === "Anexo B"
                  ? "Perfil ambiental"
                  : "Propriedade rural"}
            </Link>
          )}
        </div>
        <div className="mt-1 flex flex-col items-start gap-0.5 text-sm text-slate-600">
          <p>Atualizado em {formatDate(item.record.updatedAt)}</p>
          {item.authorEmail ? <p>Criado por {item.authorEmail}</p> : null}
        </div>
      </div>

      <div className="grid w-full grid-cols-3 items-center gap-2 border-t border-teal-50 pt-3 sm:col-span-3">
        {item.isRemote ? (
          <button
            type="button"
            disabled={opening}
            onClick={() => onOpen(item)}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-teal-700 bg-teal-700 px-1.5 text-center text-xs font-bold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60"
          >
            {opening ? (
              <>
                <LoadingSpinner size="small" tone="inverse" />
                Abrindo
              </>
            ) : (
              <>
                <FileText size={15} aria-hidden="true" />
                <span>Ver</span>
              </>
            )}
          </button>
        ) : (
          <Link
            href={href}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-teal-700 bg-teal-700 px-1.5 text-center text-xs font-bold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <FileText size={15} aria-hidden="true" />
            <span>Editar</span>
          </Link>
        )}
        <button
          type="button"
          disabled={generating || !completed}
          title={
            completed ? undefined : "Conclua o formulário para baixar o PDF."
          }
          onClick={() => onGenerateOne(item)}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-teal-200 px-1.5 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-teal-500 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-50"
        >
          <ArrowDownToLine size={15} aria-hidden="true" />
          <span>{completed ? "Baixar" : "Concluir"}</span>
        </button>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => onRemove(item)}
            className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-teal-200 px-1.5 text-center text-xs font-semibold text-teal-800 transition-colors hover:border-teal-500 hover:bg-teal-50"
          >
            <X size={15} aria-hidden="true" />
            <span>Excluir</span>
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
    </article>
  );
}

function Empty({ searching = false }: { searching?: boolean }) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-teal-200 bg-white px-5 py-10 text-center">
      <p className="font-semibold text-slate-800">
        {searching
          ? "Nenhum registro encontrado"
          : "Você ainda não tem registros"}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {searching
          ? "Tente outro termo ou altere o filtro."
          : "Comece preenchendo um formulário ambiental."}
      </p>
      {!searching ? (
        <Link
          href="/"
          className="mt-4 inline-flex min-h-10 items-center justify-center rounded-xl bg-teal-700 px-4 font-bold text-white hover:bg-teal-800"
        >
          Novo formulário
        </Link>
      ) : null}
    </div>
  );
}

export const Records = Object.assign(Root, {
  Search: SearchField,
  Filters,
  Count,
  List,
  Card,
  Empty,
});
