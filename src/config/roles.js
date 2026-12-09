// Chemin : src/config/roles.js
// Rôles d'accès à l'administration et permissions associées.

export const ROLES = Object.freeze({
  SUPERADMIN: 'superadmin',
  GESTIONNAIRE: 'gestionnaire',
  EDITEUR: 'editeur',
});

export const ROLE_LABELS = Object.freeze({
  superadmin: 'Super-administrateur',
  gestionnaire: 'Gestionnaire',
  editeur: 'Éditeur',
});

// Liste complète des permissions de l'administration
export const PERMISSIONS = Object.freeze([
  'dashboard',        // tableau de bord et statistiques
  'orders',           // commandes
  'catalog',          // produits, catégories, collections
  'stock',            // quantités en stock
  'content',          // textes, pages, sections de l'accueil
  'media',            // photos et vidéos
  'delivery',         // zones, frais et délais de livraison
  'payment_settings', // numéro WhatsApp, numéro de dépôt, paiement en ligne
  'seo',              // référencement
  'messages',         // messages et demandes de personnalisation
  'settings',         // identité, coordonnées, réseaux sociaux
  'admins',           // comptes et rôles
  'audit',            // journal des actions
]);

const ROLE_PERMISSIONS = Object.freeze({
  superadmin: PERMISSIONS,
  gestionnaire: ['dashboard', 'orders', 'catalog', 'stock', 'media', 'delivery', 'messages'],
  editeur: ['dashboard', 'content', 'media', 'seo'],
});

export function permissionsFor(role) {
  return ROLE_PERMISSIONS[role] || [];
}

export function can(role, permission) {
  return permissionsFor(role).includes(permission);
}
