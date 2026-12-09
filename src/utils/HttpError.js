// Chemin : src/utils/HttpError.js
// Erreur applicative avec code HTTP et message destiné à l'utilisateur.

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    if (details) this.details = details;
  }
}

export const badRequest = (msg = 'Requête invalide.', details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Authentification requise.') => new HttpError(401, msg);
export const forbidden = (msg = 'Accès non autorisé.') => new HttpError(403, msg);
export const notFound = (msg = 'Élément introuvable.') => new HttpError(404, msg);
export const conflict = (msg = 'Cet élément existe déjà.') => new HttpError(409, msg);
export const tooMany = (msg = 'Trop de tentatives. Veuillez réessayer plus tard.') => new HttpError(429, msg);
