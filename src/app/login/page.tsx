"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  createSupabaseBrowserClient,
  createSupabaseRecoveryClient,
} from "@/lib/supabase/client";
import { LoadingSpinner } from "@/components/loading-indicator";
import { useAuth } from "@/features/auth/auth-provider";
import { OfflineLoginForm } from "@/features/auth/offline-login-form";
import { z } from "zod";

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryNotice, setRecoveryNotice] = useState("");
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (
      auth.status === "authenticated" ||
      auth.status === "vault-locked" ||
      auth.status === "vault-setup"
    ) {
      router.replace("/");
    }
  }, [auth.status, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createSupabaseBrowserClient();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (authError) {
      setError("Nao foi possivel entrar. Confira os dados e tente novamente.");
      return;
    }
    router.replace("/");
  }

  async function sendPasswordRecovery() {
    setRecoveryError("");
    setRecoveryNotice("");
    const parsedEmail = z.string().trim().email().safeParse(email);
    if (!parsedEmail.success) {
      setRecoveryError("Informe um e-mail válido para receber o link de recuperação.");
      return;
    }

    setRecoveryLoading(true);
    try {
      const { error: recoveryRequestError } =
        await createSupabaseRecoveryClient().auth.resetPasswordForEmail(
          parsedEmail.data,
          { redirectTo: `${window.location.origin}/perfil/redefinicao` },
        );
      if (recoveryRequestError) {
        setRecoveryError(
          "Não foi possível solicitar a recuperação. Verifique a conexão e tente novamente.",
        );
        return;
      }
      setRecoveryNotice(
        "Se houver uma conta para esse e-mail, enviaremos um link para redefinir a senha.",
      );
    } catch {
      setRecoveryError(
        "Não foi possível solicitar a recuperação. Verifique a conexão e tente novamente.",
      );
    } finally {
      setRecoveryLoading(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-5xl content-center gap-5 px-4 py-8 md:grid-cols-2">
      <form onSubmit={submit} className="rounded-xl border border-teal-100 bg-white p-6 shadow-sm">
        <p className="text-sm font-bold uppercase tracking-widest text-teal-700">SIGFA</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">Entrar online</h1>
        <label className="mt-6 block text-sm font-semibold text-slate-800" htmlFor="email">E-mail</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3" />
        <label className="mt-4 block text-sm font-semibold text-slate-800" htmlFor="password">Senha do Supabase</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3" />
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
        <button type="submit" disabled={loading || auth.status === "loading"} aria-busy={loading} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-60">
          {loading ? <><LoadingSpinner size="small" tone="inverse" />Entrando...</> : "Entrar online"}
        </button>
        <button
          type="button"
          onClick={() => void sendPasswordRecovery()}
          disabled={recoveryLoading}
          aria-busy={recoveryLoading}
          className="mt-3 min-h-11 w-full rounded-lg px-3 py-2 text-sm font-semibold text-teal-800 underline underline-offset-4 disabled:opacity-60"
        >
          {recoveryLoading ? "Solicitando..." : "Esqueci minha senha"}
        </button>
        {recoveryError ? (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">
            {recoveryError}
          </p>
        ) : null}
        {recoveryNotice ? (
          <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            {recoveryNotice}
          </p>
        ) : null}
      </form>

      <OfflineLoginForm />
      {auth.status === "error" ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900 md:col-span-2">
          {auth.message}
        </p>
      ) : null}
    </main>
  );
}
