import nodemailer from 'nodemailer';

export const sendMail = async (
    env: Record<string, any>,
    to: string,
    subject: string,
    html: string,
    attachments?: { filename: string; content: string | Buffer; contentType: string }[]
) => {
    // Only throw if values are effectively undefined or empty strings for local testing.
    // In production, they should be tightly validated.
    const host = env.EMAIL_HOST || process.env.EMAIL_HOST;
    const port = env.EMAIL_PORT || process.env.EMAIL_PORT;
    const user = env.EMAIL_ADDRESS || process.env.EMAIL_ADDRESS;
    const pass = env.EMAIL_APP_PASSWORD || process.env.EMAIL_APP_PASSWORD;

    if (!host || !user || !pass) {
        throw new Error('Email configuration is missing (EMAIL_HOST, EMAIL_ADDRESS, EMAIL_APP_PASSWORD)');
    }

    const transporter = nodemailer.createTransport({
        host: host,
        port: Number(port) || 465,
        secure: Number(port) === 465, // true for 465, false for other ports
        auth: {
            user: user,
            pass: pass,
        },
    });

    await transporter.sendMail({
        from: `"UltraCare Diagnostic" <${user}>`,
        to,
        subject,
        html,
        attachments,
    });
};
