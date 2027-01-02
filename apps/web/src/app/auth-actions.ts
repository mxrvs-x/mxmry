"use server";

import { redirect } from "next/navigation";
import { createRequestSupabase } from "@/lib/supabase";

export async function signIn(_previousError: string | null, formData: FormData): Promise<string | null> {
  const email = formData.get("email");
  const password = formData.get("password");

  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    return "Enter your email and password.";
  }

  const supabase = await createRequestSupabase({ writable: true });
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });

  if (error?.code === "invalid_credentials" || error?.code === "email_not_confirmed") {
    return "We couldn’t sign you in with those details.";
  }
  if (error) {
    return "Sign-in is temporarily unavailable. Please try again.";
  }

  redirect("/");
}

export async function signOut(): Promise<string | null> {
  const supabase = await createRequestSupabase({ writable: true });
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) {
    return "We couldn’t sign you out. Please try again.";
  }

  redirect("/login");
}
