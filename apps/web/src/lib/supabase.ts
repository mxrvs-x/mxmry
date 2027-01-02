import "server-only";

import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { io } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export function createWebSupabase(cookieMethods: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for the web app.");
  }

  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    },
    cookies: cookieMethods,
  });
}

export async function createRequestSupabase({ writable = false } = {}) {
  const cookieStore = await cookies();

  return createWebSupabase({
    getAll: () => cookieStore.getAll(),
    setAll(cookiesToSet) {
      // The proxy persists refreshed cookies before a Server Component renders.
      if (!writable) return;

      for (const { name, value, options } of cookiesToSet) {
        cookieStore.set(name, value, options);
      }
    },
  });
}

export async function getSignedInAccount(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub || claims.role !== "authenticated" || claims.is_anonymous) {
    return null;
  }

  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
}

export async function getRequestSession({ writable = false } = {}) {
  // Session validation checks token expiry against the current time.
  await io();
  const supabase = await createRequestSupabase({ writable });
  const account = await getSignedInAccount(supabase);
  return { supabase, account };
}

export async function requireRequestSession() {
  const { supabase, account } = await getRequestSession();
  if (!account) redirect("/login");
  return { supabase, account };
}
