import { captureServiceError } from "./sentry";

interface Attachment {
    filename: string;
    path?: string;
    content?: string | Uint8Array;
    contentType?: string;
}

export const sendMail = async (
    env: Record<string, any>,
    to: string,
    subject: string,
    html: string,
    attachments?: Attachment[],
    allowedOrigin?: { region: string; namespace: string },
) => {
    const apiKey = env.RESEND_API_KEY;
    const fromAddress = env.EMAIL_FROM || 'UltraCare <ultracare@nexeo-security.tech>';

    if (!apiKey) {
        throw new Error('RESEND_API_KEY secret is not configured. Run: npx wrangler secret put RESEND_API_KEY');
    }

    const OCI_BASE = allowedOrigin
        ? `https://objectstorage.${allowedOrigin.region}.oraclecloud.com/`
        : null;

    const resendAttachments: { filename: string; content: string }[] = [];

    if (attachments && attachments.length > 0) {
        for (const att of attachments) {
            try {
                if (att.path) {
                    if (OCI_BASE && !att.path.startsWith(OCI_BASE)) {
                        captureServiceError(new Error("Blocked unsafe attachment URL"), "sendMail", { step: "ssrfGuard", path: att.path });
                        console.warn(`[mailer] Blocked unsafe attachment URL: ${att.path}`);
                        continue;
                    }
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
                captureServiceError(e, "sendMail", { step: "attachmentFetch", filename: att.filename });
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
        const error = new Error(`Resend API error ${res.status}: ${err}`);
        captureServiceError(error, "sendMail", { step: "resendApi" });
        throw error;
    }

    return res.json();
};
