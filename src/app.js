// Chemin : src/app.js
// Configuration de l'application Express : sécurité, CORS, routes, erreurs.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { sanitizeBody, ADMIN_HEADER } from './middleware/security.js';
import { apiLimiter } from './middleware/rateLimits.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import publicRoutes from './routes/public.routes.js';
import authRoutes from './routes/auth.routes.js';
import adminRoutes from './routes/admin.routes.js';

const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'];

export function createApp() {
  const app = express();

  // Render place l'API derrière un proxy : nécessaire pour lire la vraie IP
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    })
  );

  const allowed = new Set([...env.frontendUrls, ...(env.isProd ? [] : DEV_ORIGINS)]);
  app.use(
    cors({
      origin(origin, cb) {
        // Requêtes sans origine (Render, outils serveur) ou origine autorisée
        if (!origin || allowed.has(origin.replace(/\/+$/, ''))) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', ADMIN_HEADER],
      maxAge: 600,
    })
  );

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeBody);

  app.get('/', (_req, res) => res.json({ service: 'API BALOR WAX', status: 'ok' }));

  app.use('/api', apiLimiter);
  app.use('/api', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
