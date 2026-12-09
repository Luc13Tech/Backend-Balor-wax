// Chemin : src/controllers/admins.controller.js
// Gestion des comptes de l'administration (réservée au super-administrateur).
// Le super-administrateur crée chaque compte avec un mot de passe provisoire,
// qu'il transmet lui-même ; la personne le remplace à sa première connexion.
// En cas d'oubli, il fixe un nouveau mot de passe provisoire.
import { z } from 'zod';
import mongoose from 'mongoose';
import { Admin } from '../models/Admin.js';
import { ROLES, ROLE_LABELS } from '../config/roles.js';
import { audit } from '../utils/audit.js';
import { badRequest, notFound, conflict } from '../utils/HttpError.js';
import { email, text, password } from '../validators/common.js';

const role = z.enum([ROLES.SUPERADMIN, ROLES.GESTIONNAIRE, ROLES.EDITEUR], {
  errorMap: () => ({ message: 'Rôle invalide.' }),
});

export const createAdminSchema = z.object({
  email,
  name: text(120, 'Le nom').default(''),
  role,
  password,
});

export const resetPasswordSchema = z.object({ password });

export const updateAdminSchema = z
  .object({
    name: text(120, 'Le nom').optional(),
    role: role.optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification fournie.');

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

  const { password: provisional, ...fields } = req.body;
  const admin = new Admin({ ...fields, mustChangePassword: true });
  await admin.setPassword(provisional);
  await admin.save();

  await audit(req, 'compte_cree', { target: admin.email, details: { role: admin.role } });
  res.status(201).json({ item: admin.toPublic() });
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

// Mot de passe oublié : nouveau mot de passe provisoire, à remplacer à la connexion suivante
export async function resetPassword(req, res) {
  const admin = await Admin.findById(req.params.id).select('+passwordHash +failedLogins +lockedUntil');
  if (!admin) throw notFound('Compte introuvable.');
  await admin.setPassword(req.body.password); // ferme aussi les sessions ouvertes
  admin.mustChangePassword = true;
  admin.failedLogins = 0;
  admin.lockedUntil = null;
  await admin.save();
  await audit(req, 'mot_de_passe_reinitialise', { target: admin.email });
  res.json({ item: admin.toPublic() });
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
