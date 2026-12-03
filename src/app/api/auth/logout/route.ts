import { jsonOk } from "@/lib/http";
import { clearDemoSessionCookie } from "@/lib/session";
import { supabaseConfigured } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST() {
  if (supabaseConfigured) {
    const supabase = await createServerSupabase();
    await supabase?.auth.signOut();
  }
  await clearDemoSessionCookie();
  return jsonOk();
}
