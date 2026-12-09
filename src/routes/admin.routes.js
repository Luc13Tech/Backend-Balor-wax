// Chemin : src/routes/admin.routes.js
// Routes protégées de l'administration : /api/admin/…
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
import * as vo from '../validators/orders.js';
import * as ordersAdmin from '../controllers/orders.admin.controller.js';
import * as delivery from '../controllers/delivery.controller.js';
import * as messages from '../controllers/messages.controller.js';
import * as stats from '../controllers/stats.controller.js';
import * as pages from '../controllers/pages.controller.js';
import * as customers from '../controllers/customers.controller.js';

const router = Router();

// En-tête anti-CSRF, session valide et mot de passe provisoire remplacé
router.use(requireAdminHeader, requireAuth, requirePasswordChanged);

// Contrôle des identifiants passés dans l'adresse
const checkId = (req, _res, next, id) => {
  if (!objectId.safeParse(id).success) return next(badRequest('Identifiant invalide.'));
  next();
};
router.param('id', checkId);
router.param('paymentId', checkId);

// Réglages (la permission est vérifiée section par section)
router.get('/settings', settings.getAdminSettings);
router.put('/settings/:section', settings.updateSection);

// Comptes et rôles
router.get('/admins', requirePermission('admins'), admins.listAdmins);
router.post('/admins', requirePermission('admins'), validateBody(admins.createAdminSchema), admins.createAdmin);
router.patch('/admins/:id', requirePermission('admins'), validateBody(admins.updateAdminSchema), admins.updateAdmin);
router.post('/admins/:id/password', requirePermission('admins'), validateBody(admins.resetPasswordSchema), admins.resetPassword);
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

// Tableau de bord et pastilles
router.get('/dashboard', requirePermission('dashboard'), validateQuery(stats.dashboardQuery), stats.dashboard);
router.get('/notifications', requirePermission('dashboard'), ordersAdmin.notifications);
router.get('/live', requirePermission('dashboard'), stats.liveNow);

// Clients (regroupés à partir des commandes)
router.get('/customers', requirePermission('orders'), validateQuery(customers.customersQuery), customers.listCustomers);
router.get('/customers/:key', requirePermission('orders'), customers.getCustomer);

// Commandes
const orders = requirePermission('orders');
router.get('/orders', orders, validateQuery(vo.adminOrdersQuery), ordersAdmin.listOrders);
router.get('/orders/export', orders, validateQuery(vo.adminOrdersQuery), ordersAdmin.exportCsv);
router.get('/orders/:id', orders, ordersAdmin.getOrder);
router.patch('/orders/:id/amounts', orders, validateBody(vo.amountsInput), ordersAdmin.updateAmounts);
router.patch('/orders/:id/custom-request', orders, validateBody(vo.customRequestInput), ordersAdmin.updateCustomRequest);
router.patch('/orders/:id/status', orders, validateBody(vo.statusInput), ordersAdmin.updateStatus);
router.post('/orders/:id/payments', orders, validateBody(vo.paymentInput), ordersAdmin.addPayment);
router.delete('/orders/:id/payments/:paymentId', orders, ordersAdmin.removePayment);
router.patch('/orders/:id/payment-status', orders, validateBody(vo.paymentStatusInput), ordersAdmin.setPaymentStatus);
router.patch('/orders/:id/contact', orders, validateBody(vo.contactFlagInput), ordersAdmin.setContacted);
router.post('/orders/:id/notes', orders, validateBody(vo.noteInput), ordersAdmin.addNote);
router.post('/orders/:id/templates/:key/log', orders, ordersAdmin.logTemplate);

// Zones de livraison
router.get('/delivery-zones', requirePermission('delivery'), delivery.listZones);
router.post('/delivery-zones', requirePermission('delivery'), validateBody(vo.zoneInput), delivery.createZone);
router.patch('/delivery-zones/:id', requirePermission('delivery'), validateBody(vo.zoneUpdate), delivery.updateZone);
router.delete('/delivery-zones/:id', requirePermission('delivery'), delivery.deleteZone);

// Messages
router.get('/messages', requirePermission('messages'), validateQuery(messages.messagesQuery), messages.listMessages);
router.patch('/messages/:id', requirePermission('messages'), validateBody(vo.messageUpdateInput), messages.updateMessage);
router.delete('/messages/:id', requirePermission('messages'), messages.deleteMessage);

// Contenus des pages
router.get('/pages', requirePermission('content'), pages.listPages);
router.post('/pages', requirePermission('content'), validateBody(pages.pageCreate), pages.createPage);
router.get('/pages/:key', requirePermission('content'), pages.getPage);
router.put('/pages/:key', requirePermission('content'), validateBody(pages.pageUpdate), pages.updatePage);
router.delete('/pages/:key', requirePermission('content'), pages.deletePage);

// Journal des actions
router.get('/audit', requirePermission('audit'), validateQuery(auditCtrl.auditQuerySchema), auditCtrl.listAudit);

export default router;
