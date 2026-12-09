// Chemin : src/seed/bootstrap.js
// Préparation au démarrage : réglages par défaut, pages prévues et premier super-administrateur.
// Ne modifie jamais un compte ou un réglage déjà existant.
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Settings } from '../models/Settings.js';
import { Admin } from '../models/Admin.js';
import { ROLES } from '../config/roles.js';
import { seedPages } from './pages.js';

export async function bootstrap() {
  await Settings.getMain();
  await seedPages();

  if (!env.superadminEmail) {
    const count = await Admin.countDocuments();
    if (count === 0) {
      console.warn('[BALOR WAX] Aucun administrateur : renseignez SUPERADMIN_EMAIL sur Render puis redémarrez le service.');
    }
    return;
  }

  const existing = await Admin.findOne({ email: env.superadminEmail });
  if (existing) return;

  const admin = new Admin({ email: env.superadminEmail, name: 'Super-administrateur', role: ROLES.SUPERADMIN });
  const initial = env.superadminInitialPassword;

  if (initial && initial.length >= 10) {
    await admin.setPassword(initial);
    admin.mustChangePassword = true;
    console.log(`[BALOR WAX] Super-administrateur créé : ${env.superadminEmail} (mot de passe provisoire à changer à la première connexion).`);
  } else {
    // Sans mot de passe provisoire valable : activation par « Première connexion / mot de passe oublié »
    await admin.setPassword(crypto.randomBytes(32).toString('hex'));
    admin.mustChangePassword = false;
    console.log(`[BALOR WAX] Super-administrateur créé : ${env.superadminEmail}. Activez-le avec « Première connexion / mot de passe oublié ».`);
  }
  await admin.save();
}
