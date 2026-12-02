"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  async function logout() {
    await createSupabaseBrowserClient().auth.signOut();
  }

  return (
    <button
      type="button"
      onClick={logout}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal-200 px-4 text-sm font-bold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
    >
      <LogOut size={17} aria-hidden="true" />
      Sair
    </button>
  );
}
