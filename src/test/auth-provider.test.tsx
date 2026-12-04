import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/schema";
import {
  getPersistedVaultSession,
  lockOfflineVault,
  provisionOfflineVault,
} from "@/features/auth/offline-vault";
import {
  AuthProvider,
  useAuth,
} from "@/features/auth/auth-provider";

const { getSessionMock, onAuthStateChangeMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  onAuthStateChangeMock: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: getSessionMock,
      onAuthStateChange: onAuthStateChangeMock,
    },
  }),
}));

function AuthProbe() {
  const auth = useAuth();
  const label =
    auth.status === "authenticated"
      ? `${auth.status}:${auth.mode}`
      : auth.status;

  return (
    <>
      <p>{label}</p>
      <button type="button" onClick={() => void auth.lockLocalAccess()}>
        Sair do acesso local
      </button>
    </>
  );
}

describe("auth provider persisted local session", () => {
  beforeEach(async () => {
    lockOfflineVault();
    await db.delete();
    await db.open();
    getSessionMock.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    onAuthStateChangeMock.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    await provisionOfflineVault(
      { id: "member-1", email: "one@example.com" },
      "111111",
    );
    lockOfflineVault();
  });

  afterEach(async () => {
    cleanup();
    lockOfflineVault();
    await db.close();
  });

  it("restores offline access after a reload and clears it on explicit logout", async () => {
    const firstRender = render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );
    expect(await screen.findByText("authenticated:offline")).toBeInTheDocument();

    firstRender.unmount();
    lockOfflineVault();
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );
    expect(await screen.findByText("authenticated:offline")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sair do acesso local" }));
    expect(await screen.findByText("unauthenticated")).toBeInTheDocument();
    expect(await getPersistedVaultSession()).toBeNull();
  });

  it("restores the online session without showing the PIN gate", async () => {
    const session: Session = {
      access_token: "access",
      refresh_token: "refresh",
      expires_in: 3600,
      token_type: "bearer",
      user: {
        id: "member-1",
        email: "one@example.com",
        app_metadata: {},
        user_metadata: {},
        aud: "authenticated",
        created_at: new Date().toISOString(),
      },
    };
    getSessionMock.mockResolvedValue({
      data: { session },
      error: null,
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    expect(await screen.findByText("authenticated:online")).toBeInTheDocument();
  });
});
