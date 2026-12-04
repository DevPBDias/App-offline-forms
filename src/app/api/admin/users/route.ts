import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  inviteMemberSchema,
  memberAccountStatusSchema,
} from "@/features/admin/schemas";

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function hasSameOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}

type AdminContext =
  | {
      success: true;
      userId: string;
      adminClient: ReturnType<typeof createSupabaseAdminClient>;
    }
  | { success: false; response: NextResponse };

async function getAdminContext(): Promise<AdminContext> {
  try {
    const sessionClient = await createSupabaseServerClient();
    const { data, error } = await sessionClient.auth.getUser();
    if (error || !data.user) {
      return {
        success: false,
        response: jsonResponse({ error: "Autenticação necessária." }, 401),
      };
    }

    const { data: isAdmin, error: roleError } =
      await sessionClient.rpc("is_siga_admin");
    if (roleError) {
      console.error("Não foi possível verificar o papel administrativo.");
      return {
        success: false,
        response: jsonResponse(
          { error: "Não foi possível verificar a autorização." },
          503,
        ),
      };
    }
    if (!isAdmin) {
      return {
        success: false,
        response: jsonResponse({ error: "Acesso restrito." }, 403),
      };
    }

    return {
      success: true,
      userId: data.user.id,
      adminClient: createSupabaseAdminClient(),
    };
  } catch {
    console.error("Falha ao preparar uma operação administrativa.");
    return {
      success: false,
      response: jsonResponse(
        { error: "A gestão de contas está indisponível." },
        503,
      ),
    };
  }
}

export async function GET(): Promise<NextResponse> {
  const context = await getAdminContext();
  if (!context.success) return context.response;

  try {
    const [{ data: profiles, error: profilesError }, { data: authData, error: usersError }] =
      await Promise.all([
        context.adminClient
          .from("user_profiles")
          .select("user_id, role, account_status, full_name, created_at")
          .order("created_at", { ascending: false }),
        context.adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

    if (profilesError || usersError) {
      console.error("Falha ao carregar contas administrativas.");
      return jsonResponse({ error: "Não foi possível carregar as contas." }, 502);
    }

    const authUsers = new Map(authData.users.map((user) => [user.id, user]));
    const users = profiles.map((profile) => {
      const authUser = authUsers.get(profile.user_id);
      return {
        userId: profile.user_id,
        email: authUser?.email ?? "",
        fullName:
          profile.full_name ??
          (typeof authUser?.user_metadata.full_name === "string"
            ? authUser.user_metadata.full_name
            : ""),
        role: profile.role,
        accountStatus: profile.account_status,
        createdAt: profile.created_at,
      };
    });

    return jsonResponse({ users });
  } catch {
    console.error("Falha inesperada ao carregar contas administrativas.");
    return jsonResponse({ error: "Não foi possível carregar as contas." }, 502);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!hasSameOrigin(request)) {
    return jsonResponse({ error: "Origem da solicitação inválida." }, 403);
  }

  const context = await getAdminContext();
  if (!context.success) return context.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corpo da solicitação inválido." }, 400);
  }
  const input = inviteMemberSchema.safeParse(body);
  if (!input.success) {
    return jsonResponse(
      { error: "Informe um e-mail válido e um nome com até 120 caracteres." },
      400,
    );
  }

  try {
    const { error } = await context.adminClient.auth.admin.inviteUserByEmail(
      input.data.email,
      {
        data: input.data.fullName
          ? { full_name: input.data.fullName }
          : {},
        redirectTo: `${new URL(request.url).origin}/perfil/redefinicao`,
      },
    );

    if (error) {
      if (error.code === "email_exists" || error.code === "user_already_exists") {
        return jsonResponse(
          { error: "Já existe uma conta associada a esse e-mail." },
          409,
        );
      }
      console.error("Falha ao enviar convite administrativo.", error.code);
      return jsonResponse({ error: "Não foi possível enviar o convite." }, 502);
    }

    return jsonResponse({ accountStatus: "invited" }, 201);
  } catch {
    console.error("Falha inesperada ao enviar convite administrativo.");
    return jsonResponse({ error: "Não foi possível enviar o convite." }, 502);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  if (!hasSameOrigin(request)) {
    return jsonResponse({ error: "Origem da solicitação inválida." }, 403);
  }

  const context = await getAdminContext();
  if (!context.success) return context.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corpo da solicitação inválido." }, 400);
  }
  const input = memberAccountStatusSchema.safeParse(body);
  if (!input.success) {
    return jsonResponse({ error: "Solicitação de status inválida." }, 400);
  }
  if (input.data.userId === context.userId) {
    return jsonResponse(
      { error: "Não é permitido alterar o status da própria conta." },
      403,
    );
  }

  try {
    const { data: profile, error: profileError } = await context.adminClient
      .from("user_profiles")
      .select("role, account_status")
      .eq("user_id", input.data.userId)
      .maybeSingle();

    if (profileError) {
      console.error("Falha ao verificar a conta alvo.");
      return jsonResponse({ error: "Não foi possível alterar a conta." }, 502);
    }
    if (!profile || profile.role !== "member") {
      return jsonResponse(
        { error: "Somente contas de membros podem ser gerenciadas." },
        403,
      );
    }
    if (
      profile.account_status === "invited" &&
      input.data.accountStatus === "active"
    ) {
      return jsonResponse(
        { error: "A conta só é ativada após a confirmação do e-mail." },
        409,
      );
    }

    const { error: updateError } = await context.adminClient
      .from("user_profiles")
      .update({
        account_status: input.data.accountStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", input.data.userId);

    if (updateError) {
      console.error("Falha ao atualizar status da conta.");
      return jsonResponse({ error: "Não foi possível alterar a conta." }, 502);
    }

    return jsonResponse({ accountStatus: input.data.accountStatus });
  } catch {
    console.error("Falha inesperada ao atualizar status da conta.");
    return jsonResponse({ error: "Não foi possível alterar a conta." }, 502);
  }
}
