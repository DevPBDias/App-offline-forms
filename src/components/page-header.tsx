"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  children?: ReactNode;
};

export function PageHeader({ title, children }: PageHeaderProps) {
  const router = useRouter();

  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <header className="sticky top-0 z-10 -mx-4 flex items-center gap-4 border-b-4 border-b-teal-300 bg-teal-800 p-4 text-white shadow-sm backdrop-blur sm:-mx-6">
      <button
        type="button"
        onClick={goBack}
        aria-label="Voltar"
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ArrowLeft size={22} aria-hidden="true" />
      </button>
      <h1 className="min-w-0 flex-1 text-base font-semibold text-white sm:text-lg">
        {title}
      </h1>
      {children}
    </header>
  );
}
