// Chemin : src/seed/bootstrap.js
// Préparation au démarrage : réglages par défaut, pages prévues et premier super-administrateur.
// Le super-administrateur est créé avec SUPERADMIN_INITIAL_PASSWORD (provisoire, à changer à la
// première connexion). Pour récupérer l'accès en cas d'oubli, il suffit de mettre une NOUVELLE
// valeur dans SUPERADMIN_INITIAL_PASSWORD sur Render : elle est appliquée une seule fois au redémarrage.
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Settings } from '../models/Settings.js';
import { Admin } from '../models/Admin.js';
import { ROLES } from '../config/roles.js';
import { seedPages } from './pages.js';

function fingerprint(value) {
  return crypto.createHmac('sha256', env.jwtSecret).update(`superadmin:${env.superadminEmail}:${value}`).digest('hex');
}

export async function bootstrap() {
  await Settings.getMain();
  await seedPages();

  if (!env.superadminEmail) {
    if ((await Admin.countDocuments()) === 0) {
      console.warn('[BALOR WAX] Aucun administrateur : renseignez SUPERADMIN_EMAIL et SUPERADMIN_INITIAL_PASSWORD sur Render puis redémarrez le service.');
    }
    return;
  }

  const initial = env.superadminInitialPassword;
  const valid = initial && initial.length >= 10 && /[A-Za-zÀ-ÿ]/.test(initial) && /\d/.test(initial);
  if (initial && !valid) {
    console.warn('[BALOR WAX] SUPERADMIN_INITIAL_PASSWORD doit contenir au moins 10 caractères, dont une lettre et un chiffre.');
  }

  const existing = await Admin.findOne({ email: env.superadminEmail }).select('+bootstrapFingerprint +failedLogins +lockedUntil');

  if (!existing) {
    if (!valid) {
      console.warn(`[BALOR WAX] Super-administrateur non créé : renseignez SUPERADMIN_INITIAL_PASSWORD sur Render puis redémarrez.`);
      return;
    }
    const admin = new Admin({ email: env.superadminEmail, name: 'Super-administrateur', role: ROLES.SUPERADMIN, mustChangePassword: true });
    await admin.setPassword(initial);
    admin.bootstrapFingerprint = fingerprint(initial);
    await admin.save();
    console.log(`[BALOR WAX] Super-administrateur créé : ${env.superadminEmail} (mot de passe provisoire à changer à la première connexion).`);
    return;
  }

  // Nouvelle valeur saisie sur Render : réinitialisation unique du mot de passe du super-administrateur
  if (valid && existing.bootstrapFingerprint !== fingerprint(initial)) {
    await existing.setPassword(initial);
    existing.bootstrapFingerprint = fingerprint(initial);
    existing.mustChangePassword = true;
    existing.active = true;
    existing.role = ROLES.SUPERADMIN;
    existing.failedLogins = 0;
    existing.lockedUntil = null;
    await existing.save();
    console.log(`[BALOR WAX] Mot de passe provisoire du super-administrateur ${env.superadminEmail} appliqué (à changer à la connexion).`);
  }
}
