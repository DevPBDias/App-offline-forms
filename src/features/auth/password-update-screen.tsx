import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { PasswordUpdateForm } from "@/features/auth/password-update-form";

export function PasswordUpdateScreen({ title }: { title: string }) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-28 sm:px-6">
      <PageHeader title={title} />
      <div className="mt-5">
        <PasswordUpdateForm />
      </div>
      <Link
        href="/profile"
        className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold text-teal-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        Voltar ao perfil
      </Link>
    </main>
  );
}
