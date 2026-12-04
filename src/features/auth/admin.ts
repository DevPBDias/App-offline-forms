const LEGACY_ADMIN_EMAILS = new Set([
  "ricdias1969@gmail.com",
  "devpbdias@gmail.com",
]);

type SigaUser = {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
};

export function isSigaAdmin(user?: SigaUser | null) {
  const role = user?.app_metadata?.siga_role;
  if (role === "admin") return true;
  if (role === "member") return false;

  // Keep legacy menus visible until sessions refresh; database policies authorize access.
  return Boolean(
    user?.email && LEGACY_ADMIN_EMAILS.has(user.email.trim().toLowerCase()),
  );
}
