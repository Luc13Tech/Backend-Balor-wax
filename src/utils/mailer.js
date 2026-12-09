// Chemin : src/utils/mailer.js
// Envoi des e-mails transactionnels par l'API Brevo (aucune dépendance externe).
import { env } from '../config/env.js';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Gabarit commun : sobre, Times New Roman, couleurs de la plateforme
export function layout({ title, intro, body = '', footer = '' }) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#F5EFE6;font-family:'Times New Roman',Times,serif;color:#1F1B18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE6;padding:32px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:10px;overflow:hidden">
<tr><td style="background:#1E2A5A;padding:22px 28px;text-align:center;color:#FFFFFF;font-size:24px;letter-spacing:6px">BALOR<div style="font-size:11px;letter-spacing:8px;margin-top:4px">WAX</div></td></tr>
<tr><td style="padding:30px 28px 10px;font-size:20px;font-weight:bold">${escapeHtml(title)}</td></tr>
<tr><td style="padding:0 28px 18px;font-size:16px;line-height:1.6">${intro}</td></tr>
${body ? `<tr><td style="padding:0 28px 24px;font-size:16px;line-height:1.6">${body}</td></tr>` : ''}
<tr><td style="padding:18px 28px;border-top:1px solid #EDE4D6;font-size:13px;color:#6B635C;line-height:1.5">${footer || 'Message automatique de la plateforme BALOR WAX. Merci de ne pas y répondre.'}</td></tr>
</table></td></tr></table></body></html>`;
}

export { escapeHtml };

export async function sendMail({ to, subject, html, text }) {
  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (recipients.length === 0) return { skipped: true };

  if (!env.brevoApiKey || !env.mailFromEmail) {
    if (!env.isProd) {
      console.warn(`[BALOR WAX] E-mail non envoyé (Brevo non configuré) — ${subject}\n${text || ''}`);
      return { skipped: true };
    }
    throw new Error("L'envoi d'e-mails n'est pas configuré (BREVO_API_KEY / MAIL_FROM_EMAIL).");
  }

  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: {
      'api-key': env.brevoApiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { email: env.mailFromEmail, name: env.mailFromName },
      to: recipients.map((email) => ({ email })),
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error(`[BALOR WAX] Échec Brevo (${res.status}) : ${detail.slice(0, 300)}`);
    throw new Error("L'e-mail n'a pas pu être envoyé.");
  }
  return { sent: true };
}
