import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionIndicator } from "@/components/connection-indicator";
import { LogoutButton } from "@/features/auth/logout-button";
import { OfflineLoginForm } from "@/features/auth/offline-login-form";
import { AuthGuard } from "@/features/auth/auth-guard";
import { PasswordUpdateForm } from "@/features/auth/password-update-form";
import { Records, type RecordItem } from "@/features/records/components";
import LoginPage from "@/app/login/page";
import ProfilePage from "@/app/profile/page";
import CadastroPage from "@/app/perfil/cadastro/page";
import RedefinicaoPage from "@/app/perfil/redefinicao/page";

const {
  signOutMock,
  clearRememberedAccessMock,
  localLockMock,
  loginOfflineMock,
  updatePasswordMock,
  setSessionMock,
  resetPasswordMock,
  replaceMock,
  authState,
} = vi.hoisted(() => {
  const signOutMock = vi.fn();
  const clearRememberedAccessMock = vi.fn();
  const localLockMock = vi.fn();
  const loginOfflineMock = vi.fn();
  const updatePasswordMock = vi.fn();
  const setSessionMock = vi.fn();
  const resetPasswordMock = vi.fn();
  const replaceMock = vi.fn();
  const authState = {
    status: "authenticated",
    mode: "online",
    user: {
      id: "member-1",
      email: "member@example.com",
      app_metadata: { siga_role: "member" },
      user_metadata: {},
    },
    clearRememberedLocalAccess: clearRememberedAccessMock,
    lockLocalAccess: localLockMock,
    loginOffline: loginOfflineMock,
  };
  return {
    signOutMock,
    clearRememberedAccessMock,
    localLockMock,
    loginOfflineMock,
    updatePasswordMock,
    setSessionMock,
    resetPasswordMock,
    replaceMock,
    authState,
  };
});

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      signOut: signOutMock,
      updateUser: updatePasswordMock,
      setSession: setSessionMock,
    },
  }),
  createSupabaseRecoveryClient: () => ({
    auth: { resetPasswordForEmail: resetPasswordMock },
  }),
}));

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => authState,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

