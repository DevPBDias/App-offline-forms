"use client";

import { useEffect, useMemo, useState } from "react";
import { getLocalRecords } from "@/db/local-store";
import { useAuth } from "@/features/auth/auth-provider";
import { Home, type RecentDraft } from "@/features/home/components";
import type { RecordItem } from "@/features/records/components";

const formInfo: Record<RecordItem["type"], { title: string; href: string }> = {
  "Anexo A": { title: "Diagnóstico de nascente", href: "/forms/anexo-a" },
  "Anexo B": { title: "Perfil ambiental", href: "/forms/anexo-b" },
  "Anexo C": { title: "Propriedade rural", href: "/forms/anexo-c" },
};

function firstNameFor(email: string | undefined, metadata: Record<string, unknown>) {
  const value = metadata.full_name ?? metadata.name ?? metadata.user_name;
  if (typeof value === "string" && value.trim()) return value.trim().split(/\s+/)[0];
  if (email) return email.split("@")[0];
  return "pessoa";
}

function HomeScreen() {
  const auth = useAuth();
  const [drafts, setDrafts] = useState<RecentDraft[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const user = auth.status === "authenticated" ? auth.user : null;
  const userMetadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const firstName = firstNameFor(user?.email, userMetadata);
  const ownerId = user?.id ?? "offline-user";

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        getLocalRecords<import("@/domain/types").AnexoARecord>("anexoA"),
        getLocalRecords<import("@/domain/types").AnexoBRecord>("anexoB"),
        getLocalRecords<import("@/domain/types").AnexoCRecord>("anexoC"),
      ]).then(([a, b, c]) => {
        const all: RecordItem[] = [
          ...a.filter((record) => !record.deletedAt && record.ownerId === ownerId).map((record) => ({ id: record.id, type: "Anexo A" as const, table: "anexoA" as const, record })),
          ...b.filter((record) => !record.deletedAt && record.ownerId === ownerId).map((record) => ({ id: record.id, type: "Anexo B" as const, table: "anexoB" as const, record })),
          ...c.filter((record) => !record.deletedAt && record.ownerId === ownerId).map((record) => ({ id: record.id, type: "Anexo C" as const, table: "anexoC" as const, record })),
        ];
        const recent = all
          .filter((item) => (item.record.data as Record<string, unknown>).completionStatus !== "completed")
          .sort((left, right) => right.record.updatedAt.localeCompare(left.record.updatedAt))
          .slice(0, 2)
          .map((item) => ({
            id: item.id,
            type: item.type,
            ...formInfo[item.type],
            href: `${formInfo[item.type].href}?id=${item.id}`,
            updatedAt: item.record.updatedAt,
          }));
        if (active) {
          setDrafts(recent);
          setLoadingDrafts(false);
        }
      }).catch(() => {
        if (active) setLoadingDrafts(false);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [ownerId]);

  const value = useMemo(() => ({
    firstName,
    drafts,
    loadingDrafts,
    formatDate: (date: string) => new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(date)),
  }), [firstName, drafts, loadingDrafts]);

  return (
    <Home value={value}>
      <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-6 pb-28 sm:px-6">
        <Home.Header />
        <Home.FormGrid />
        <Home.RecentDrafts />
      </main>
    </Home>
  );
}

export { HomeScreen };
