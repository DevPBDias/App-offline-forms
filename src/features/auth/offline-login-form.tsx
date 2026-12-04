"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { LoadingSpinner } from "@/components/loading-indicator";

export function OfflineLoginForm() {
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await auth.loginOffline(email, pin);
      setPin("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível desbloquear os dados locais.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="rounded-xl border border-sky-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-xl font-bold text-slate-950">Acesso offline</h2>
      <p className="mt-2 text-sm leading-5 text-slate-600">
        Use o PIN configurado anteriormente neste aparelho. Esse acesso abre
        somente os dados locais e não autentica no Supabase nem sincroniza.
      </p>
      <label
        className="mt-6 block text-sm font-semibold text-slate-800"
        htmlFor="offline-email"
      >
        E-mail da conta
      </label>
      <input
        id="offline-email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3"
      />
      <label
        className="mt-4 block text-sm font-semibold text-slate-800"
        htmlFor="offline-pin"
      >
        PIN local de seis números
      </label>
      <input
        id="offline-pin"
        type="password"
        inputMode="numeric"
        pattern="[0-9]{6}"
        minLength={6}
        maxLength={6}
        autoComplete="current-password"
        required
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
        className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3 text-center text-xl tracking-[0.5em]"
      />
      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={loading || auth.status !== "unauthenticated"}
        aria-busy={loading}
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-teal-700 px-4 py-3 font-semibold text-teal-800 disabled:opacity-60"
      >
        {loading ? (
          <>
            <LoadingSpinner size="small" />
            Abrindo cofre...
          </>
        ) : (
          "Entrar com PIN offline"
        )}
      </button>
    </form>
  );
}
