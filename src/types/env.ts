import { KVNamespace } from "@cloudflare/workers-types";

type SecretBinding = {
  get(): Promise<string>;
};

export interface Env {
  SENTRY_DSN: string

  SUPABASE_URL: SecretBinding
  SUPABASE_ANON_KEY: SecretBinding
  SUPABASE_SERVICE_ROLE_KEY: SecretBinding

  SYNC_QUEUE: KVNamespace
}
