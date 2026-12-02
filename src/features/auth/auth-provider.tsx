"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { classifySession } from "@/features/auth/session-state";

type AuthState =
  | { status: "loading"; user: null; session: null }
  | { status: "authenticated"; user: User; session: Session }
  | { status: "unauthenticated"; user: null; session: null };

const AuthContext = createContext<AuthState>({ status: "loading", user: null, session: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: "loading",
    user: null,
    session: null,
  });

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabase.auth.getSession().then(({ data, error }) => {
      setState(classifySession(data.session, error));
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setState({ status: "authenticated", user: session.user, session });
      } else {
        setState({ status: "unauthenticated", user: null, session: null });
      }
    });

    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
