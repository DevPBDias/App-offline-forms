"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { SyncService } from "@/sync/sync-service";
import { createSupabaseSyncTransport } from "@/sync/supabase-transport";

export function SyncManager() {
  const auth = useAuth();
  const running = useRef(false);
  const userId = auth.status === "authenticated" ? auth.user.id : "";

  useEffect(() => {
    if (auth.status !== "authenticated") return;
    const service = new SyncService(createSupabaseSyncTransport(), 8);

    const resume = async () => {
      if (running.current) return;
      running.current = true;
      try {
        await service.resume();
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
  }, [auth.status, userId]);

  return null;
}
