import { LoadingSpinner } from "@/components/loading-indicator";

export default function Loading() {
  return (
    <main
      className="grid min-h-[calc(100svh-4rem)] place-items-center px-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-4">
        <LoadingSpinner size="large" />
        <div className="text-center">
          <p className="text-sm font-bold tracking-[0.24em] text-teal-800">SIGA</p>
          <p className="mt-1 text-sm text-slate-600">Carregando...</p>
        </div>
      </div>
    </main>
  );
}