"use client";

import { createContext, useContext, type ReactNode } from "react";
import { PageHeader } from "@/components/page-header";

type SaveState = "idle" | "saving" | "saved" | "error";

type FormContextValue = {
  section: number;
  sections: string[];
  setSection: (section: number) => void;
  onComplete: () => void;
};

const FormContext = createContext<FormContextValue | null>(null);

function useFormLayout() {
  const context = useContext(FormContext);
  if (!context)
    throw new Error("Os componentes Form precisam estar dentro de Form.Root.");
  return context;
}

function Root({
  title,
  section,
  sections,
  setSection,
  saveStatus,
  onComplete,
  children,
}: {
  title: string;
  section: number;
  sections: string[];
  setSection: (section: number) => void;
  saveStatus: SaveState;
  onComplete: () => void;
  children: ReactNode;
}) {
  return (
    <FormContext.Provider value={{ section, sections, setSection, onComplete }}>
      <main className="mx-auto min-w-0 w-full max-w-5xl overflow-x-clip px-4 pb-32 sm:px-6">
        <PageHeader title={title} />
        <form
          className="mt-5 grid min-w-0 w-full gap-4"
          onSubmit={(event) => event.preventDefault()}
        >
          {children}
        </form>
      </main>
    </FormContext.Provider>
  );
}

function Progress() {
  const { section, sections, setSection } = useFormLayout();
  return (
    <nav
      className="form-steps-scroll -mx-1 flex max-w-full gap-2 px-1 pb-2"
      aria-label="Etapas do formulário"
    >
      {sections.map((name, index) => (
        <button
          type="button"
          key={name}
          aria-current={section === index ? "step" : undefined}
          aria-label={`Etapa ${index + 1} de ${sections.length}: ${name}`}
          onClick={() => setSection(index)}
          className={`min-h-11 shrink-0 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${section === index ? "bg-teal-700 text-white" : "bg-teal-50 text-slate-800 hover:bg-teal-100"}`}
        >
          {index + 1}. {name}
        </button>
      ))}
    </nav>
  );
}

function Step({ index, children }: { index: number; children: ReactNode }) {
  const { section } = useFormLayout();
  return section === index ? <>{children}</> : null;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 w-full max-w-full rounded-2xl border border-teal-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="border-b border-teal-50 pb-4">
        <h2 className="text-lg font-bold text-slate-950">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm leading-5 text-slate-600">{description}</p>
        ) : null}
      </div>
      <div className="mt-5 grid min-w-0 gap-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid min-w-0 content-start gap-1.5 text-sm font-semibold text-slate-800">
      <span>
        {label}{" "}
        {required ? (
          <span className="text-teal-800" aria-label="obrigatório">
            *
          </span>
        ) : null}
      </span>
      {children}
      {hint ? (
        <span className="text-xs font-normal leading-5 text-slate-500">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="text-xs font-normal text-teal-800">{error}</span>
      ) : null}
    </label>
  );
}

function Repeater({
  title,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  addLabel: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 w-full max-w-full rounded-2xl border border-teal-100 bg-white p-4 shadow-sm sm:p-6">
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      <div className="mt-4 grid gap-3">{children}</div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 min-h-11 rounded-xl border border-teal-200 px-4 text-sm font-bold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {addLabel}
      </button>
    </section>
  );
}

function RepeaterItem({
  title,
  index,
  canRemove,
  onRemove,
  columns = 2,
  children,
}: {
  title: string;
  index: number;
  canRemove: boolean;
  onRemove: () => void;
  columns?: 1 | 2 | 3;
  children: ReactNode;
}) {
  const columnClass =
    columns === 3 ? "sm:grid-cols-3" : columns === 1 ? "" : "sm:grid-cols-2";
  return (
    <fieldset
      className={`grid min-w-0 gap-3 rounded-xl border border-teal-100 p-3 ${columnClass}`}
    >
      <legend className="px-1 text-sm font-bold text-slate-800">
        {title} {index + 1}
      </legend>
      {children}
      {canRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="min-h-11 justify-self-start rounded-lg border border-teal-200 px-3 text-sm font-bold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Remover {title.toLocaleLowerCase("pt-BR")}
        </button>
      ) : null}
    </fieldset>
  );
}

function Choice({ children }: { children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-teal-100 px-3 text-sm text-slate-700 transition-colors hover:bg-teal-50">
      {children}
    </label>
  );
}

function Feedback({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p
      className="rounded-xl border border-teal-100 bg-teal-50 p-3 text-sm font-semibold text-teal-900"
      role="status"
      aria-live="polite"
    >
      {message}
    </p>
  );
}

function Actions() {
  const { section, sections, setSection, onComplete } = useFormLayout();
  const isLastSection = section === sections.length - 1;
  return (
    <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 grid grid-cols-2 gap-3 rounded-2xl border border-teal-100 bg-white/95 p-3 shadow-lg backdrop-blur sm:p-4">
      <button
        type="button"
        disabled={section === 0}
        onClick={() => setSection(Math.max(0, section - 1))}
        className="min-h-12 rounded-xl border border-teal-200 bg-white px-4 font-bold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-40"
      >
        Anterior
      </button>
      <button
        type="button"
        onClick={() =>
          isLastSection
            ? onComplete()
            : setSection(Math.min(sections.length - 1, section + 1))
        }
        className="min-h-12 rounded-xl bg-teal-700 px-4 font-bold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {isLastSection ? "Concluir" : "Próxima etapa"}
      </button>
    </div>
  );
}

function SaveStatus({ status }: { status: SaveState }) {
  const text =
    status === "saving"
      ? "Salvando..."
      : status === "saved"
        ? "Salvo neste aparelho"
        : status === "error"
          ? "Falha ao salvar"
          : "Alterações locais";
  return (
    <output
      className="max-w-36 rounded-full bg-white/15 px-3 py-1 text-center text-xs font-semibold text-white sm:max-w-none"
      aria-live="polite"
    >
      {text}
    </output>
  );
}

export const inputClass =
  "min-h-10 w-full min-w-0 max-w-full rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-sm text-slate-950 placeholder:text-sm outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-100";

export const Form = Object.assign(Root, {
  Progress,
  Step,
  Section,
  Field,
  Repeater,
  RepeaterItem,
  Choice,
  Feedback,
  Actions,
  SaveStatus,
});
