// Chemin : src/routes/public.routes.js
// Routes publiques lues par le site : /api/…
// Commandes et formulaires s'ajoutent au lot 3.
import { Router } from 'express';
import mongoose from 'mongoose';
import { getPublicSettings } from '../controllers/settings.controller.js';
import { validateQuery } from '../middleware/validate.js';
import * as catalog from '../controllers/catalog.controller.js';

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

export default router;
