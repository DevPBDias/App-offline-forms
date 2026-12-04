import { Suspense } from "react";
import { AuthGuard } from "@/features/auth/auth-guard";
import { AnexoCForm } from "@/features/forms/anexo-c-form";
import { LoadingIndicator } from "@/components/loading-indicator";

export default function AnexoCPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<LoadingIndicator label="Carregando formulário..." className="mx-auto w-full max-w-5xl px-4 py-8" />}>
        <AnexoCForm />
      </Suspense>
    </AuthGuard>
  );
}
