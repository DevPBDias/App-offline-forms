"use client";

import Link from "next/link";
import { AuthGuard } from "@/features/auth/auth-guard";
import { PageHeader } from "@/components/page-header";
import { useAuth } from "@/features/auth/auth-provider";
import { isSigaAdmin } from "@/features/auth/admin";
import { Profile } from "@/features/profile/components";

function ProfileContent() {
  const auth = useAuth();
  if (auth.status !== "authenticated") return null;

  return (
    <Profile user={auth.user} mode={auth.mode}>
      <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-28 sm:px-6">
        <PageHeader title="Perfil" />
        <div className="mt-5">
          <h2 className="text-lg font-bold text-slate-900">Sua conta</h2>
          <p className="mt-1 text-sm text-slate-600">Informações da sua conta e deste aplicativo.</p>
        </div>
        <div className="mt-5 grid gap-3">
          <Profile.Identity />
          <Profile.Connection />
          <Profile.About />
          <Profile.Actions />
          <section
            className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6"
            aria-labelledby="profile-account-actions"
          >
            <h2
              id="profile-account-actions"
              className="text-lg font-bold text-slate-900"
            >
              Ações da conta
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Link
                href="/perfil/redefinicao"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-teal-200 px-4 py-3 text-center text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                Redefinir senha
              </Link>
              {auth.mode === "online" && isSigaAdmin(auth.user) ? (
                <Link
                  href="/perfil/cadastro"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-teal-700 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  Cadastrar novo usuário
                </Link>
              ) : null}
            </div>
            {auth.mode === "offline" ? (
              <p className="mt-3 text-sm text-slate-600">
                A redefinição de senha e o cadastro de membros exigem conexão
                e uma sessão online.
              </p>
            ) : null}
          </section>
        </div>
      </main>
    </Profile>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  );
}
