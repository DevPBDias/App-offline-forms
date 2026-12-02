import { AuthGuard } from "@/features/auth/auth-guard";
import { AnexoBForm } from "@/features/forms/anexo-b-form";

export default function AnexoBPage() {
  return (
    <AuthGuard>
      <AnexoBForm />
    </AuthGuard>
  );
}
