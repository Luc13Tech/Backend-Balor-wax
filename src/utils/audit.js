// Chemin : src/utils/audit.js
// Enregistre une action de l'administration dans le journal.
// Ne bloque jamais l'action principale en cas d'échec d'écriture.
import { AuditLog } from '../models/AuditLog.js';

export async function audit(req, action, { target = '', details = {} } = {}) {
  try {
    await AuditLog.create({
      admin: req.admin?._id,
      adminEmail: req.admin?.email || details.email || '',
      action,
      target: String(target).slice(0, 200),
      details,
      ip: req.ip,
    });
  } catch (err) {
    console.error('[BALOR WAX] Journal non enregistré :', err.message);
  }
}
