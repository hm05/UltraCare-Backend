import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";

type AppContext = Context<AppBindings>;
export const getOrganizationLogsHandler = async (c: AppContext) => {
    try {
        const user = c.get("user");
        const supabase = getSupabaseAdmin(c.env);

        // Fetch User's Organization
        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json({ error: "Organization not found" }, 403);
        }

        // Fetch all activity logs corresponding to this Organization
        // Linking the User Profiles to fetch the actor's Name and Role alongside the activity.
        const { data: logs, error: logsError } = await supabase
            .from("activity_logs")
            .select(`
                id,
                action,
                entity_type,
                entity_id,
                details,
                created_at,
                user:user_id (
                    first_name,
                    last_name,
                    role
                )
            `)
            .eq("organization_id", profile.organization_id)
            .order("created_at", { ascending: false });

        if (logsError) {
            console.error("Error fetching activity logs:", logsError);
            return c.json({ error: "Failed to fetch logs" }, 500);
        }

        return c.json({ logs });
    } catch (error) {
        console.error("Activity logs handler error:", error);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};
