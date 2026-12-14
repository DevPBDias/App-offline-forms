"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Info, Mail, ShieldCheck, UserRound } from "lucide-react";
import { ConnectionIndicator } from "@/components/connection-indicator";
import { LogoutButton } from "@/features/auth/logout-button";
import type { AuthPrincipal } from "@/features/auth/auth-provider";
import packageInfo from "../../../package.json";

type ProfileContextValue = {
  user: AuthPrincipal;
  mode: "online" | "offline";
};
const ProfileContext = createContext<ProfileContextValue | null>(null);

function useProfile() {
  const value = useContext(ProfileContext);
  if (!value)
    throw new Error("Os componentes de perfil precisam de Profile.Root.");
  return value;
}

function Root({
  user,
  mode,
  children,
}: {
  user: AuthPrincipal;
  mode: "online" | "offline";
  children: ReactNode;
}) {
  return (
    <ProfileContext.Provider value={{ user, mode }}>
      {children}
    </ProfileContext.Provider>
  );
}

function Identity() {
  const { user } = useProfile();
  const metadata = user.user_metadata as Record<string, unknown>;
  const metadataName =
    metadata.full_name ?? metadata.name ?? metadata.user_name;
  const name =
    typeof metadataName === "string" && metadataName.trim()
      ? metadataName.trim()
      : (user.email?.split("@")[0] ?? "Usuário SIGFA");

  return (
    <section
      className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6"
      aria-labelledby="profile-identity-heading"
    >
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-800">
          <UserRound size={27} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2
            id="profile-identity-heading"
            className="truncate text-lg font-bold text-slate-900"
          >
            {name}
          </h2>
          {user.email ? (
            <p className="mt-1 flex items-center gap-2 truncate text-sm text-slate-600">
              <Mail
                size={15}
                className="shrink-0 text-teal-700"
                aria-hidden="true"
              />
              {user.email}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Connection() {
  const { mode } = useProfile();
  return (
    <section
      className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6"
      aria-labelledby="profile-connection-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
            <ShieldCheck size={21} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2
                id="profile-connection-heading"
                className="font-bold text-slate-900"
              >
                Conta e conexão
              </h2>
              {mode === "online" ? <ConnectionIndicator /> : <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">Offline</span>}
            </div>
            <p className="mt-1 text-sm leading-5 text-slate-600">
              {mode === "online"
                ? "Sessão Supabase ativa. Os registros podem ser preenchidos offline e sincronizados quando houver conexão."
                : "Acesso local pelo PIN. Os dados ficam neste aparelho e só serão sincronizados depois de entrar online novamente."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function About() {
  return (
    <section
      className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6"
      aria-labelledby="profile-about-heading"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
          <Info size={21} aria-hidden="true" />
        </span>
        <div>
          <h2 id="profile-about-heading" className="font-bold text-slate-900">
            Sobre o SIGFA
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Formulários ambientais com suporte a preenchimento offline.
          </p>
          <p className="mt-3 text-xs font-semibold text-teal-800">
            Versão {packageInfo.version}
          </p>
        </div>
      </div>
    </section>
  );
}

function Actions() {
  return <LogoutButton />;
}

export const Profile = Object.assign(Root, {
  Identity,
  Connection,
  About,
  Actions,
});
