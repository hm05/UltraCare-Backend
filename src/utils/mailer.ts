/**
 * mailer.ts — Resend REST API implementation
 *
 * Cloudflare Workers block TCP connections so nodemailer cannot work.
 * Resend (https://resend.com) provides a simple HTTP REST API.
 *
 * Required secrets (set via `npx wrangler secret put`):
 *   RESEND_API_KEY   — your Resend API key (starts with re_...)
 *   EMAIL_FROM       — verified sender address, e.g. noreply@yourdomain.com
 *
 * Free tier: 3,000 emails/month, 100/day. More than enough for a clinic.
 */

interface Attachment {
    filename: string;
    /** Public URL to fetch the file from — we'll base64-encode it for Resend */
    path?: string;
    /** Already-encoded content (base64 string or Buffer) */
    content?: string | Uint8Array;
    contentType?: string;
}

export const sendMail = async (
    env: Record<string, any>,
    to: string,
    subject: string,
    html: string,
    attachments?: Attachment[],
) => {
    const apiKey = env.RESEND_API_KEY || (typeof process !== 'undefined' ? process.env?.RESEND_API_KEY : undefined);
    const fromAddress = env.EMAIL_FROM || (typeof process !== 'undefined' ? process.env?.EMAIL_FROM : undefined) || 'UltraCare <noreply@ultracare.app>';

    if (!apiKey) {
        throw new Error('RESEND_API_KEY secret is not configured. Run: npx wrangler secret put RESEND_API_KEY');
    }

    // Build Resend-format attachments — must be base64 content, not URLs
    const resendAttachments: { filename: string; content: string }[] = [];

    if (attachments && attachments.length > 0) {
        for (const att of attachments) {
            try {
                if (att.path) {
                    // Fetch the remote file and convert to base64
                    const fileRes = await fetch(att.path);
                    if (fileRes.ok) {
                        const buffer = await fileRes.arrayBuffer();
                        const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));
                        resendAttachments.push({ filename: att.filename, content: base64 });
                    }
                } else if (att.content) {
                    const b64 = typeof att.content === 'string'
                        ? att.content
                        : btoa(String.fromCharCode(...(att.content as Uint8Array)));
                    resendAttachments.push({ filename: att.filename, content: b64 });
                }
            } catch (e) {
                // Non-fatal: skip attachment if we can't fetch it
                console.warn(`[mailer] Could not attach ${att.filename}:`, e);
            }
        }
    }

    const body: any = {
        from: fromAddress,
        to: [to],
        subject,
        html,
    };

    if (resendAttachments.length > 0) {
        body.attachments = resendAttachments;
    }

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const err = await res.text();
        throw new Error(`Resend API error ${res.status}: ${err}`);
    }

    return res.json();
};
