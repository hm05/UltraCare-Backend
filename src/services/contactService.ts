import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { contactRequests } from "../db/schema";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────

function buildTeamNotificationEmail(
  name: string,
  email: string,
  subject: string | null | undefined,
  message: string,
): string {
  return `
    <div style="font-family: sans-serif; max-width: 600px; margin: auto;">
      <h2 style="color: #1a1a2e;">New Contact Request</h2>
      <table style="width:100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 8px; font-weight: bold; width: 100px;">Name</td>
          <td style="padding: 8px;">${name}</td>
        </tr>
        <tr style="background:#f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Email</td>
          <td style="padding: 8px;">${email}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Subject</td>
          <td style="padding: 8px;">${subject ?? "—"}</td>
        </tr>
        <tr style="background:#f5f5f5;">
          <td style="padding: 8px; font-weight: bold; vertical-align: top;">Message</td>
          <td style="padding: 8px; white-space: pre-wrap;">${message}</td>
        </tr>
      </table>
    </div>
  `;
}

function buildThankYouEmail(name: string): string {
  return `
    <div style="font-family: sans-serif; max-width: 600px; margin: auto;">
      <h2 style="color: #1a1a2e;">Thank You for Reaching Out!</h2>
      <p>Hi ${name},</p>
      <p>
        We've received your message and the UltraCare team will get back to you
        as soon as possible, usually within 1–2 business days.
      </p>
      <p>
        If your query is urgent, feel free to reply directly to this email.
      </p>
      <br />
      <p style="color: #555;">Warm regards,</p>
      <p style="color: #555;"><strong>The UltraCare Team</strong></p>
      <hr style="border: none; border-top: 1px solid #eee; margin-top: 32px;" />
      <p style="font-size: 12px; color: #999;">
        This is an automated message. Please do not reply directly unless you
        have a follow-up question.
      </p>
    </div>
  `;
}

async function sendEmail(
  apiUrl: string,
  apiKey: string,
  from: string,
  payload: { to: string; subject: string; html: string },
): Promise<void> {
  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to:      payload.to,
      subject: payload.subject,
      html:    payload.html,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend API error ${res.status}: ${body}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

export const submitContactService = async (
  adminSupabase: SupabaseClient,
  env: any,
  input: { name: string; email: string; subject?: string | null; message: string },
): Promise<ServiceResult<{ id: string; name: string; email: string; subject: string | null; created_at: string }>> => {
  try {
    const { name, email, subject, message } = input;
    const envObj = (adminSupabase as any).env || env;

    if (isDrizzleEnabled(envObj)) {
      const db = getDrizzle(envObj);
      const [inserted] = await db.insert(contactRequests).values({
        name,
        email,
        subject: subject ?? null,
        message,
      }).returning();

      const mapped: any = {
        ...inserted,
        name: inserted.name ?? "",
        email: inserted.email ?? "",
        created_at: inserted.createdAt ? new Date(inserted.createdAt).toISOString() : ""
      };

      // ── 2. Send emails via Resend REST API ───────────────────────────────────
      const resendApiUrl = envObj.RESEND_API_URL;
      const teamInbox = envObj.TEAM_INBOX;
      const resendApiKey = envObj.RESEND_API_KEY;
      const emailFrom = envObj.EMAIL_FROM;

      const [notificationResult, thankYouResult] = await Promise.allSettled([
        sendEmail(resendApiUrl, resendApiKey, emailFrom, {
          to:      teamInbox,
          subject: `New Contact Request: ${subject ?? "No subject"} (from ${name})`,
          html:    buildTeamNotificationEmail(name, email, subject, message),
        }),
        sendEmail(resendApiUrl, resendApiKey, emailFrom, {
          to:      email,
          subject: "We've received your message — UltraCare",
          html:    buildThankYouEmail(name),
        }),
      ]);

      if (notificationResult.status === "rejected") {
        captureServiceError(notificationResult.reason, "submitContactService", { step: "teamNotificationEmail" });
      }
      if (thankYouResult.status === "rejected") {
        captureServiceError(thankYouResult.reason, "submitContactService", { step: "thankYouEmail" });
      }

      return { data: mapped };
    }

    // ── 1. Persist the request ───────────────────────────────────────────────
    const { data, error } = await adminSupabase
      .from("contact_requests")
      .insert({
        name,
        email,
        subject: subject ?? null,
        message,
      })
      .select("id, name, email, subject, created_at")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "submitContactService", { step: "dbInsert" });
      return { error: error?.message ?? "Unable to submit contact request", status: 500 };
    }

    // ── 2. Send emails via Resend REST API ───────────────────────────────────
    const resendApiUrl = env.RESEND_API_URL;
    const teamInbox = env.TEAM_INBOX;
    const resendApiKey = env.RESEND_API_KEY;
    const emailFrom = env.EMAIL_FROM;

    const [notificationResult, thankYouResult] = await Promise.allSettled([
      sendEmail(resendApiUrl, resendApiKey, emailFrom, {
        to:      teamInbox,
        subject: `New Contact Request: ${subject ?? "No subject"} (from ${name})`,
        html:    buildTeamNotificationEmail(name, email, subject, message),
      }),
      sendEmail(resendApiUrl, resendApiKey, emailFrom, {
        to:      email,
        subject: "We've received your message — UltraCare",
        html:    buildThankYouEmail(name),
      }),
    ]);

    if (notificationResult.status === "rejected") {
      captureServiceError(notificationResult.reason, "submitContactService", { step: "teamNotificationEmail" });
    }
    if (thankYouResult.status === "rejected") {
      captureServiceError(thankYouResult.reason, "submitContactService", { step: "thankYouEmail" });
    }

    return { data : {
      ...data,
      created_at: data.created_at
    }};
  } catch (err) {
    captureServiceError(err, "submitContactService");
    return { error: "An unexpected error occurred while submitting contact request", status: 500 };
  }
};