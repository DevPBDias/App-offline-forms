import { Suspense } from "react";
import { AuthGuard } from "@/features/auth/auth-guard";
import { AnexoBForm } from "@/features/forms/anexo-b-form";
import { LoadingIndicator } from "@/components/loading-indicator";

export default function AnexoBPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<LoadingIndicator label="Carregando formulário..." className="mx-auto w-full max-w-5xl px-4 py-8" />}>
        <AnexoBForm />
      </Suspense>
    </AuthGuard>
  );
}