describe("main components", () => {
  beforeEach(() => {
    signOutMock.mockReset();
    clearRememberedAccessMock.mockReset();
    clearRememberedAccessMock.mockResolvedValue(undefined);
    localLockMock.mockReset();
    loginOfflineMock.mockReset();
    updatePasswordMock.mockReset();
    setSessionMock.mockReset();
    resetPasswordMock.mockReset();
    replaceMock.mockReset();
    authState.mode = "online";
    authState.status = "authenticated";
    authState.user.app_metadata = { siga_role: "member" };
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("links account actions from the profile to their dedicated screens", () => {
    const { rerender } = render(<ProfilePage />);

    expect(screen.getByRole("link", { name: "Redefinir senha" })).toHaveAttribute(
      "href",
      "/perfil/redefinicao",
    );
    expect(screen.queryByRole("link", { name: "Cadastrar novo usuário" })).toBeNull();

    authState.user.app_metadata = { siga_role: "admin" };
    rerender(<ProfilePage />);
    expect(
      screen.getByRole("link", { name: "Cadastrar novo usuário" }),
    ).toHaveAttribute("href", "/perfil/cadastro");
  });

  it("shows the dedicated password reset screen", () => {
    render(<RedefinicaoPage />);

    expect(
      screen.getByRole("heading", { name: "Redefinir senha" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nova senha")).toBeInTheDocument();
  });

  it("restricts the member-registration screen to online administrators", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ users: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    authState.user.app_metadata = { siga_role: "admin" };
    render(<CadastroPage />);

    expect(
      await screen.findByRole("heading", { name: "Convidar um novo membro" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();

    cleanup();
    authState.user.app_metadata = { siga_role: "member" };
    render(<CadastroPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Somente administradores podem cadastrar membros.",
    );
    expect(screen.queryByLabelText("E-mail")).toBeNull();
  });

  it("renders a connection status", () => {
    render(<ConnectionIndicator />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("keeps the session when the user cancels sign out", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<LogoutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sair da conta" }));

    expect(signOutMock).not.toHaveBeenCalled();
    expect(clearRememberedAccessMock).not.toHaveBeenCalled();
  });

  it("falls back to local sign-out when remote revocation fails", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    signOutMock
      .mockResolvedValueOnce({ error: new Error("offline") })
      .mockResolvedValueOnce({ error: null });
    render(<LogoutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sair da conta" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Sessao encerrada neste aparelho.",
    );
    expect(clearRememberedAccessMock).toHaveBeenCalledOnce();
    expect(signOutMock).toHaveBeenNthCalledWith(2, { scope: "local" });
  });

  it("falls back to local sign-out when the remote request throws", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    signOutMock
      .mockRejectedValueOnce(new Error("network unavailable"))
      .mockResolvedValueOnce({ error: null });
    render(<LogoutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sair da conta" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Sessao encerrada neste aparelho.",
    );
    expect(signOutMock).toHaveBeenNthCalledWith(2, { scope: "local" });
  });

  it("reports when both remote and local sign out fail", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    signOutMock
      .mockResolvedValueOnce({ error: new Error("offline") })
      .mockResolvedValueOnce({ error: new Error("local failure") });
    render(<LogoutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sair da conta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nao foi possivel encerrar a sessao neste aparelho.",
    );
  });

  it("locks only the local vault when signing out from offline mode", () => {
    authState.mode = "offline";
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<LogoutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sair da conta" }));

    expect(localLockMock).toHaveBeenCalledOnce();
    expect(signOutMock).not.toHaveBeenCalled();
  });

  it("offers offline unlock in place when no Supabase session is active", () => {
    authState.status = "unauthenticated";
    render(
      <AuthGuard>
        <p>Conteúdo protegido</p>
      </AuthGuard>,
    );

    expect(screen.getByRole("heading", { name: "Acesso offline" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar online com senha" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByText("Conteúdo protegido")).not.toBeInTheDocument();
  });

  it("unlocks the local account with the entered email and PIN", async () => {
    authState.status = "unauthenticated";
    loginOfflineMock.mockResolvedValue(undefined);
    render(<OfflineLoginForm />);

    fireEvent.change(screen.getByLabelText("E-mail da conta"), {
      target: { value: "campo@example.com" },
    });
    fireEvent.change(screen.getByLabelText("PIN local de seis números"), {
      target: { value: "004281" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar com PIN offline" }));

    await waitFor(() => {
      expect(loginOfflineMock).toHaveBeenCalledWith("campo@example.com", "004281");
    });
  });

  it("updates the password through the authenticated Supabase session", async () => {
    updatePasswordMock.mockResolvedValue({ error: null });
    render(<PasswordUpdateForm />);

    fireEvent.change(screen.getByLabelText("Nova senha"), {
      target: { value: "nova-senha-segura-123" },
    });
    fireEvent.change(screen.getByLabelText("Confirme a nova senha"), {
      target: { value: "nova-senha-segura-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Atualizar senha" }));

    await screen.findByRole("status");
    expect(updatePasswordMock).toHaveBeenCalledWith({
      password: "nova-senha-segura-123",
    });
  });

  it("consumes invitation tokens on the profile password route", async () => {
    authState.status = "vault-locked";
    setSessionMock.mockResolvedValue({ error: null });
    window.history.replaceState(
      window.history.state,
      "",
      `/perfil/redefinicao#access_token=access&refresh_token=refresh&type=invite`,
    );
    render(<PasswordUpdateForm />);

    expect(
      await screen.findByText("Link confirmado. Defina uma nova senha para continuar."),
    ).toBeInTheDocument();
    expect(setSessionMock).toHaveBeenCalledWith({
      access_token: "access",
      refresh_token: "refresh",
    });
    expect(window.location.hash).toBe("");
  });

  it("does not allow password updates in offline-only mode", () => {
    authState.mode = "offline";
    render(<PasswordUpdateForm />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Para alterar a senha, entre online",
    );
    expect(updatePasswordMock).not.toHaveBeenCalled();
  });

  it("requests password recovery without revealing whether the account exists", async () => {
    authState.status = "unauthenticated";
    resetPasswordMock.mockResolvedValue({ error: null });
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "campo@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Esqueci minha senha" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Se houver uma conta para esse e-mail",
    );
    expect(resetPasswordMock).toHaveBeenCalledWith(
      "campo@example.com",
      { redirectTo: `${window.location.origin}/perfil/redefinicao` },
    );
  });

  it("disables PDF export for a draft record", () => {
    const item: RecordItem = {
      id: "draft-a",
      type: "Anexo A",
      table: "anexoA",
      record: {
        id: "draft-a",
        ownerId: "owner",
        schemaVersion: 1,
        syncStatus: "pending",
        createdAt: "2026-11-20T00:00:00.000Z",
        updatedAt: "2026-11-20T00:00:00.000Z",
        data: { completionStatus: "draft" },
      },
    };
    render(
      <Records
        value={{
          items: [item],
          search: "",
          status: "all",
          sort: "recent",
          generating: false,
          isAdmin: false,
          openingRecordId: null,
          onSearchChange: vi.fn(),
          onStatusChange: vi.fn(),
          onSortChange: vi.fn(),
          formatDate: () => "20/11/2026",
          getStatusLabel: () => "Salvo neste aparelho",
          onGenerateOne: vi.fn(),
          onOpen: vi.fn(),
          onRemove: vi.fn(),
        }}
      >
        <Records.Card item={item} />
      </Records>,
    );

    expect(
      screen.getByRole("button", { name: "Conclua para baixar PDF" }),
    ).toBeDisabled();
  });
});
