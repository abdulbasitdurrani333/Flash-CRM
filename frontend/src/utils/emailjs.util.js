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
 * CST Welcome Email via EmailJS.
 * Template vars (match these in the EmailJS dashboard):
 *   {{to_email}} · {{client_name}} · {{business_name}}
 *
 * Uses VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, VITE_EMAILJS_PUBLIC_KEY.
 * Throws if configured and the send fails; returns { skipped: true } when keys
 * are missing (caller still marks welcomeEmail.sent in MongoDB).
 */
export const sendOnboardingWelcomeEmail = async ({
  to_email = '',
  client_name = '',
  business_name = '',
} = {}) => {
  const { serviceId, templateId, publicKey } = getEmailJsConfig();

  if (!serviceId || !templateId || !publicKey) {
    return { skipped: true, reason: 'EmailJS not configured' };
  }

  const templateParams = {
    to_email: String(to_email || '').trim(),
    client_name: String(client_name || '').trim(),
    business_name: String(business_name || '').trim(),
  };

  const result = await emailjs.send(serviceId, templateId, templateParams, {
    publicKey,
  });
  return { skipped: false, result, templateParams };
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
