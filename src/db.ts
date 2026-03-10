import { createClient } from "@supabase/supabase-js";
import { Env } from "./env";

export function getSupabase(env?: Env) {
  const url = env?.SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = env?.SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase configuration missing.");
  return createClient(url, key, { auth: { persistSession: false } });
}

export function getSupabaseAdmin(env?: Env) {
  const url = env?.SUPABASE_URL ?? process.env.SUPABASE_URL;
  const serviceKey = env?.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Supabase service role key missing.");
  return createClient(url, serviceKey, { auth: { persistSession: false } });
} 
