"use client";

import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { AuthGuard } from "@/features/auth/auth-guard";
import { useAuth } from "@/features/auth/auth-provider";
import { isSigaAdmin } from "@/features/auth/admin";
import { AdminUsersPanel } from "@/features/admin/admin-users-panel";

function CadastroContent() {
  const auth = useAuth();
  if (auth.status !== "authenticated") return null;

  const admin = isSigaAdmin(auth.user);
  const online = auth.mode === "online";

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-28 sm:px-6">
      <PageHeader title="Cadastro de usuário" />
      <div className="mt-5">
        <h2 className="text-lg font-bold text-slate-900">
          Convidar um novo membro
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          O membro receberá um convite por e-mail e poderá acessar o SIGFA após
          confirmar o endereço.
        </p>
      </div>
      <div className="mt-5">
        {!admin ? (
          <section
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-900"
          >
            Somente administradores podem cadastrar membros.
          </section>
        ) : !online ? (
          <section
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950"
          >
            O cadastro de membros exige uma sessão online. Conecte-se e entre
            novamente para continuar.
          </section>
        ) : (
          <AdminUsersPanel />
        )}
      </div>
      <Link
        href="/profile"
        className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold text-teal-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        Voltar ao perfil
      </Link>
    </main>
  );
}

export default function CadastroPage() {
  return (
    <AuthGuard>
      <CadastroContent />
    </AuthGuard>
  );
}
