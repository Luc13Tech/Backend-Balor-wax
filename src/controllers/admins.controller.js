// Chemin : src/controllers/admins.controller.js
// Gestion des comptes de l'administration (réservée au super-administrateur).
// Un nouveau compte reçoit une invitation : la personne choisit elle-même
// son mot de passe via « Première connexion / mot de passe oublié ».
import { z } from 'zod';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Admin } from '../models/Admin.js';
import { ROLES, ROLE_LABELS } from '../config/roles.js';
import { env } from '../config/env.js';
import { sendMail, layout, escapeHtml } from '../utils/mailer.js';
import { audit } from '../utils/audit.js';
import { badRequest, notFound, conflict } from '../utils/HttpError.js';
import { email, text } from '../validators/common.js';

const role = z.enum([ROLES.SUPERADMIN, ROLES.GESTIONNAIRE, ROLES.EDITEUR], {
  errorMap: () => ({ message: 'Rôle invalide.' }),
});

export const createAdminSchema = z.object({
  email,
  name: text(120, 'Le nom').default(''),
  role,
});

export const updateAdminSchema = z
  .object({
    name: text(120, 'Le nom').optional(),
    role: role.optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification fournie.');

async function sendInvitation(admin) {
  const link = env.adminUrl
    ? `<p style="margin:16px 0"><a href="${escapeHtml(env.adminUrl)}" style="display:inline-block;background:#C98A2B;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:6px">Ouvrir l’administration</a></p>`
    : '';
  await sendMail({
    to: admin.email,
    subject: 'Votre accès à l’administration BALOR WAX',
    html: layout({
      title: 'Votre accès à l’administration',
      intro: `Bonjour${admin.name ? ` ${escapeHtml(admin.name)}` : ''}, un compte <b>${escapeHtml(ROLE_LABELS[admin.role])}</b> vient d’être créé pour vous sur l’administration de la plateforme BALOR WAX.`,
      body: `<p>Pour activer votre accès, ouvrez la page de connexion, choisissez <b>« Première connexion / mot de passe oublié »</b> et saisissez cette adresse e-mail. Vous recevrez un code pour définir votre mot de passe.</p>${link}`,
    }),
    text: `Un compte ${ROLE_LABELS[admin.role]} a été créé pour vous sur l'administration BALOR WAX. Utilisez « Première connexion / mot de passe oublié » avec cette adresse pour définir votre mot de passe.${env.adminUrl ? `\n${env.adminUrl}` : ''}`,
  });
}

async function activeSuperadminCount(excludeId) {
  // mongoose.trusted : opérateur voulu, non neutralisé par sanitizeFilter
  return Admin.countDocuments({ role: ROLES.SUPERADMIN, active: true, _id: mongoose.trusted({ $ne: excludeId }) });
}

export async function listAdmins(_req, res) {
  const admins = await Admin.find().sort({ createdAt: 1 });
  res.json({ items: admins.map((a) => ({ ...a.toPublic(), roleLabel: ROLE_LABELS[a.role] })) });
}

export async function createAdmin(req, res) {
  const exists = await Admin.exists({ email: req.body.email });
  if (exists) throw conflict('Un compte existe déjà avec cette adresse e-mail.');

  const admin = new Admin({ ...req.body, mustChangePassword: false });
  // Mot de passe aléatoire inconnu : la personne définit le sien via le code e-mail
  await admin.setPassword(crypto.randomBytes(32).toString('hex'));
  await admin.save();

  let invitationSent = true;
  try {
    await sendInvitation(admin);
  } catch {
    invitationSent = false;
  }
  await audit(req, 'compte_cree', { target: admin.email, details: { role: admin.role } });
  res.status(201).json({ item: admin.toPublic(), invitationSent });
}

export async function updateAdmin(req, res) {
  const admin = await Admin.findById(req.params.id);
  if (!admin) throw notFound('Compte introuvable.');
  const self = String(admin._id) === String(req.admin._id);

  if (self && (req.body.role && req.body.role !== admin.role)) {
    throw badRequest('Vous ne pouvez pas modifier votre propre rôle.');
  }
  if (self && req.body.active === false) throw badRequest('Vous ne pouvez pas désactiver votre propre compte.');

  const losesSuperadmin =
    admin.role === ROLES.SUPERADMIN &&
    ((req.body.role && req.body.role !== ROLES.SUPERADMIN) || req.body.active === false);
  if (losesSuperadmin && (await activeSuperadminCount(admin._id)) === 0) {
    throw badRequest('Il doit toujours rester au moins un super-administrateur actif.');
  }

  const before = { role: admin.role, active: admin.active };
  if (req.body.name !== undefined) admin.name = req.body.name;
  if (req.body.role !== undefined) admin.role = req.body.role;
  if (req.body.active !== undefined) admin.active = req.body.active;
  // Changement de rôle ou désactivation : les sessions ouvertes sont fermées
  if (before.role !== admin.role || before.active !== admin.active) admin.tokenVersion += 1;
  await admin.save();

  await audit(req, 'compte_modifie', { target: admin.email, details: { avant: before, apres: { role: admin.role, active: admin.active } } });
  res.json({ item: admin.toPublic() });
}

export async function resendInvitation(req, res) {
  const admin = await Admin.findById(req.params.id);
  if (!admin) throw notFound('Compte introuvable.');
  await sendInvitation(admin);
  await audit(req, 'invitation_renvoyee', { target: admin.email });
  res.json({ message: 'Invitation envoyée.' });
}

export async function deleteAdmin(req, res) {
  const admin = await Admin.findById(req.params.id);
  if (!admin) throw notFound('Compte introuvable.');
  if (String(admin._id) === String(req.admin._id)) throw badRequest('Vous ne pouvez pas supprimer votre propre compte.');
  if (admin.role === ROLES.SUPERADMIN && admin.active && (await activeSuperadminCount(admin._id)) === 0) {
    throw badRequest('Il doit toujours rester au moins un super-administrateur actif.');
  }
  await admin.deleteOne();
  await audit(req, 'compte_supprime', { target: admin.email });
  res.json({ ok: true });
}
