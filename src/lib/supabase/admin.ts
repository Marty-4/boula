import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, supabaseConfigured } from "@/lib/env";

let cached: SupabaseClient | null = null;

/** Client service-role : jamais importé depuis un composant client. */
export function createAdminClient(): SupabaseClient {
  if (!supabaseConfigured) throw new Error("Supabase n'est pas configuré");
  if (!cached) {
    cached = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "X-Client-Info": "casino-boula-server" } },
    });
  }
  return cached;
}
