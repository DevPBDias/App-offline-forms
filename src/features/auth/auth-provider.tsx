"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSigaAdmin } from "@/features/auth/admin";
import { shouldPreserveUnlockedVault } from "@/features/auth/session-state";
import {
  activatePersistedVaultSession,
  clearPersistedVaultSession,
  getOfflineVault,
  getPersistedVaultSession,
  lockOfflineVault,
  provisionOfflineVault,
  resetOfflineVault,
  unlockOfflineVaultByEmail,
  unlockOfflineVaultForUser,
} from "@/features/auth/offline-vault";

export type AuthPrincipal = Pick<
  User,
  "id" | "email" | "app_metadata" | "user_metadata"
>;

type AuthState =
  | { status: "loading"; user: null; session: null }
  | { status: "unauthenticated"; user: null; session: null }
  | { status: "vault-locked"; user: User; session: Session }
  | { status: "vault-setup"; user: User; session: Session }
  | { status: "error"; user: null; session: null; message: string }
  | {
      status: "authenticated";
      mode: "online" | "offline";
      user: AuthPrincipal;
      session: Session | null;
    };

type AuthContextValue = AuthState & {
  provisionLocalPin(pin: string): Promise<void>;
  unlockLocalPin(pin: string): Promise<void>;
  loginOffline(email: string, pin: string): Promise<void>;
  resetLocalVault(): Promise<void>;
  clearRememberedLocalAccess(): Promise<void>;
  lockLocalAccess(): Promise<void>;
};

const initialState: AuthState = {
  status: "loading",
  user: null,
  session: null,
};

