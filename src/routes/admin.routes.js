// Chemin : src/routes/admin.routes.js
// Routes protégées de l'administration : /api/admin/…
// Les lots suivants (catalogue, commandes, contenus…) s'ajoutent ici.
import { Router } from 'express';
import { requireAdminHeader } from '../middleware/security.js';
import { requireAuth, requirePasswordChanged, requirePermission } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { objectId } from '../validators/common.js';
import { badRequest } from '../utils/HttpError.js';
import * as settings from '../controllers/settings.controller.js';
import * as admins from '../controllers/admins.controller.js';
import * as auditCtrl from '../controllers/audit.controller.js';

const router = Router();

// En-tête anti-CSRF, session valide et mot de passe provisoire remplacé
router.use(requireAdminHeader, requireAuth, requirePasswordChanged);

// Contrôle des identifiants passés dans l'adresse
router.param('id', (req, _res, next, id) => {
  if (!objectId.safeParse(id).success) return next(badRequest('Identifiant invalide.'));
  next();
});

// Réglages (la permission est vérifiée section par section)
router.get('/settings', settings.getAdminSettings);
router.put('/settings/:section', settings.updateSection);

// Comptes et rôles
router.get('/admins', requirePermission('admins'), admins.listAdmins);
router.post('/admins', requirePermission('admins'), validateBody(admins.createAdminSchema), admins.createAdmin);
router.patch('/admins/:id', requirePermission('admins'), validateBody(admins.updateAdminSchema), admins.updateAdmin);
router.post('/admins/:id/invitation', requirePermission('admins'), admins.resendInvitation);
router.delete('/admins/:id', requirePermission('admins'), admins.deleteAdmin);

// Journal des actions
router.get('/audit', requirePermission('audit'), validateQuery(auditCtrl.auditQuerySchema), auditCtrl.listAudit);

export default router;
