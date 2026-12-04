import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const getUser = vi.fn();
  const rpc = vi.fn();
  const inviteUserByEmail = vi.fn();
  const listUsers = vi.fn();
  const select = vi.fn();
  const order = vi.fn();
  const eq = vi.fn();
  const maybeSingle = vi.fn();
  const update = vi.fn();
  const from = vi.fn();
  const createAdminClient = vi.fn();
  const createServerClient = vi.fn();
  const query = {
    select,
    order,
    eq,
    maybeSingle,
    update,
    then: (resolve: (value: { error: null }) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve({ error: null }).then(resolve, reject),
  };
  const adminClient = {
    auth: { admin: { inviteUserByEmail, listUsers } },
    from,
  };
  return {
    getUser,
    rpc,
    inviteUserByEmail,
    listUsers,
    select,
    order,
    eq,
    maybeSingle,
    update,
    from,
    createAdminClient,
    createServerClient,
    query,
    adminClient,
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createServerClient,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: mocks.createAdminClient,
}));

import { GET, PATCH, POST } from "@/app/api/admin/users/route";

const adminId = "00000000-0000-4000-8000-000000000001";
const memberId = "00000000-0000-4000-8000-000000000002";

function request(
  method: string,
  body?: unknown,
  origin = "https://siga.example",
) {
  return new Request("https://siga.example/api/admin/users", {
    method,
    headers: {
      origin,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("admin account route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({
      data: { user: { id: adminId, email: "admin@example.com" } },
      error: null,
    });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.createServerClient.mockResolvedValue({
      auth: { getUser: mocks.getUser },
      rpc: mocks.rpc,
    });
    mocks.createAdminClient.mockReturnValue(mocks.adminClient);
    mocks.from.mockReturnValue(mocks.query);
    mocks.select.mockReturnValue(mocks.query);
    mocks.order.mockResolvedValue({ data: [], error: null });
    mocks.eq.mockReturnValue(mocks.query);
    mocks.maybeSingle.mockResolvedValue({
      data: { role: "member", account_status: "active" },
      error: null,
    });
    mocks.update.mockReturnValue(mocks.query);
    mocks.inviteUserByEmail.mockResolvedValue({ data: { user: {} }, error: null });
    mocks.listUsers.mockResolvedValue({ data: { users: [] }, error: null });
  });

  it("denies unauthenticated requests before creating the service client", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: new Error("No session"),
    });

    const response = await POST(
      request("POST", { email: "member@example.com" }),
    );

    expect(response.status).toBe(401);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("denies members based on the database-backed admin check", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });

    const response = await POST(
      request("POST", { email: "member@example.com" }),
    );

    expect(response.status).toBe(403);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  it("rejects attempts to assign roles through an invitation payload", async () => {
    const response = await POST(
      request("POST", {
        email: "member@example.com",
        role: "admin",
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("sends a member invitation with only name metadata and the app redirect", async () => {
    const response = await POST(
      request("POST", {
        email: "member@example.com",
        fullName: "Pessoa de Campo",
      }),
    );

    expect(response.status).toBe(201);
    expect(mocks.inviteUserByEmail).toHaveBeenCalledWith(
      "member@example.com",
      {
        data: { full_name: "Pessoa de Campo" },
        redirectTo: "https://siga.example/perfil/redefinicao",
      },
    );
  });

  it("does not allow administrators to activate an unconfirmed invitation", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { role: "member", account_status: "invited" },
      error: null,
    });

    const response = await PATCH(
      request("PATCH", {
        userId: memberId,
        accountStatus: "active",
      }),
    );

    expect(response.status).toBe(409);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("allows administrators to disable an existing member account", async () => {
    const response = await PATCH(
      request("PATCH", {
        userId: memberId,
        accountStatus: "disabled",
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ account_status: "disabled" }),
    );
    expect(mocks.eq).toHaveBeenCalledWith("user_id", memberId);
  });

  it("rejects cross-origin status changes", async () => {
    const response = await PATCH(
      request(
        "PATCH",
        { userId: memberId, accountStatus: "disabled" },
        "https://attacker.example",
      ),
    );

    expect(response.status).toBe(403);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  it("returns only an allowlisted account summary to administrators", async () => {
    const createdAt = "2026-12-04T12:00:00.000Z";
    mocks.order.mockResolvedValue({
      data: [{
        user_id: memberId,
        role: "member",
        account_status: "invited",
        full_name: "Pessoa de Campo",
        created_at: createdAt,
        private_field: "must not leave the server",
      }],
      error: null,
    });
    mocks.listUsers.mockResolvedValue({
      data: {
        users: [{
          id: memberId,
          email: "member@example.com",
          user_metadata: { full_name: "Ignored metadata name" },
          private_field: "must not leave the server",
        }],
      },
      error: null,
    });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      users: [{
        userId: memberId,
        email: "member@example.com",
        fullName: "Pessoa de Campo",
        role: "member",
        accountStatus: "invited",
        createdAt,
      }],
    });
  });

  it("prevents changing the current administrator's own account status", async () => {
    const response = await PATCH(
      request("PATCH", {
        userId: adminId,
        accountStatus: "disabled",
      }),
    );

    expect(response.status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
