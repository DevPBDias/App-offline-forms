"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { isSigaAdmin } from "@/features/auth/admin";
import { SyncService } from "@/sync/sync-service";
import { createSupabaseSyncTransport } from "@/sync/supabase-transport";

export function SyncManager() {
  const auth = useAuth();
  const running = useRef(false);
  const authenticated = auth.status === "authenticated";
  const mode = authenticated ? auth.mode : "";
  const userId = authenticated ? auth.user.id : "";
  const admin = authenticated && isSigaAdmin(auth.user);

  useEffect(() => {
    if (!authenticated || mode !== "online") return;
    const service = new SyncService(
      createSupabaseSyncTransport(userId),
      8,
      { userId, isAdmin: admin },
    );

    const resume = async () => {
      if (running.current) return;
      running.current = true;
      try {
        await service.resume();
      } catch (error) {
        console.error("Falha ao sincronizar formularios com o Supabase.", error);
      } finally {
        running.current = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") void resume();
    };

    const interval = window.setInterval(() => void resume(), 30_000);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", handleVisibility);
    void resume();

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [authenticated, mode, userId, admin]);

  return null;
}
