"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardList,
  Droplets,
  Leaf,
  Sprout,
} from "lucide-react";
import { ConnectionIndicator } from "@/components/connection-indicator";
import { LoadingIndicator } from "@/components/loading-indicator";

export type RecentDraft = {
  id: string;
  type: "Anexo A" | "Anexo B" | "Anexo C";
  title: string;
  href: string;
  updatedAt: string;
};

type FormShortcut = {
  type: RecentDraft["type"];
  title: string;
  description: string;
  href: string;
  icon: typeof Droplets;
};

const formShortcuts: FormShortcut[] = [
  {
    type: "Anexo A",
    title: "Diagnóstico de nascente",
    description: "Avalie as condições e características da nascente.",
    href: "/forms/anexo-a",
    icon: Droplets,
  },
  {
    type: "Anexo B",
    title: "Perfil ambiental",
    description: "Registre aspectos ambientais da propriedade.",
    href: "/forms/anexo-b",
    icon: Leaf,
  },
  {
    type: "Anexo C",
    title: "Propriedade rural",
    description: "Cadastre atividades e informações rurais.",
    href: "/forms/anexo-c",
    icon: Sprout,
  },
];

type HomeContextValue = {
  firstName: string;
  drafts: RecentDraft[];
  loadingDrafts: boolean;
  formatDate: (value: string) => string;
};

const HomeContext = createContext<HomeContextValue | null>(null);

function useHome() {
  const value = useContext(HomeContext);
  if (!value)
    throw new Error("Os componentes da página inicial precisam de Home.Root.");
  return value;
}

function Root({
  value,
  children,
}: {
  value: HomeContextValue;
  children: ReactNode;
}) {
  return <HomeContext.Provider value={value}>{children}</HomeContext.Provider>;
}

function Header() {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          SIGFA
        </h1>
        <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600">
          O que você precisa registrar hoje?
        </p>
      </div>
      <ConnectionIndicator />
    </header>
  );
}

function SectionHeading({
  id,
  title,
  description,
  action,
}: {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={id} className="text-lg font-bold text-slate-900">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

function FormCard({ form }: { form: FormShortcut }) {
  const Icon = form.icon;
  return (
    <Link
      href={form.href}
      className="group flex min-h-36 items-start gap-4 rounded-2xl border border-teal-100 bg-white p-4 shadow-sm transition hover:border-teal-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:p-5"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 transition-colors group-hover:bg-teal-100">
        <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-slate-900">{form.title}</span>
        <span className="mt-1 block text-sm leading-5 text-slate-600">
          {form.description}
        </span>
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-teal-800">
          Começar <ArrowRight size={16} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}

function FormGrid() {
  return (
    <section
      id="tipos-de-formulario"
      className="mt-8"
      aria-labelledby="forms-heading"
    >
      <SectionHeading id="forms-heading" title="Escolha um formulário" />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {formShortcuts.map((form) => (
          <FormCard key={form.type} form={form} />
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">
        Desenvolvido por Dev Paulo Bruno Dias
      </p>
    </section>
  );
}

function RecentDrafts() {
  const { drafts, loadingDrafts, formatDate } = useHome();
  if (!loadingDrafts && drafts.length === 0) return null;

  return (
    <section className="mt-8" aria-labelledby="recent-drafts-heading">
      <SectionHeading
        id="recent-drafts-heading"
        title="Continuar preenchendo"
        description="Retome um rascunho atualizado recentemente."
        action={
          <Link
            href="/records"
            className="text-sm font-bold text-teal-800 underline decoration-teal-300 underline-offset-4 hover:text-teal-950"
          >
            Ver todos
          </Link>
        }
      />
      {loadingDrafts ? (
        <LoadingIndicator
          label="Buscando rascunhos salvos neste aparelho..."
          className="mt-3"
        />
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {drafts.map((draft) => (
            <Link
              key={draft.id}
              href={draft.href}
              className="flex min-h-16 items-center gap-3 rounded-xl border border-teal-100 bg-white px-4 py-3 transition hover:border-teal-400 hover:bg-teal-50/40 focus-visible:outline-2 focus-visible:outline-teal-700"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800">
                <ClipboardList size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-900">
                  {draft.title}
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  {draft.type} · atualizado em {formatDate(draft.updatedAt)}
                </span>
              </span>
              <ArrowRight
                size={18}
                className="shrink-0 text-teal-700"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export const Home = Object.assign(Root, {
  Header,
  SectionHeading,
  FormCard,
  FormGrid,
  RecentDrafts,
});
