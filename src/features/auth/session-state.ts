import type {
  AuthChangeEvent,
  Session,
  AuthError,
} from "@supabase/supabase-js";

export type SessionState =
  | { status: "authenticated"; user: Session["user"]; session: Session }
  | { status: "unauthenticated"; user: null; session: null };

export function classifySession(
  session: Session | null,
  error: AuthError | null,
): SessionState {
  if (error || !session) {
    return { status: "unauthenticated", user: null, session: null };
  }
  return { status: "authenticated", user: session.user, session };
}

export function shouldPreserveUnlockedVault(
  event: AuthChangeEvent,
  unlockedUserId: string | null,
  nextUserId: string | null,
) {
  return (
    event !== "SIGNED_OUT" &&
    unlockedUserId !== null &&
    nextUserId === unlockedUserId
  );
}
