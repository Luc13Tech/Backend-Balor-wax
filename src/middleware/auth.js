// Chemin : src/middleware/auth.js
// Sessions de l'administration : jeton signé dans un cookie httpOnly
// (ou en-tête Authorization en secours), vérifié à chaque requête.
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Admin } from '../models/Admin.js';
import { can, permissionsFor } from '../config/roles.js';
import { unauthorized, forbidden } from '../utils/HttpError.js';

export const COOKIE_NAME = 'bw_admin';
const SESSION_HOURS = 8;

export function issueSession(res, admin) {
  const token = jwt.sign({ sub: String(admin._id), v: admin.tokenVersion }, env.jwtSecret, {
    expiresIn: `${SESSION_HOURS}h`,
    issuer: 'balorwax-api',
    audience: 'balorwax-admin',
  });
  res.cookie(COOKIE_NAME, token, cookieOptions(SESSION_HOURS * 3600 * 1000));
  return token;
}

export function clearSession(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions(0));
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    domain: env.cookieDomain,
    path: '/',
    maxAge,
  };
}

function readToken(req) {
  const fromCookie = req.cookies?.[COOKIE_NAME];
  if (fromCookie) return fromCookie;
  const header = req.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

export async function requireAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) return next(unauthorized());

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { issuer: 'balorwax-api', audience: 'balorwax-admin' });
  } catch {
    return next(unauthorized('Session expirée. Veuillez vous reconnecter.'));
  }

  const admin = await Admin.findById(payload.sub);
  if (!admin || !admin.active || admin.tokenVersion !== payload.v) {
    return next(unauthorized('Session expirée. Veuillez vous reconnecter.'));
  }
  req.admin = admin;
  req.permissions = permissionsFor(admin.role);
  next();
}

// Tant que le mot de passe provisoire n'est pas changé, seules les routes
// de compte (profil, changement de mot de passe, déconnexion) sont ouvertes.
export function requirePasswordChanged(req, _res, next) {
  if (req.admin?.mustChangePassword) {
    return next(forbidden('Veuillez d’abord remplacer votre mot de passe provisoire.'));
  }
  next();
}

export function requirePermission(...perms) {
  return (req, _res, next) => {
    if (!req.admin) return next(unauthorized());
    const ok = perms.some((p) => can(req.admin.role, p));
    if (!ok) return next(forbidden('Votre rôle ne permet pas cette action.'));
    next();
  };
}
