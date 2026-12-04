"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  managedUsersResponseSchema,
  type ManagedUser,
} from "@/features/admin/schemas";

function messageFromPayload(payload: unknown, fallback: string) {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }
  return fallback;
}

function statusLabel(status: ManagedUser["accountStatus"]) {
  if (status === "active") return "Ativa";
  if (status === "disabled") return "Desativada";
  return "Aguardando confirmação";
}

async function fetchManagedUsers() {
  const response = await fetch("/api/admin/users", { cache: "no-store" });
  const payload: unknown = await response.json();
  if (!response.ok) {
    throw new Error(
      messageFromPayload(payload, "Não foi possível carregar as contas."),
    );
  }
  const parsed = managedUsersResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("A resposta de gestão de contas possui formato inválido.");
  }
  return parsed.data.users;
}

export function AdminUsersPanel() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUsers(await fetchManagedUsers());
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar as contas.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchManagedUsers()
      .then((loadedUsers) => {
        if (active) setUsers(loadedUsers);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível carregar as contas.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          fullName: fullName.trim() || undefined,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          messageFromPayload(payload, "Não foi possível enviar o convite."),
        );
      }
      setEmail("");
      setFullName("");
      setNotice("Convite enviado. A conta será ativada após a confirmação do e-mail.");
      await loadUsers();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível enviar o convite.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function changeStatus(user: ManagedUser) {
    const accountStatus =
      user.accountStatus === "disabled" ? "active" : "disabled";
    setBusyUserId(user.userId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.userId, accountStatus }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          messageFromPayload(payload, "Não foi possível alterar a conta."),
        );
      }
      setNotice(
        accountStatus === "active"
          ? "Conta do membro reativada."
          : "Conta do membro desativada.",
      );
      await loadUsers();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível alterar a conta.",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <section
      className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6"
      aria-labelledby="admin-users-heading"
    >
      <div>
        <h2 id="admin-users-heading" className="text-lg font-bold text-slate-900">
          Gestão de membros
        </h2>
        <p className="mt-1 text-sm leading-5 text-slate-600">
          Convites criam contas de membro. A confirmação do e-mail ativa a
          conta; administradores não podem atribuir papéis pela tela.
        </p>
      </div>

      <form onSubmit={(event) => void inviteMember(event)} className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-800" htmlFor="member-name">
          Nome
          <input
            id="member-name"
            autoComplete="name"
            maxLength={120}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            className="mt-2 block min-h-11 w-full rounded-lg border border-teal-200 px-3 font-normal"
          />
        </label>
        <label className="text-sm font-semibold text-slate-800" htmlFor="member-email">
          E-mail
          <input
            id="member-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-2 block min-h-11 w-full rounded-lg border border-teal-200 px-3 font-normal"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
        >
          {submitting ? "Enviando convite..." : "Convidar membro"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}

      <div className="mt-6">
        <h3 className="font-bold text-slate-900">Contas cadastradas</h3>
        {loading ? (
          <p role="status" className="mt-3 text-sm text-slate-600">
            Carregando contas...
          </p>
        ) : users.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">Nenhuma conta encontrada.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {users.map((user) => (
              <li
                key={user.userId}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">
                    {user.fullName || user.email || "Conta sem identificação"}
                  </p>
                  {user.fullName && user.email ? (
                    <p className="mt-1 truncate text-sm text-slate-600">{user.email}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-slate-600">
                    {user.role === "admin" ? "Administrador" : "Membro"} ·{" "}
                    {statusLabel(user.accountStatus)}
                  </p>
                </div>
                {user.role === "member" ? (
                  <button
                    type="button"
                    disabled={busyUserId !== null}
                    onClick={() => void changeStatus(user)}
                    className="min-h-10 shrink-0 rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50"
                  >
                    {busyUserId === user.userId
                      ? "Salvando..."
                      : user.accountStatus === "invited"
                        ? "Revogar convite"
                        : user.accountStatus === "disabled"
                          ? "Reativar membro"
                          : "Desativar membro"}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
