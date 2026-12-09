// Chemin : src/middleware/validate.js
// Validation des données reçues avec Zod. Les données validées remplacent
// req.body (les champs inconnus sont écartés).
import { badRequest } from '../utils/HttpError.js';

function format(error) {
  return error.issues.map((i) => ({ champ: i.path.join('.') || '(racine)', message: i.message }));
}

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) return next(badRequest('Certaines informations sont invalides.', format(result.error)));
    req.body = result.data;
    next();
  };
}

// Express 5 : req.query est en lecture seule, le résultat va dans req.validQuery
export function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) return next(badRequest('Paramètres de recherche invalides.', format(result.error)));
    req.validQuery = result.data;
    next();
  };
}
