export interface Env {
    APP_ENV: "stage" | "production" | "dev"

    IP: string
    PORT: Number
    
    SENTRY_DSN: string
    
    CF_VERSION_METADATA: any
    
    SUPABASE_URL: string
    SUPABASE_ANON_KEY: string
    SUPABASE_SERVICE_ROLE_KEY: string
}