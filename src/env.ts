export interface Env {
    // ─── Sentry ───────────────────────────────────────────────────────────
    SENTRY_DSN: string;
    /** "production" | "staging" | "development" */
    ENVIRONMENT: string;
    /** Optional: git commit SHA or release tag for Sentry releases */
    SENTRY_RELEASE?: string;

    // ─── Database ──────────────────────────────────────────────────────────
    DATABASE_URL: string;

    // ─── JWT Authentication ───────────────────────────────────────────────
    // npx wrangler secret put JWT_SECRET
    // Value: generate with: openssl rand -base64 64
    JWT_SECRET: string;

    // ─── Backblaze B2 Object Storage ──────────────────────────────────────
    B2_KEY_ID: string;
    B2_APP_KEY: string;
    B2_BUCKET_NAME: string;
    B2_ENDPOINT: string;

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
