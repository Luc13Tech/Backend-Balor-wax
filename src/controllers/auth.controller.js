// Chemin : src/controllers/auth.controller.js
// Connexion de l'administration : adresse e-mail et mot de passe, sans code par e-mail.
// Un mot de passe provisoire (premier compte, nouveau compte, réinitialisation par le
// super-administrateur) doit être remplacé à la première connexion.
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { Admin } from '../models/Admin.js';
import { audit } from '../utils/audit.js';
import { issueSession, clearSession } from '../middleware/auth.js';
import { permissionsFor, ROLE_LABELS } from '../config/roles.js';
import { badRequest, tooMany, unauthorized } from '../utils/HttpError.js';
import { email, password } from '../validators/common.js';

const GENERIC_LOGIN_ERROR = 'E-mail ou mot de passe incorrect.';
// Empreinte factice : le temps de réponse reste le même si le compte n'existe pas
const DUMMY_HASH = bcrypt.hashSync('balorwax-compte-inexistant', 12);

export const loginSchema = z.object({ email, password: z.string().min(1, 'Le mot de passe est obligatoire.').max(128) });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Le mot de passe actuel est obligatoire.').max(128),
  newPassword: password,
});

function sessionPayload(admin, token) {
  return {
    admin: admin.toPublic(),
    roleLabel: ROLE_LABELS[admin.role],
    permissions: permissionsFor(admin.role),
    token,
  };
}

export async function login(req, res) {
  const { email: mail, password: pass } = req.body;
  const admin = await Admin.findOne({ email: mail }).select('+passwordHash +failedLogins +lockedUntil');

  if (!admin || !admin.active) {
    await bcrypt.compare(pass, DUMMY_HASH);
    throw unauthorized(GENERIC_LOGIN_ERROR);
  }
  if (admin.isLocked()) throw tooMany('Compte temporairement bloqué après plusieurs essais. Réessayez dans 15 minutes.');

  const ok = await admin.checkPassword(pass);
  if (!ok) {
    await admin.registerFailure();
    await audit(req, 'connexion_echec', { target: mail, details: { email: mail } });
    throw unauthorized(GENERIC_LOGIN_ERROR);
  }
  await admin.registerSuccess();

  admin.lastLoginAt = new Date();
  await admin.save();
  const token = issueSession(res, admin);
  req.admin = admin;
  await audit(req, 'connexion', { target: admin.email });
  res.json(sessionPayload(admin, token));
}

export async function me(req, res) {
  res.json(sessionPayload(req.admin));
}

export async function logout(req, res) {
  clearSession(res);
  if (req.admin) await audit(req, 'deconnexion', { target: req.admin.email });
  res.json({ ok: true });
}

export async function changePassword(req, res) {
  const admin = await Admin.findById(req.admin._id).select('+passwordHash');
  const ok = await admin.checkPassword(req.body.currentPassword);
  if (!ok) throw badRequest('Le mot de passe actuel est incorrect.');
  if (req.body.currentPassword === req.body.newPassword) {
    throw badRequest('Le nouveau mot de passe doit être différent de l’actuel.');
  }
  await admin.setPassword(req.body.newPassword);
  admin.mustChangePassword = false;
  await admin.save();

  const token = issueSession(res, admin); // les autres sessions sont fermées
  await audit(req, 'mot_de_passe_modifie', { target: admin.email });
  res.json({ message: 'Mot de passe modifié.', ...sessionPayload(admin, token) });
}
