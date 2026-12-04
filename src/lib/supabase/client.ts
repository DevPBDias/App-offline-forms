import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      auth: {
        detectSessionInUrl: (url, params) => {
          if (
            (url.pathname === "/update-password" ||
              url.pathname === "/perfil/redefinicao") &&
            params.access_token &&
            params.refresh_token
          ) {
            return false;
          }
          return Boolean(
            params.access_token ||
              params.error ||
              params.error_description ||
              params.error_code,
          );
        },
      },
    },
  );
}

export function createSupabaseRecoveryClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: "implicit",
        persistSession: false,
      },
    },
  );
}
