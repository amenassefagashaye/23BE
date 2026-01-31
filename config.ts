// Configuration
export const config = {
    port: 8000,
    supabase: {
        url: Deno.env.get("SUPABASE_URL") || "your-supabase-url",
        anonKey: Deno.env.get("SUPABASE_ANON_KEY") || "your-supabase-anon-key",
        serviceKey: Deno.env.get("SUPABASE_SERVICE_KEY") || "your-supabase-service-key"
    },
    jwtSecret: Deno.env.get("JWT_SECRET") || "your-jwt-secret",
    corsOrigin: Deno.env.get("CORS_ORIGIN") || "*"
};