// Chemin : src/middleware/security.js
// Nettoyage des données reçues et contrôle anti-CSRF de l'administration.
import { forbidden } from '../utils/HttpError.js';

// Retire récursivement les clés dangereuses pour MongoDB ($… et clés pointées)
function clean(value, depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete value[key];
    } else {
      value[key] = clean(value[key], depth + 1);
    }
  }
  return value;
}

export function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object') req.body = clean(req.body);
  next();
}

// Les requêtes de modification de l'administration doivent porter cet en-tête.
// Un site tiers ne peut pas l'ajouter sans autorisation CORS : protection CSRF.
export const ADMIN_HEADER = 'x-balor-admin';

export function requireAdminHeader(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get(ADMIN_HEADER) !== '1') return next(forbidden('Requête refusée.'));
  next();
}
