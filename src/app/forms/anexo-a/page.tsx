import { Suspense } from "react";
import { AuthGuard } from "@/features/auth/auth-guard";
import { AnexoAForm } from "@/features/forms/anexo-a-form";
import { LoadingIndicator } from "@/components/loading-indicator";

export default function AnexoAPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<LoadingIndicator label="Carregando formulário..." className="mx-auto w-full max-w-5xl px-4 py-8" />}>
        <AnexoAForm />
      </Suspense>
    </AuthGuard>
  );
}