const AuthContext = createContext<AuthContextValue>({
  ...initialState,
  provisionLocalPin: async () => {
    throw new Error("O provedor de autenticação ainda não foi inicializado.");
  },
  unlockLocalPin: async () => {
    throw new Error("O provedor de autenticação ainda não foi inicializado.");
  },
  loginOffline: async () => {
    throw new Error("O provedor de autenticação ainda não foi inicializado.");
  },
  resetLocalVault: async () => {
    throw new Error("O provedor de autenticação ainda não foi inicializado.");
  },
  clearRememberedLocalAccess: async () => {
    throw new Error("O provedor de autenticação ainda não foi inicializado.");
  },
  lockLocalAccess: async () => {
    throw new Error("O provedor de autenticação ainda não foi inicializado.");
  },
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(initialState);
  const transitionId = useRef(0);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();

    const resolveSession = (
      session: Session | null,
      error: Error | null,
      restoreOffline = true,
    ) => {
      const currentTransition = ++transitionId.current;
      lockOfflineVault();
      if (error || !session) {
        if (!restoreOffline) {
          const unauthenticated = {
            status: "unauthenticated" as const,
            user: null,
            session: null,
          };
          stateRef.current = unauthenticated;
          setState(unauthenticated);
          return;
        }

        void getPersistedVaultSession()
          .then((persisted) => {
            if (!active || currentTransition !== transitionId.current) return;
            if (persisted) {
              activatePersistedVaultSession(persisted, false);
              const offlineState: AuthState = {
                status: "authenticated",
                mode: "offline",
                user: {
                  id: persisted.userId,
                  email: persisted.email,
                  app_metadata: { siga_role: "member" },
                  user_metadata: {},
                },
                session: null,
              };
              stateRef.current = offlineState;
              setState(offlineState);
              return;
            }
            const unauthenticated: AuthState = {
              status: "unauthenticated",
              user: null,
              session: null,
            };
            stateRef.current = unauthenticated;
            setState(unauthenticated);
          })
          .catch((vaultError: unknown) => {
            if (!active || currentTransition !== transitionId.current) return;
            console.error("Falha ao restaurar a sessão local.", vaultError);
            const errorState: AuthState = {
              status: "error",
              user: null,
              session: null,
              message: "Não foi possível restaurar o acesso local. Tente novamente.",
            };
            stateRef.current = errorState;
            setState(errorState);
          });
        return;
      }

      void (async () => {
        const persisted = await getPersistedVaultSession(session.user.id);
        if (!active || currentTransition !== transitionId.current) return;
        if (persisted) {
          activatePersistedVaultSession(persisted, isSigaAdmin(session.user));
          const authenticated: AuthState = {
            status: "authenticated",
            mode: "online",
            user: session.user,
            session,
          };
          stateRef.current = authenticated;
          setState(authenticated);
          return;
        }

        const previousSession = await getPersistedVaultSession();
        if (!active || currentTransition !== transitionId.current) return;
        if (previousSession && previousSession.userId !== session.user.id) {
          await clearPersistedVaultSession(previousSession.userId);
        }

        const vault = await getOfflineVault(session.user.id);
        if (!active || currentTransition !== transitionId.current) return;
        const nextState: AuthState = {
          status: vault ? "vault-locked" : "vault-setup",
          user: session.user,
          session,
        };
        stateRef.current = nextState;
        setState(nextState);
      })().catch((vaultError: unknown) => {
        if (!active || currentTransition !== transitionId.current) return;
        console.error("Falha ao consultar o cofre local.", vaultError);
        const errorState: AuthState = {
          status: "error",
          user: null,
          session: null,
          message: "Não foi possível acessar o cofre local. Recarregue o aplicativo.",
        };
        stateRef.current = errorState;
        setState(errorState);
      });
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      resolveSession(data.session, error);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error("Falha ao recuperar a sessão Supabase.", error);
      resolveSession(null, error instanceof Error ? error : new Error("Falha de sessão"));
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        const currentTransition = ++transitionId.current;
        lockOfflineVault();
        stateRef.current = initialState;
        setState(initialState);
        void clearPersistedVaultSession()
          .then(() => {
            if (!active || currentTransition !== transitionId.current) return;
            const unauthenticated: AuthState = {
              status: "unauthenticated",
              user: null,
              session: null,
            };
            stateRef.current = unauthenticated;
            setState(unauthenticated);
          })
          .catch((vaultError: unknown) => {
            if (!active || currentTransition !== transitionId.current) return;
            console.error("Falha ao remover a sessão local persistida.", vaultError);
            const errorState: AuthState = {
              status: "error",
              user: null,
              session: null,
              message: "Não foi possível encerrar o acesso local. Tente novamente.",
            };
            stateRef.current = errorState;
            setState(errorState);
          });
        return;
      }

      const current = stateRef.current;
      const unlockedUserId =
        current.status === "authenticated" && current.mode === "online"
          ? current.user.id
          : null;
      if (
        shouldPreserveUnlockedVault(
          event,
          unlockedUserId,
          session?.user.id ?? null,
        ) &&
        current.status === "authenticated" &&
        current.mode === "online" &&
        session
      ) {
        setState({ ...current, user: session.user, session });
        return;
      }
      resolveSession(session, null);
    });

    return () => {
      active = false;
      transitionId.current += 1;
      data.subscription.unsubscribe();
      lockOfflineVault();
    };
  }, []);

  async function provisionLocalPin(pin: string) {
    if (state.status !== "vault-setup") {
      throw new Error("A configuração do PIN não está disponível nesta sessão.");
    }
    if (!state.user.email) {
      throw new Error("A conta precisa ter um e-mail para configurar o acesso offline.");
    }
    await provisionOfflineVault(
      { id: state.user.id, email: state.user.email },
      pin,
      isSigaAdmin(state.user),
    );
    setState({
      status: "authenticated",
      mode: "online",
      user: state.user,
      session: state.session,
    });
  }

  async function unlockLocalPin(pin: string) {
    if (state.status !== "vault-locked" || !state.user.email) {
      throw new Error("O desbloqueio local não está disponível nesta sessão.");
    }
    await unlockOfflineVaultForUser(
      { id: state.user.id, email: state.user.email },
      pin,
      isSigaAdmin(state.user),
    );
    setState({
      status: "authenticated",
      mode: "online",
      user: state.user,
      session: state.session,
    });
  }

  async function loginOffline(email: string, pin: string) {
    if (state.status !== "unauthenticated") {
      throw new Error("Encerre a sessão ativa antes de entrar offline.");
    }
    const localUser = await unlockOfflineVaultByEmail(email, pin);
    setState({
      status: "authenticated",
      mode: "offline",
      user: {
        id: localUser.id,
        email: localUser.email,
        app_metadata: { siga_role: "member" },
        user_metadata: {},
      },
      session: null,
    });
  }

  async function resetLocalVault() {
    if (state.status !== "vault-locked") {
      throw new Error("A redefinição do cofre exige uma sessão Supabase online.");
    }
    await resetOfflineVault(state.user.id);
    lockOfflineVault();
    setState({
      status: "vault-setup",
      user: state.user,
      session: state.session,
    });
  }

  async function clearRememberedLocalAccess() {
    await clearPersistedVaultSession();
  }

  async function lockLocalAccess() {
    const currentTransition = ++transitionId.current;
    lockOfflineVault();
    stateRef.current = initialState;
    setState(initialState);
    try {
      await clearPersistedVaultSession();
    } catch (error) {
      if (currentTransition === transitionId.current) {
        const errorState: AuthState = {
          status: "error",
          user: null,
          session: null,
          message: "Não foi possível encerrar o acesso local. Tente novamente.",
        };
        stateRef.current = errorState;
        setState(errorState);
      }
      throw error;
    }

    if (currentTransition !== transitionId.current) return;
    const unauthenticated: AuthState = {
      status: "unauthenticated",
      user: null,
      session: null,
    };
    stateRef.current = unauthenticated;
    setState(unauthenticated);
  }

  return (
    <AuthContext.Provider
      value={{
        ...state,
        provisionLocalPin,
        unlockLocalPin,
        loginOffline,
        resetLocalVault,
        clearRememberedLocalAccess,
        lockLocalAccess,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
