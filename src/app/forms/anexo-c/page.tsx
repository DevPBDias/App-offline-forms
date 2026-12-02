import { AuthGuard } from "@/features/auth/auth-guard";
import { AnexoCForm } from "@/features/forms/anexo-c-form";

export default function AnexoCPage() {
  return (
    <AuthGuard>
      <AnexoCForm />
    </AuthGuard>
  );
}
