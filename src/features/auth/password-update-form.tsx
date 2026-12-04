"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/auth-provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LoadingIndicator } from "@/components/loading-indicator";

function hasSupabaseSession(auth: ReturnType<typeof useAuth>) {
  return (
    auth.status === "vault-locked" ||
    auth.status === "vault-setup" ||
    (auth.status === "authenticated" && auth.mode === "online")
  );
}

export function PasswordUpdateForm() {
  const auth = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const callbackProcessed = useRef(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    const flowType = fragment.get("type");
    const linkError =
      fragment.get("error_description") ??
      fragment.get("error") ??
      query.get("error_description") ??
      query.get("error");

    if (linkError) {
      let active = true;
      void Promise.resolve().then(() => {
        if (!active) return;
        setError("O link expirou ou não é válido. Solicite uma nova mensagem.");
        window.history.replaceState(
          window.history.state,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      });
      return () => {
        active = false;
      };
    }
    if (
      !accessToken ||
      !refreshToken ||
      (flowType !== "invite" && flowType !== "recovery")
    ) {
      return;
    }
    if (callbackProcessed.current) return;
    callbackProcessed.current = true;
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`,
    );

    let active = true;
    void Promise.resolve()
      .then(() =>
        createSupabaseBrowserClient().auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        }),
      )
      .then(({ error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError("O link expirou ou não é válido. Solicite uma nova mensagem.");
        } else {
          setNotice("Link confirmado. Defina uma nova senha para continuar.");
        }
      })
      .catch(() => {
        if (active) {
          setError("Não foi possível confirmar o link. Verifique a conexão e tente novamente.");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (auth.status === "loading") {
    return <LoadingIndicator label="Verificando sessão..." className="p-6" />;
  }
  if (!hasSupabaseSession(auth)) {
    return (
      <div className="grid gap-3">
        <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          Para alterar a senha, entre online ou abra o link de recuperação enviado
          ao seu e-mail.
        </p>
        <Link
          href="/login"
          className="min-h-11 rounded-lg px-4 py-3 text-center text-sm font-semibold text-teal-800 underline underline-offset-4"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password.length < 8) {
      setError("A nova senha deve ter pelo menos oito caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não conferem.");
      return;
    }

    setSaving(true);
    try {
      const { error: updateError } =
        await createSupabaseBrowserClient().auth.updateUser({ password });
      if (updateError) {
        setError("Não foi possível atualizar a senha. Confira os requisitos e tente novamente.");
        return;
      }
      setPassword("");
      setConfirmation("");
      setNotice("Senha atualizada. Ela não é armazenada neste aparelho.");
    } catch {
      setError("Não foi possível atualizar a senha. Verifique a conexão e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6"
    >
      <h2 className="text-lg font-bold text-slate-900">Alterar senha</h2>
      <p className="mt-1 text-sm leading-5 text-slate-600">
        Esta operação exige uma sessão Supabase online. A senha é atualizada
        somente no Supabase.
      </p>
      <label className="mt-4 block text-sm font-semibold text-slate-800" htmlFor="new-password">
        Nova senha
      </label>
      <input
        id="new-password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className="mt-2 min-h-11 w-full rounded-lg border border-teal-200 px-3"
      />
      <label
        className="mt-4 block text-sm font-semibold text-slate-800"
        htmlFor="new-password-confirmation"
      >
        Confirme a nova senha
      </label>
      <input
        id="new-password-confirmation"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        className="mt-2 min-h-11 w-full rounded-lg border border-teal-200 px-3"
      />
      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={saving}
        aria-busy={saving}
        className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
      >
        {saving ? "Atualizando..." : "Atualizar senha"}
      </button>
    </form>
  );
}
