"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/auth-provider";

export function AuthGuard({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
  }, [auth.status, router]);

  if (auth.status === "loading") {
    return <div className="p-6 text-sm text-slate-600">Recuperando sessao...</div>;
  }
  if (auth.status !== "authenticated") return null;
  return <>{children}</>;
}
