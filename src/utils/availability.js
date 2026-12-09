// Chemin : src/utils/availability.js
// Calcul automatique de la disponibilité affichée sur le site,
// à partir du stock saisi dans l'administration.

export const AVAILABILITY = Object.freeze({
  DISPONIBLE: 'disponible',
  STOCK_FAIBLE: 'stock_faible',
  SUR_COMMANDE: 'sur_commande',
  EPUISE: 'epuise',
});

export const AVAILABILITY_LABELS = Object.freeze({
  disponible: 'Disponible',
  stock_faible: 'Stock faible',
  sur_commande: 'Sur commande',
  epuise: 'Épuisé',
});

// Peut-on commander ? (« Épuisé » est le seul état bloquant)
export const isOrderable = (status) => status !== AVAILABILITY.EPUISE;

/**
 * @param {number} stock  quantité en stock
 * @param {object} rules  { madeToOrder, trackStock, outOfStock: 'epuise'|'sur_commande', lowStockThreshold }
 */
export function statusFor(stock, rules) {
  if (rules.madeToOrder) return AVAILABILITY.SUR_COMMANDE;
  if (!rules.trackStock) return AVAILABILITY.DISPONIBLE;
  const qty = Math.max(0, Number(stock) || 0);
  if (qty === 0) return rules.outOfStock === 'sur_commande' ? AVAILABILITY.SUR_COMMANDE : AVAILABILITY.EPUISE;
  if (qty <= (rules.lowStockThreshold ?? 3)) return AVAILABILITY.STOCK_FAIBLE;
  return AVAILABILITY.DISPONIBLE;
}

// État global d'un produit à variantes : le meilleur état disponible l'emporte
const RANK = { disponible: 3, stock_faible: 2, sur_commande: 1, epuise: 0 };
export function bestStatus(statuses) {
  if (!statuses.length) return AVAILABILITY.EPUISE;
  return statuses.reduce((best, s) => (RANK[s] > RANK[best] ? s : best), statuses[0]);
}
