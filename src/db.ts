import { createClient } from "@supabase/supabase-js";
import { Env } from "./env";

export function getSupabase(env?: Env) {
  const url = env?.SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = env?.SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase configuration missing.");
  const client = createClient(url, key, { auth: { persistSession: false } });
  (client as any).env = env || process.env;
  return client;
}

export function getSupabaseAdmin(env?: Env) {
  const url = env?.SUPABASE_URL ?? process.env.SUPABASE_URL;
  const serviceKey = env?.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Supabase service role key missing.");
  const client = createClient(url, serviceKey, { auth: { persistSession: false } });
  (client as any).env = env || process.env;
  return client;
} 
