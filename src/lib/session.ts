import { supabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import type { SessionUser } from "@/lib/db/types";

/** Session courante : utilisateur Supabase (téléphone vérifié). */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!supabaseConfigured) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const user = data.user;
  const firstName =
    (typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name : null) ??
    (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null);
  return {
    id: user.id,
    phone: user.phone ?? null,
    displayName: firstName ?? null,
    firstName: firstName ?? null,
  };
}

/** Crée (si besoin) le profil applicatif et son wallet. */
export async function ensureUserRecord(user: {
  id: string;
  phone: string | null;
  displayName: string | null;
}) {
  const admin = createAdminClient();
  // ignoreDuplicates : ne remplace jamais un profil existant (nom, téléphone).
  await admin.from("profiles").upsert(
    { user_id: user.id, phone: user.phone, display_name: user.displayName },
    { onConflict: "user_id", ignoreDuplicates: true },
  );
  await admin.from("wallets").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
}
