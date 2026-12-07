import { supabaseStore } from "./supabase";
import type { Store } from "./types";

/** Store actif : Supabase. */
export function getStore(): Store {
  return supabaseStore;
}
