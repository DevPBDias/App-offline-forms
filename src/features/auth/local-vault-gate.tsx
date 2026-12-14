"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { LoadingSpinner } from "@/components/loading-indicator";

export function LocalVaultGate() {
  const auth = useAuth();
  const setup = auth.status === "vault-setup";
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (auth.status !== "vault-setup" && auth.status !== "vault-locked") {
    return null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(pin)) {
      setError("O PIN deve conter exatamente seis números.");
      return;
    }
    if (setup && pin !== confirmation) {
      setError("Os PINs não conferem.");
      return;
    }
    setBusy(true);
    try {
      if (setup) await auth.provisionLocalPin(pin);
      else await auth.unlockLocalPin(pin);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível acessar o cofre local.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resetForgottenPin() {
    if (
      auth.status !== "vault-locked" ||
      !window.confirm(
        "Redefinir o PIN apagará deste aparelho todos os formulários, fotografias e operações locais desta conta. Dados ainda não sincronizados serão perdidos; dados já sincronizados poderão ser baixados novamente. Deseja continuar?",
      )
    ) return;
    setError("");
    setBusy(true);
    try {
      await auth.resetLocalVault();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível redefinir o cofre local.",
      );
    } finally {
      setBusy(false);
    }
  }

  const email = auth.user.email ?? "conta autenticada";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center px-4 py-8">
      <form
        onSubmit={(event) => void submit(event)}
        className="w-full rounded-2xl border border-teal-100 bg-white p-6 shadow-sm"
      >
        <p className="text-sm font-bold uppercase tracking-widest text-teal-700">
          SIGFA · Cofre local
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">
          {setup ? "Configure seu PIN offline" : "Desbloqueie seus dados"}
        </h1>
        <p className="mt-2 break-all text-sm text-slate-600">{email}</p>
        <p className="mt-4 rounded-xl bg-sky-50 p-3 text-sm leading-5 text-sky-950">
          {setup
            ? "Este PIN criptografa formulários, fotografias e operações pendentes neste aparelho. Você precisará dele ao reabrir o aplicativo."
            : "Informe o PIN local para abrir os dados criptografados neste aparelho."}
        </p>
        <label
          htmlFor="local-pin"
          className="mt-5 block text-sm font-semibold text-slate-800"
        >
          PIN de seis números
        </label>
        <input
          id="local-pin"
          type="password"
          inputMode="numeric"
          autoComplete={setup ? "new-password" : "current-password"}
          pattern="[0-9]{6}"
          minLength={6}
          maxLength={6}
          required
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
          className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3 text-center text-xl tracking-[0.5em]"
        />
        {setup ? (
          <>
            <label
              htmlFor="local-pin-confirmation"
              className="mt-4 block text-sm font-semibold text-slate-800"
            >
              Confirme o PIN
            </label>
            <input
              id="local-pin-confirmation"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              required
              value={confirmation}
              onChange={(event) =>
                setConfirmation(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3 text-center text-xl tracking-[0.5em]"
            />
          </>
        ) : null}
        <p className="mt-3 text-xs leading-5 text-slate-600">
          Um PIN de seis dígitos oferece proteção limitada contra tentativas
          offline se alguém copiar os dados do navegador. Mantenha o aparelho
          protegido e não reutilize a senha do Supabase.
        </p>
        {error ? (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          {busy ? (
            <>
              <LoadingSpinner size="small" tone="inverse" />
              {setup ? "Criptografando dados..." : "Desbloqueando..."}
            </>
          ) : setup ? (
            "Ativar cofre e continuar"
          ) : (
            "Desbloquear"
          )}
        </button>
        {!setup ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void resetForgottenPin()}
            className="mt-4 min-h-11 w-full rounded-lg px-4 py-2 text-sm font-semibold text-teal-800 underline underline-offset-4 disabled:opacity-60"
          >
            Esqueci o PIN (requer sessão online)
          </button>
        ) : null}
      </form>
    </main>
  );
}
