export interface Env {
    // ─── Sentry ───────────────────────────────────────────────────────────
    SENTRY_DSN: string;
    /** "production" | "staging" | "development" */
    ENVIRONMENT: string;
    /** Optional: git commit SHA or release tag for Sentry releases */
    SENTRY_RELEASE?: string;

    // ─── Supabase ─────────────────────────────────────────────────────────
    SUPABASE_URL: string;
    SUPABASE_ANON_KEY: string;
    SUPABASE_SERVICE_ROLE_KEY: string;
    DATABASE_URL: string;

    // ─── Oracle Cloud Infrastructure Object Storage ────────────────────────
    OCI_TENANCY_ID: string;
    OCI_USER_ID: string;
    OCI_FINGERPRINT: string;
    OCI_REGION: string;
    OCI_NAMESPACE: string;
    OCI_BUCKET_NAME: string;
    OCI_PRIVATE_KEY: string;
    OCI_SIGNING_ALGORITHM: string;
    OCI_HASH_ALGORITHM: string;
    OCI_AUTH_ALGORITHM_LABEL: string;

    // ─── Rate Limiting (Cloudflare KV) ────────────────────────────────────
    // Bind a KV namespace called RATE_LIMIT_KV in wrangler.toml
    RATE_LIMIT_KV: KVNamespace;

    // ─── Email (Resend) ───────────────────────────────────────────────────
    EMAIL_HOST: string;
    EMAIL_PORT: string;
    EMAIL_ADDRESS: string;
    EMAIL_APP_PASSWORD: string;
    EMAIL_FROM: string;
    RESEND_API_KEY: string;
    RESEND_API_URL: string;
    TEAM_INBOX: string;
}
