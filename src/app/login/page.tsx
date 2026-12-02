"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4">
      <form onSubmit={submit} className="w-full rounded-xl border border-teal-100 bg-white p-6 shadow-sm">
        <p className="text-sm font-bold uppercase tracking-widest text-teal-700">SIGA</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">Entrar</h1>
        <label className="mt-6 block text-sm font-semibold text-slate-800" htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3" />
        <label className="mt-4 block text-sm font-semibold text-slate-800" htmlFor="password">Senha</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-teal-200 px-3 py-3" />
        {error && <p role="alert" className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{error}</p>}
        <button type="submit" disabled={loading} className="mt-6 w-full rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-60">
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </main>
  );
}
