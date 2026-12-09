// Chemin : src/routes/public.routes.js
// Routes publiques lues par le site : /api/…
import { Router } from 'express';
import mongoose from 'mongoose';
import { getPublicSettings } from '../controllers/settings.controller.js';
import { validateQuery } from '../middleware/validate.js';
import { validateBody } from '../middleware/validate.js';
import { formLimiter, trackLimiter } from '../middleware/rateLimits.js';
import { customerImages } from '../utils/uploads.js';
import * as catalog from '../controllers/catalog.controller.js';
import * as orders from '../controllers/orders.public.controller.js';
import * as messages from '../controllers/messages.controller.js';
import * as stats from '../controllers/stats.controller.js';
import * as seo from '../controllers/seo.controller.js';
import * as pages from '../controllers/pages.controller.js';
import * as v from '../validators/orders.js';

const router = Router();

// État du service (utilisé par Render pour vérifier que l'API répond)
router.get('/health', (_req, res) => {
  const dbOk = mongoose.connection.readyState === 1;
  res.status(dbOk ? 200 : 503).json({ status: dbOk ? 'ok' : 'indisponible', database: dbOk, time: new Date().toISOString() });
});

router.get('/settings/public', getPublicSettings);

// Catalogue
router.get('/catalog/categories', catalog.listCategories);
router.get('/catalog/collections', catalog.listCollections);
router.get('/catalog/filters', catalog.filters);
router.get('/catalog/products', validateQuery(catalog.productsQuery), catalog.listProducts);
router.get('/catalog/products/:slug', catalog.getProduct);
router.get('/catalog/suggest', validateQuery(catalog.suggestQuery), catalog.suggest);

// Contenus des pages
router.get('/pages/footer', pages.footerPages);
router.get('/pages/:key', (req, _res, next) => (/^[a-z0-9-]{1,60}$/.test(req.params.key) ? next() : next('route')), pages.publicPage);

// Commandes (enregistrement avant WhatsApp) et suivi
router.get('/delivery/zones', orders.listZones);
router.post('/uploads/images', formLimiter, customerImages, orders.uploadImages);
router.post('/orders', formLimiter, validateBody(v.orderCreateInput), orders.createOrder);
router.post('/orders/track', trackLimiter, validateBody(v.trackInput), orders.track);

// Messages (contact, renseignement, personnalisation)
router.post('/messages', formLimiter, validateBody(v.messageInput), messages.createMessage);

// Audience et référencement
router.post('/stats/visit', validateBody(v.visitInput), stats.recordVisit);
router.post('/stats/event', validateBody(v.eventInput), stats.recordEvent);
router.get('/seo/sitemap.xml', seo.sitemap);

export default router;
