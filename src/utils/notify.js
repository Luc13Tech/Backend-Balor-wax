// Chemin : src/utils/notify.js
// Alertes e-mail à l'administratrice (nouvelle demande, nouveau message).
// Adresse : celle saisie dans l'administration, sinon NOTIFY_EMAIL. Sans adresse, rien n'est envoyé.
// Un échec d'envoi ne bloque jamais l'enregistrement de la demande.
import { env } from '../config/env.js';
import { Settings } from '../models/Settings.js';
import { sendMail, layout, escapeHtml } from './mailer.js';
import { money } from './format.js';

async function recipient() {
  const settings = await Settings.getMain();
  return settings.order.notificationEmail || env.notifyEmail || '';
}

function adminLink(path) {
  return env.adminUrl ? `<p style="margin:16px 0 0"><a href="${escapeHtml(env.adminUrl + path)}" style="color:#1E2A5A">Ouvrir dans l’administration</a></p>` : '';
}

export async function notifyNewOrder(order, currency) {
  try {
    const to = await recipient();
    if (!to) return;
    const lines = order.items
      .map((i) => `<li>${i.quantity} × ${escapeHtml(i.name)}${i.variantLabel ? ` (${escapeHtml(i.variantLabel)})` : ''}</li>`)
      .join('');
    await sendMail({
      to,
      subject: `Nouvelle demande ${order.ref}${order.type === 'personnalisee' ? ' (personnalisée)' : ''}`,
      html: layout({
        title: `Nouvelle demande ${order.ref}`,
        intro: `<b>${escapeHtml(order.customer.fullName)}</b> — ${escapeHtml(order.customer.phone)}<br>${escapeHtml(order.address.city)}, ${escapeHtml(order.address.district)}`,
        body: `<ul style="padding-left:18px;margin:0 0 10px">${lines}</ul><p>Total des produits : <b>${money(order.itemsTotal, currency)}</b>${order.hasPriceOnRequest ? ' (hors articles sur demande)' : ''}</p>${
          order.customRequest?.description ? `<p><b>Demande personnalisée :</b> ${escapeHtml(order.customRequest.description)}</p>` : ''
        }${adminLink(`/commandes/${order._id}`)}`,
      }),
      text: `Nouvelle demande ${order.ref} — ${order.customer.fullName} (${order.customer.phone})`,
    });
  } catch (err) {
    console.error('[BALOR WAX] Alerte commande non envoyée :', err.message);
  }
}

export async function notifyNewMessage(msg, typeLabel) {
  try {
    const to = await recipient();
    if (!to) return;
    await sendMail({
      to,
      subject: `${typeLabel} — ${msg.name}`,
      html: layout({
        title: typeLabel,
        intro: `<b>${escapeHtml(msg.name)}</b> ${escapeHtml([msg.phone, msg.email].filter(Boolean).join(' · '))}`,
        body: `<p style="white-space:pre-line">${escapeHtml(msg.message)}</p>${adminLink('/messages')}`,
      }),
      text: `${typeLabel} de ${msg.name} : ${msg.message}`,
    });
  } catch (err) {
    console.error('[BALOR WAX] Alerte message non envoyée :', err.message);
  }
}
