"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/auth-provider";

type RecordTable = "anexoA" | "anexoB" | "anexoC";

export function useAutosaveRecord<T extends Record<string, unknown>>(
  table: RecordTable,
  initialData: T,
  getId: () => string,
) {
  const auth = useAuth();
  const ownerId = auth.status === "authenticated" ? auth.user.id : "offline-user";
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async (data: T) => {
    setStatus("saving");
    try {
      const { db } = await import("@/db/schema");
      const id = getId();
      const now = new Date().toISOString();
      const existing = await db[table].get(id);
      const record = {
        id,
        ownerId,
        schemaVersion: 1,
        syncStatus: existing?.syncStatus === "synced" ? "pending" as const : "pending" as const,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        data,
      };
      await db.transaction("rw", db[table], db.syncOperations, async () => {
        await db[table].put(record);
        const operationType = existing ? "update" : "create";
        const operation = {
          id: crypto.randomUUID(),
          idempotencyKey: `${table}:${id}:${now}`,
          recordId: id,
          recordType: table === "anexoA" ? "anexo_a" as const : table === "anexoB" ? "anexo_b" as const : "anexo_c" as const,
          operationType: operationType as "create" | "update",
          payload: { id, data },
          attempts: 0,
          status: "pending" as const,
          createdAt: now,
          updatedAt: now,
          nextAttemptAt: now,
        };
        await db.syncOperations.put(operation);
      });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, [getId, ownerId, table]);

  const schedule = useCallback((data: T) => {
    setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(data), 500);
  }, [save]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { schedule, save, status };
}
