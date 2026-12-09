// Chemin : src/controllers/auth.controller.js
// Connexion de l'administration en deux étapes :
// 1) e-mail + mot de passe  →  2) code à 6 chiffres reçu par e-mail.
import { z } from 'zod';
import { Admin } from '../models/Admin.js';
import { LoginCode } from '../models/LoginCode.js';
import { generateCode, hashCode, safeEqual, randomId } from '../utils/codes.js';
import bcrypt from 'bcryptjs';
import { sendMail, layout } from '../utils/mailer.js';
import { audit } from '../utils/audit.js';
import { issueSession, clearSession } from '../middleware/auth.js';
import { permissionsFor, ROLE_LABELS } from '../config/roles.js';
import { badRequest, tooMany, unauthorized } from '../utils/HttpError.js';
import { email, password, code6 } from '../validators/common.js';

const CODE_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;
const GENERIC_LOGIN_ERROR = 'E-mail ou mot de passe incorrect.';
// Empreinte factice : le temps de réponse reste le même si le compte n'existe pas
const DUMMY_HASH = bcrypt.hashSync('balorwax-compte-inexistant', 12);

export const loginSchema = z.object({ email, password: z.string().min(1, 'Le mot de passe est obligatoire.').max(128) });
export const verifySchema = z.object({ challengeId: z.string().trim().min(10).max(100), code: code6 });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ email, code: code6, newPassword: password });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Le mot de passe actuel est obligatoire.').max(128),
  newPassword: password,
});

function maskEmail(value) {
  const [user, domain] = value.split('@');
  const visible = user.slice(0, 2);
  return `${visible}${'•'.repeat(Math.max(user.length - 2, 3))}@${domain}`;
}

async function createAndSendCode(admin, purpose) {
  await LoginCode.deleteMany({ admin: admin._id, purpose });
  const code = generateCode();
  const challengeId = randomId();
  await LoginCode.create({
    challengeId,
    admin: admin._id,
    purpose,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000),
  });

  const isLogin = purpose === 'login';
  const title = isLogin ? 'Votre code de connexion' : 'Réinitialisation de votre mot de passe';
  const intro = isLogin
    ? 'Pour terminer votre connexion à l’administration BALOR WAX, saisissez le code ci-dessous.'
    : 'Une demande de réinitialisation du mot de passe a été faite pour votre compte. Saisissez le code ci-dessous pour choisir un nouveau mot de passe.';
  const body = `<div style="font-size:34px;letter-spacing:10px;font-weight:bold;text-align:center;padding:14px 0;color:#1E2A5A">${code}</div>
<p style="margin:12px 0 0">Ce code est valable ${CODE_MINUTES} minutes et ne peut servir qu’une seule fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre compte reste protégé.</p>`;

  await sendMail({
    to: admin.email,
    subject: `${code} — ${title} BALOR WAX`,
    html: layout({ title, intro, body }),
    text: `${title}\n\nCode : ${code}\nValable ${CODE_MINUTES} minutes.`,
  });
  return challengeId;
}

async function consumeCode(doc, code) {
  if (!doc || doc.expiresAt < new Date()) throw badRequest('Ce code a expiré. Veuillez en demander un nouveau.');
  if (doc.attempts >= MAX_CODE_ATTEMPTS) {
    await doc.deleteOne();
    throw tooMany('Trop de codes erronés. Veuillez recommencer la procédure.');
  }
  if (!safeEqual(doc.codeHash, hashCode(code))) {
    doc.attempts += 1;
    await doc.save();
    const left = MAX_CODE_ATTEMPTS - doc.attempts;
    throw badRequest(left > 0 ? `Code incorrect. Il vous reste ${left} essai(s).` : 'Code incorrect.');
  }
  await doc.deleteOne();
}

function sessionPayload(admin, token) {
  return {
    admin: admin.toPublic(),
    roleLabel: ROLE_LABELS[admin.role],
    permissions: permissionsFor(admin.role),
    token,
  };
}

// Étape 1 : e-mail + mot de passe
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

  const challengeId = await createAndSendCode(admin, 'login');
  res.json({ step: 'code', challengeId, emailHint: maskEmail(admin.email), expiresInMinutes: CODE_MINUTES });
}

// Étape 2 : code reçu par e-mail
export async function verify(req, res) {
  const { challengeId, code } = req.body;
  const doc = await LoginCode.findOne({ challengeId, purpose: 'login' });
  await consumeCode(doc, code);

  const admin = await Admin.findById(doc.admin);
  if (!admin || !admin.active) throw unauthorized(GENERIC_LOGIN_ERROR);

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

// Mot de passe oublié / première connexion : réponse identique que le compte existe ou non
export async function forgot(req, res) {
  const admin = await Admin.findOne({ email: req.body.email });
  if (admin && admin.active) {
    await createAndSendCode(admin, 'reset');
    await audit(req, 'reinitialisation_demandee', { target: admin.email, details: { email: admin.email } });
  }
  res.json({
    message: 'Si un compte correspond à cette adresse, un code vient d’y être envoyé. Il est valable 10 minutes.',
  });
}

export async function reset(req, res) {
  const { email: mail, code, newPassword } = req.body;
  const admin = await Admin.findOne({ email: mail }).select('+passwordHash +failedLogins +lockedUntil');
  if (!admin || !admin.active) throw badRequest('Ce code a expiré. Veuillez en demander un nouveau.');

  const doc = await LoginCode.findOne({ admin: admin._id, purpose: 'reset' });
  await consumeCode(doc, code);

  await admin.setPassword(newPassword);
  admin.mustChangePassword = false;
  admin.failedLogins = 0;
  admin.lockedUntil = null;
  await admin.save();

  req.admin = admin;
  await audit(req, 'mot_de_passe_reinitialise', { target: admin.email });
  res.json({ message: 'Votre mot de passe a été enregistré. Vous pouvez maintenant vous connecter.' });
}

