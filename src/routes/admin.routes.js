// Chemin : src/routes/admin.routes.js
// Routes protégées de l'administration : /api/admin/…
// Les lots suivants (commandes, contenus…) s'ajoutent ici.
import { Router } from 'express';
import { requireAdminHeader } from '../middleware/security.js';
import { requireAuth, requirePasswordChanged, requirePermission } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { objectId } from '../validators/common.js';
import { badRequest } from '../utils/HttpError.js';
import * as settings from '../controllers/settings.controller.js';
import * as admins from '../controllers/admins.controller.js';
import * as auditCtrl from '../controllers/audit.controller.js';
import * as categories from '../controllers/categories.controller.js';
import * as collections from '../controllers/collections.controller.js';
import * as products from '../controllers/products.controller.js';
import * as media from '../controllers/media.controller.js';
import * as v from '../validators/catalog.js';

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

// Catégories
router.get('/categories', requirePermission('catalog'), categories.listCategories);
router.post('/categories', requirePermission('catalog'), validateBody(v.categoryInput), categories.createCategory);
router.put('/categories/reorder', requirePermission('catalog'), validateBody(v.reorderInput), categories.reorderCategories);
router.patch('/categories/:id', requirePermission('catalog'), validateBody(v.categoryUpdate), categories.updateCategory);
router.delete('/categories/:id', requirePermission('catalog'), categories.deleteCategory);

// Collections
router.get('/collections', requirePermission('catalog'), collections.listCollections);
router.post('/collections', requirePermission('catalog'), validateBody(v.collectionInput), collections.createCollection);
router.put('/collections/reorder', requirePermission('catalog'), validateBody(v.reorderInput), collections.reorderCollections);
router.patch('/collections/:id', requirePermission('catalog'), validateBody(v.collectionUpdate), collections.updateCollection);
router.delete('/collections/:id', requirePermission('catalog'), collections.deleteCollection);

// Produits
router.get('/products', requirePermission('catalog', 'stock'), validateQuery(products.adminListQuery), products.listProducts);
router.post('/products', requirePermission('catalog'), validateBody(v.productInput), products.createProduct);
router.get('/products/:id', requirePermission('catalog', 'stock'), products.getProduct);
router.patch('/products/:id', requirePermission('catalog'), validateBody(v.productUpdate), products.updateProduct);
router.post('/products/:id/duplicate', requirePermission('catalog'), products.duplicateProduct);
router.delete('/products/:id', requirePermission('catalog'), products.deleteProduct);

// Stocks
router.get('/stock', requirePermission('stock'), validateQuery(products.stockListQuery), products.listStock);
router.patch('/products/:id/stock', requirePermission('stock'), validateBody(v.stockInput), products.updateStock);

// Médiathèque (photos et vidéos)
router.get('/media/signature', requirePermission('media'), validateQuery(media.signatureQuery), media.signature);
router.get('/media', requirePermission('media'), validateQuery(media.mediaListQuery), media.listMedia);
router.post('/media', requirePermission('media'), validateBody(v.mediaRegisterInput), media.registerMedia);
router.patch('/media/:id', requirePermission('media'), validateBody(v.mediaUpdateInput), media.updateMedia);
router.get('/media/:id/usage', requirePermission('media'), media.mediaUsage);
router.delete('/media/:id', requirePermission('media'), media.deleteMedia);

// Journal des actions
router.get('/audit', requirePermission('audit'), validateQuery(auditCtrl.auditQuerySchema), auditCtrl.listAudit);

export default router;
