"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuth } from "@/features/auth/auth-provider";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const auth = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  async function logout() {
    if (auth.status !== "authenticated") return;
    if (auth.mode === "offline") {
      if (!window.confirm("Deseja sair e bloquear o acesso local neste aparelho? Seus dados serão mantidos.")) return;
      try {
        await auth.lockLocalAccess();
      } catch {
        setErrorMessage("Nao foi possivel encerrar o acesso local.");
      }
      return;
    }

    const confirmed = window.confirm(
      "Deseja sair desta sessão? Se o servidor estiver indisponível, a sessão será encerrada somente neste aparelho e você poderá abrir os dados locais com o PIN.",
    );
    if (!confirmed || signingOut) return;

    setSigningOut(true);
    setErrorMessage("");
    setNotice("");
    try {
      await auth.clearRememberedLocalAccess();
      const supabase = createSupabaseBrowserClient();
      let globalSignOutError: Error | null = null;
      try {
        const { error } = await supabase.auth.signOut();
        globalSignOutError = error;
      } catch (reason) {
        globalSignOutError =
          reason instanceof Error ? reason : new Error("Falha ao encerrar sessão global.");
      }

      if (globalSignOutError) {
        const { error: localError } = await supabase.auth.signOut({
          scope: "local",
        });
        if (localError) {
          setErrorMessage("Nao foi possivel encerrar a sessao neste aparelho.");
        } else {
          setNotice(
            "Sessao encerrada neste aparelho. A revogacao global nao foi confirmada; use o PIN para acessar os dados locais.",
          );
        }
      }
    } catch {
      setErrorMessage("Nao foi possivel encerrar a sessao. Tente novamente.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      <button
        type="button"
        onClick={() => void logout()}
        disabled={signingOut}
        aria-busy={signingOut}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal-200 px-4 text-sm font-bold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60"
      >
        <LogOut size={17} aria-hidden="true" />
        {signingOut ? "Saindo..." : "Sair da conta"}
      </button>
      {errorMessage ? (
        <p role="alert" className="text-sm text-red-800">
          {errorMessage}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-amber-900">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
