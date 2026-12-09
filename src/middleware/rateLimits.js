// Chemin : src/middleware/rateLimits.js
// Limitation du nombre de requêtes par adresse IP.
import rateLimit from 'express-rate-limit';

const message = (text) => ({ error: text });

// Ensemble de l'API
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Trop de requêtes. Veuillez patienter quelques minutes.'),
});

// Connexion, codes et mot de passe oublié
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Trop de tentatives de connexion. Réessayez dans 15 minutes.'),
});

// Formulaires publics (commande, contact, personnalisation, envoi d'images)
export const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Trop d’envois depuis cette connexion. Réessayez un peu plus tard.'),
});

// Suivi de commande (référence + téléphone) : limite les essais au hasard
export const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Trop de recherches. Réessayez dans quelques minutes.'),
});
