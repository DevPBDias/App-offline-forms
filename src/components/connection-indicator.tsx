"use client";

import { useOnlineStatus } from "@/hooks/use-online-status";

export function ConnectionIndicator() {
  const online = useOnlineStatus();
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
        online ? "bg-teal-100 text-teal-900" : "bg-teal-50 text-teal-800"
      }`}
      role="status"
      aria-live="polite"
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ${online ? "bg-teal-700" : "bg-teal-500"}`}
      />
      {online ? "Online" : "Offline"}
    </div>
  );
}
