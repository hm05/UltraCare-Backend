export interface Env {
    SENTRY_DSN: string

    SUPABASE_URL: string
    SUPABASE_ANON_KEY: string
    SUPABASE_SERVICE_ROLE_KEY: string

    // Oracle Cloud Infrastructure Object Storage
    OCI_TENANCY_ID: string
    OCI_USER_ID: string
    OCI_FINGERPRINT: string
    OCI_REGION: string
    OCI_NAMESPACE: string
    OCI_BUCKET_NAME: string
}