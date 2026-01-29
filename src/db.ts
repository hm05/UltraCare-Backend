import { createClient } from "@supabase/supabase-js";
import { Env } from "./env";

export function getSupabase(env: Env) {
  return createClient(
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    {
      auth: { persistSession: false },
    }
  );
}
