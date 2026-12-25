"use server";

import { redirect } from "next/navigation";
import type { OwnerError } from "@/i18n/owner";
import { createClient } from "@/lib/supabase/server";

// Supabase's sign-in errors, turned into words from the translation files.
const AUTH_ERRORS: Record<string, OwnerError> = {
  invalid_credentials: "wrongLogin",
  user_already_exists: "emailTaken",
  email_exists: "emailTaken",
  weak_password: "weakPassword",
  email_not_confirmed: "confirmEmail",
  over_email_send_rate_limit: "tooMany",
  over_request_rate_limit: "tooMany",
};

function backWithError(code: string | undefined): never {
  redirect("/login?error=" + (AUTH_ERRORS[code ?? ""] ?? "generic"));
}

function readForm(formData: FormData) {
  return {
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  };
}

export async function login(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(readForm(formData));
  if (error) backWithError(error.code);
  redirect("/dashboard");
}

export async function signup(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp(readForm(formData));
  if (error) backWithError(error.code);
  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}