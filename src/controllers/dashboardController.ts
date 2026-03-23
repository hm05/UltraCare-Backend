import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import {
  getDoctorDashboardService,
  getStaffDashboardService,
} from "../services/dashboardService";

type AppContext = Context<AppBindings>;

export const getDoctorDashboard = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getDoctorDashboardService(getSupabase(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getDoctorDashboard handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getStaffDashboard = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getStaffDashboardService(getSupabase(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getStaffDashboard handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};