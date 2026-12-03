import { supabaseConfigured } from "@/lib/env";
import { memoryStore } from "./memory";
import { supabaseStore } from "./supabase";
import type { Store } from "./types";

/** Store actif : Supabase en production, mémoire en mode démo. */
export function getStore(): Store {
  return supabaseConfigured ? supabaseStore : memoryStore;
}
