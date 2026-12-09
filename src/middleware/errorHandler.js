// Chemin : src/middleware/errorHandler.js
// Réponses d'erreur uniformes, sans divulguer les détails techniques.
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Ressource introuvable.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  // Corps JSON mal formé
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Données reçues illisibles.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Données envoyées trop volumineuses.' });
  }
  // Doublon MongoDB (index unique)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'champ';
    return res.status(409).json({ error: `Cette valeur est déjà utilisée (${field}).` });
  }
  // Identifiant MongoDB invalide
  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({ champ: e.path, message: e.message }));
    return res.status(400).json({ error: 'Certaines informations sont invalides.', details });
  }

  const status = Number(err.status) || 500;
  if (status >= 500) {
    console.error('[BALOR WAX] Erreur serveur :', err);
  }
  const body = { error: status >= 500 ? 'Une erreur est survenue. Veuillez réessayer.' : err.message };
  if (err.details) body.details = err.details;
  if (!env.isProd && status >= 500) body.debug = err.message;
  res.status(status).json(body);
}
