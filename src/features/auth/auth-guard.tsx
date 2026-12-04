"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/auth-provider";
import { LoadingIndicator } from "@/components/loading-indicator";
import { LocalVaultGate } from "@/features/auth/local-vault-gate";
import { OfflineLoginForm } from "@/features/auth/offline-login-form";

export function AuthGuard({ children }: { children: ReactNode }) {
  const auth = useAuth();

  if (auth.status === "loading") {
    return <LoadingIndicator label="Recuperando sessão..." className="p-6" />;
  }
  if (auth.status === "vault-locked" || auth.status === "vault-setup") {
    return <LocalVaultGate />;
  }
  if (auth.status === "error") {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
          {auth.message}
        </p>
      </main>
    );
  }
  if (auth.status === "unauthenticated") {
    return (
      <main className="mx-auto grid min-h-screen w-full max-w-md content-center gap-4 px-4 py-8">
        <OfflineLoginForm />
        <Link
          href="/login"
          className="min-h-11 rounded-xl px-4 py-3 text-center text-sm font-semibold text-teal-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Entrar online com senha
        </Link>
      </main>
    );
  }
  if (auth.status !== "authenticated") return null;
  return <>{children}</>;
}
