const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, 'email_templates');
if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir);
}

const getWrapper = (content) => `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    :root {
      color-scheme: light dark;
      --bg-body: #F5F5F7;
      --bg-card: #FFFFFF;
      --text-main: #1D1D1F;
      --text-muted: #86868B;
      --accent: #0071E3;
      --border: rgba(0,0,0,0.08);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg-body: #000000;
        --bg-card: #1C1C1E;
        --text-main: #F5F5F7;
        --text-muted: #A1A1A6;
        --accent: #0A84FF;
        --border: rgba(255,255,255,0.1);
      }
    }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif;
      background-color: var(--bg-body);
      color: var(--text-main);
      margin: 0;
      padding: 40px 20px;
      -webkit-font-smoothing: antialiased;
    }
    .container {
      max-width: 480px;
      margin: 0 auto;
      background-color: var(--bg-card);
      border-radius: 20px;
      padding: 40px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.04);
      border: 1px solid var(--border);
      text-align: center;
    }
    .logo {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.5px;
      margin-bottom: 24px;
      background: linear-gradient(135deg, var(--accent), #40A9FF);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    h1 {
      font-size: 22px;
      font-weight: 600;
      margin: 0 0 16px;
      letter-spacing: -0.5px;
      color: var(--text-main);
    }
    p {
      font-size: 15px;
      line-height: 1.6;
      color: var(--text-muted);
      margin: 0 0 24px;
    }
    .button {
      display: inline-block;
      background-color: var(--accent);
      color: #FFFFFF !important;
      text-decoration: none;
      font-size: 15px;
      font-weight: 600;
      padding: 14px 28px;
      border-radius: 9999px;
      transition: opacity 0.2s ease;
    }
    .button:hover {
      opacity: 0.9;
    }
    .footer {
      margin-top: 32px;
      font-size: 12px;
      color: var(--text-muted);
      border-top: 1px solid var(--border);
      padding-top: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">UltraCare</div>
    ${content}
    <div class="footer">
      If you did not request this, please safely ignore this email.<br>
      &copy; ${new Date().getFullYear()} UltraCare Medical Systems
    </div>
  </div>
</body>
</html>`;

const templates = [
    {
        name: 'invite_user.html',
        content: `
      <h1>You've been invited!</h1>
      <p>You have been invited to join the UltraCare organization workspace. Click the button below to set up your account and get started.</p>
      <a href="{{ .ConfirmationURL }}" class="button">Accept Invitation</a>
    `
    },
    {
        name: 'magic_link.html',
        content: `
      <h1>Your Magic Link</h1>
      <p>Click the secure link below to instantly sign in to your UltraCare account. No password required.</p>
      <a href="{{ .ConfirmationURL }}" class="button">Log In Automatically</a>
    `
    },
    {
        name: 'change_email_address.html',
        content: `
      <h1>Confirm your new email</h1>
      <p>We received a request to change the email address associated with your UltraCare account. Please confirm this change by clicking the button below.</p>
      <a href="{{ .ConfirmationURL }}" class="button">Confirm New Email</a>
    `
    },
    {
        name: 'reset_password.html',
        content: `
      <h1>Reset your password</h1>
      <p>Looks like you forgot your password. No worries! Click the button below to securely reset your UltraCare account password.</p>
      <a href="{{ .ConfirmationURL }}" class="button">Reset Password</a>
    `
    },
    {
        name: 'reauthenticate.html',
        content: `
      <h1>Confirm your identity</h1>
      <p>To continue with your recent secure action, we need to verify it's you. Please click the button below to reauthenticate your session.</p>
      <a href="{{ .ConfirmationURL }}" class="button">Verify Identity</a>
    `
    },
    {
        name: 'password_change.html',
        content: `
      <h1>Password Changed Successfully</h1>
      <p>This is a confirmation that the password for your UltraCare account has been successfully changed.</p>
      <p>If you did not make this change, please contact your administrator immediately to secure your account.</p>
    `
    },
    {
        name: 'email_change.html',
        content: `
      <h1>Email Address Updated</h1>
      <p>This is a confirmation that the email address associated with your UltraCare account has been successfully updated.</p>
      <p>If you did not request this change, please recover your account or contact support immediately.</p>
    `
    }
];

templates.forEach(t => {
    fs.writeFileSync(path.join(outDir, t.name), getWrapper(t.content).trim());
    console.log('Created:', t.name);
});
