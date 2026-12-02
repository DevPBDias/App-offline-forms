import { AuthGuard } from "@/features/auth/auth-guard";
import { AnexoAForm } from "@/features/forms/anexo-a-form";

export default function AnexoAPage() {
  return (
    <AuthGuard>
      <AnexoAForm />
    </AuthGuard>
  );
}
