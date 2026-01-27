import express, { Request, Response, NextFunction } from "express";
import * as Sentry from "@sentry/cloudflare";
import { getSupabase } from "./db";

const app = express();

// Middleware
app.use(express.json());

// Routes
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "OK" });
});

app.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const supabase = getSupabase(process.env as any);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data.session || !data.user) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials"
      });
    }

    const user = data.user;

    return res.status(200).json({
      success: true,
      data: {
        userId: user.id,
        email: user.email,
        role: user.user_metadata?.role ?? "doctor",
        accessToken: data.session.access_token
      }
    });
  } catch (err) {
    console.error("Login error:", err);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
});

app.post("/register", async (req: Request, res: Response) => {
  try {
    const { email, password, organizationName } = req.body;

    if (!email || !password || !organizationName) {
      return res.status(400).json({
        success: false,
        message: "Email, password and organization name are required"
      });
    }

    const supabase = getSupabase(process.env as any);

    // 1️⃣ Create auth user
    const { data: authData, error: authError } =
      await supabase.auth.signUp({
        email,
        password
      });

    if (authError || !authData.user) {
      return res.status(400).json({
        success: false,
        message: authError?.message || "Auth registration failed"
      });
    }

    const userId = authData.user.id;

    // 2️⃣ Create organization
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .insert({
        name: organizationName,
        created_by: userId
      })
      .select()
      .single();

    if (orgError) {
      return res.status(500).json({
        success: false,
        message: "Organization creation failed"
      });
    }

    // 3️⃣ Create admin doctor user
    const { error: userError } = await supabase
      .from("users")
      .insert({
        auth_user_id: userId,
        email,
        organization_id: org.id,
        role: "ADMIN_DOCTOR",
        is_doctor: true
      });

    if (userError) {
      return res.status(500).json({
        success: false,
        message: "User profile creation failed"
      });
    }

    return res.status(201).json({
      success: true,
      message: "Admin doctor and organization created successfully"
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
});

app.get("/patients", async (_req, res) => {
  const db = getSupabase(process.env as any);

  const { data, error } = await db
    .from("patients")
    .select("*");

  if (error) throw error;

  res.json(data);
});

app.use(async (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Error:", err);

  Sentry.captureException(err);
  await Sentry.flush(2000); // wait up to 2s to send event

  res.status(500).json({ error: "Internal Server Error" });
});

export default app;
