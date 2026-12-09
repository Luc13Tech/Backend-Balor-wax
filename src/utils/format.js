// Chemin : src/utils/format.js
// Mise en forme : montants, téléphones, liens WhatsApp et messages types.

// 15000 → « 15 000 FCFA » (espaces simples, lisibles partout, y compris dans WhatsApp)
export function money(value, currency = 'FCFA') {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'à confirmer';
  const n = Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${n} ${currency}`;
}

export const digits = (v) => String(v || '').replace(/\D/g, '');

// Clé de comparaison : les 8 derniers chiffres (avec ou sans indicatif +229)
export const phoneKey = (v) => digits(v).slice(-8);

// Lien WhatsApp universel (application ou WhatsApp Web)
export function waLink(number, text) {
  const n = digits(number);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// Remplace {variable} par sa valeur ; les variables inconnues ou vides disparaissent proprement
export function renderTemplate(template, vars) {
  return String(template || '')
    .replace(/\{([a-z_]+)\}/g, (_, key) => (vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : ''))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatAddress(a = {}, instructions = '') {
  const main = [a.street, a.district, a.city].filter(Boolean).join(', ');
  const extra = [a.details, instructions].filter(Boolean).join(' — ');
  return extra ? `${main} (${extra})` : main;
}

export function formatItems(items, currency) {
  return items
    .map((i) => {
      const variant = i.variantLabel ? ` (${i.variantLabel})` : '';
      const price = typeof i.unitPrice === 'number' ? `${money(i.unitPrice, currency)} l’unité` : 'prix sur demande';
      return `• ${i.quantity} × ${i.name}${variant} — ${price}`;
    })
    .join('\n');
}
