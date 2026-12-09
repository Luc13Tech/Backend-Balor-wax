// Chemin : src/routes/public.routes.js
// Routes publiques lues par le site : /api/…
// Catalogue, commandes et formulaires s'ajoutent aux lots 2 et 3.
import { Router } from 'express';
import mongoose from 'mongoose';
import { getPublicSettings } from '../controllers/settings.controller.js';

const router = Router();

// État du service (utilisé par Render pour vérifier que l'API répond)
router.get('/health', (_req, res) => {
  const dbOk = mongoose.connection.readyState === 1;
  res.status(dbOk ? 200 : 503).json({ status: dbOk ? 'ok' : 'indisponible', database: dbOk, time: new Date().toISOString() });
});

router.get('/settings/public', getPublicSettings);

export default router;
