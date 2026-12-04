"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { isSigaAdmin } from "@/features/auth/admin";
import type { SyncOperation } from "@/domain/types";
import { activeVaultUserId } from "@/db/vault-crypto";
import { encodeLocalOperation, encodeLocalRecord, getLocalRecord } from "@/db/local-store";

type RecordTable = "anexoA" | "anexoB" | "anexoC";
type RecordType = SyncOperation["recordType"];

function recordTypeFor(table: RecordTable): Exclude<RecordType, "photograph"> {
  return table === "anexoA" ? "anexo_a" : table === "anexoB" ? "anexo_b" : "anexo_c";
}

export function useAutosaveRecord<T extends Record<string, unknown>>(
  table: RecordTable,
  initialData: T,
  getId: () => string,
) {
  const auth = useAuth();
  const user = auth.status === "authenticated" ? auth.user : null;
  const actorId = user?.id ?? "offline-user";
  const ownerId = actorId;
  const admin = isSigaAdmin(user);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestData = useRef(initialData);
  const getIdRef = useRef(getId);
  const mounted = useRef(false);

  useEffect(() => {
    getIdRef.current = getId;
  }, [getId]);

  const persist = useCallback(async (data: T) => {
    if (mounted.current) setStatus("saving");
    try {
      const { db } = await import("@/db/schema");
      const id = getIdRef.current();
      const now = new Date().toISOString();
      const existing = await getLocalRecord<
        import("@/domain/types").AnexoARecord |
        import("@/domain/types").AnexoBRecord |
        import("@/domain/types").AnexoCRecord
      >(table, id);
      const record = {
        id,
        ownerId: admin && existing?.ownerId && existing.ownerId !== "offline-user"
          ? existing.ownerId
          : ownerId,
        schemaVersion: existing?.schemaVersion ?? 1,
        syncStatus: "pending" as const,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        data,
        deletedAt: existing?.deletedAt,
      };
      const recordType = recordTypeFor(table);
      const activeUserId = activeVaultUserId();
      const pending = await db.syncOperations
        .where("recordId")
        .equals(id)
        .filter((operation) =>
          operation.recordType === recordType &&
          operation.operationType !== "delete" &&
          ["pending", "failed", "conflict"].includes(operation.status) &&
          (operation.vaultUserId
            ? operation.vaultUserId === activeUserId
            : !activeUserId) &&
          (operation.actorId === actorId ||
            (!operation.actorId && record.ownerId === actorId)),
        )
        .first();
      const operation: SyncOperation = {
        id: pending?.id ?? crypto.randomUUID(),
        idempotencyKey: `${table}:${id}:${now}`,
        actorId,
        recordId: id,
        recordType,
        operationType: pending?.operationType ?? (existing ? "update" : "create"),
        payload: { id, data },
        attempts: 0,
        status: "pending",
        createdAt: pending?.createdAt ?? now,
        updatedAt: now,
        nextAttemptAt: now,
      };
      const [storedRecord, storedOperation] = await Promise.all([
        encodeLocalRecord(table, record),
        encodeLocalOperation(operation),
      ]);
      await db.transaction("rw", db[table], db.syncOperations, async () => {
        await db[table].put(storedRecord);
        await db.syncOperations.put(storedOperation);
      });
      if (mounted.current) setStatus("saved");
      return true;
    } catch {
      if (mounted.current) setStatus("error");
      return false;
    }
  }, [actorId, admin, ownerId, table]);

  const flush = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    void persist(latestData.current);
  }, [persist]);

  const save = useCallback((data: T) => {
    latestData.current = data;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    return persist(data);
  }, [persist]);

  const schedule = useCallback((data: T) => {
    latestData.current = data;
    if (mounted.current) setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void persist(data);
    }, 500);
  }, [persist]);

  useEffect(() => {
    mounted.current = true;
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", handleVisibility);
      mounted.current = false;
      flush();
    };
  }, [flush]);

  return { schedule, save, status };
}
