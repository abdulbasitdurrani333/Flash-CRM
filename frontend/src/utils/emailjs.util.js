import emailjs from '@emailjs/browser';

/**
 * Vite exposes only VITE_* vars. Paste keys into frontend/.env (or .env.local):
 * VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, VITE_EMAILJS_PUBLIC_KEY
 */
export const getEmailJsConfig = () => ({
  serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID || '',
  templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID || '',
  publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY || '',
});

export const isEmailJsConfigured = () => {
  const { serviceId, templateId, publicKey } = getEmailJsConfig();
  return Boolean(serviceId && templateId && publicKey);
};

/**
 * Paste this HTML into EmailJS template `template_7wpud0j` (Content → HTML).
 * Vars used: {{client_name}}, {{business_name}} (and set To Email = {{to_email}}).
 *
 * Replace LOGO_URL with your public absolute logo URL
 * (e.g. https://your-app.vercel.app/logo.webp — prefer .png for older mail clients).
 */
export const WELCOME_EMAIL_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to Flash</title>
</head>
<body style="margin:0;padding:0;background-color:#0A0A0A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0A0A0A;margin:0;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#111111;border:1px solid #222222;border-radius:20px;overflow:hidden;">
          <tr>
            <td align="center" style="padding:36px 32px 20px 32px;border-bottom:1px solid #222222;">
              <img
                src="LOGO_URL"
                alt="Flash"
                width="160"
                style="display:block;width:160px;max-width:70%;height:auto;margin:0 auto;border:0;outline:none;text-decoration:none;"
              />
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 36px 32px;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;color:#FFFFFF;">
              <p style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:600;letter-spacing:-0.02em;color:#FFFFFF;font-family:'Space Grotesk',Arial,Helvetica,sans-serif;">
                Welcome aboard, {{client_name}}
              </p>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#A3A3A3;">
                We're excited to partner with <span style="color:#FFFFFF;font-weight:600;">{{business_name}}</span> and help you grow.
              </p>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#A3A3A3;">
                Your Client Success Manager will be in touch shortly with next steps for onboarding. If you have any questions, just reply to this email — we're here to help.
              </p>
              <p style="margin:24px 0 0 0;font-size:15px;line-height:1.6;color:#FFFFFF;">
                Warm regards,<br />
                <span style="color:#F25E26;font-weight:600;">The Flash Team</span>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 32px 20px 32px;border-top:1px solid #222222;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.5;color:#737373;text-align:center;">
              Flash Digital CRM · Onboarding welcome
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

/**
 * CST Welcome Email via EmailJS.
 * Template vars (match these in the EmailJS dashboard):
 *   {{to_email}} · {{client_name}} · {{business_name}}
 *
 * Uses VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, VITE_EMAILJS_PUBLIC_KEY.
 * Throws when keys are missing or emailjs.send fails — caller must NOT mark
 * welcomeEmail.sent unless this resolves successfully.
 */
export const sendOnboardingWelcomeEmail = async ({
  to_email = '',
  client_name = '',
  business_name = '',
} = {}) => {
  const { serviceId, templateId, publicKey } = getEmailJsConfig();

  if (!serviceId || !templateId || !publicKey) {
    throw new Error(
      'EmailJS is not configured. Set VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, and VITE_EMAILJS_PUBLIC_KEY.'
    );
  }

  const templateParams = {
    to_email: String(to_email || '').trim(),
    client_name: String(client_name || '').trim(),
    business_name: String(business_name || '').trim(),
  };

  if (!templateParams.to_email) {
    throw new Error('Recipient email is required.');
  }

  try {
    const result = await emailjs.send(serviceId, templateId, templateParams, {
      publicKey,
    });
    return { ok: true, result, templateParams };
  } catch (err) {
    const detail =
      (typeof err?.text === 'string' && err.text) ||
      (typeof err?.message === 'string' && err.message) ||
      'EmailJS send failed';
    throw new Error(detail);
  }
};

/**
 * Initial retention alert time from closedAt.
 * With an active multi-month contract: closedAt + contractMonths.
 * Otherwise: closedAt + 30 days (PKT wall-clock; PKT has no DST).
 * @param {string|Date} closedAt
 * @param {object|number} [leadOrMonths] lead with contract* fields, or months number
 */
export const retentionAlertAtFromClosedAt = (closedAt, leadOrMonths) => {
  if (!closedAt) return null;
  const closed = new Date(closedAt);
  if (Number.isNaN(closed.getTime())) return null;

  let months = null;
  if (typeof leadOrMonths === 'number') {
    months =
      Number.isFinite(leadOrMonths) && leadOrMonths >= 1
        ? Math.floor(leadOrMonths)
        : null;
  } else if (leadOrMonths && typeof leadOrMonths === 'object') {
    if (
      leadOrMonths.contractEnabled &&
      Number(leadOrMonths.contractMonths) >= 1
    ) {
      months = Math.floor(Number(leadOrMonths.contractMonths));
    }
  }

  if (months) {
    const next = new Date(closed.getTime());
    const day = next.getUTCDate();
    next.setUTCMonth(next.getUTCMonth() + months);
    if (next.getUTCDate() < day) next.setUTCDate(0);
    return next;
  }

  return new Date(closed.getTime() + 30 * 24 * 60 * 60 * 1000);
};
