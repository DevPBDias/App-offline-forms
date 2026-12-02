"use client";

import { AuthGuard } from "@/features/auth/auth-guard";
import { PageHeader } from "@/components/page-header";
import { useAuth } from "@/features/auth/auth-provider";
import { Profile } from "@/features/profile/components";

function ProfileContent() {
  const auth = useAuth();
  if (auth.status !== "authenticated") return null;

  return (
    <Profile user={auth.user}>
      <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-28 sm:px-6">
        <PageHeader title="Perfil" />
        <div className="mt-5">
          <h2 className="text-lg font-bold text-slate-900">Sua conta</h2>
          <p className="mt-1 text-sm text-slate-600">Informações da sua conta e deste aplicativo.</p>
        </div>
        <div className="mt-5 grid gap-3">
          <Profile.Identity />
          <Profile.Connection />
          <Profile.About />
          <Profile.Actions />
        </div>
      </main>
    </Profile>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  );
}
