type SecretBinding = {
  get(): Promise<string>;
};

export interface Env {
    APP_ENV: "stage" | "production" | "dev"

    IP: string
    PORT: Number
    
    SENTRY_DSN: string
    
    CF_VERSION_METADATA: any
    
    SUPABASE_URL: SecretBinding
    SUPABASE_ANON_KEY: SecretBinding
    SUPABASE_SERVICE_ROLE_KEY: SecretBinding
}
