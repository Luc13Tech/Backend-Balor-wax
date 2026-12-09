// Chemin : src/routes/auth.routes.js
// Routes de connexion de l'administration : /api/auth/…
import { Router } from 'express';
import { authLimiter } from '../middleware/rateLimits.js';
import { requireAdminHeader } from '../middleware/security.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import * as auth from '../controllers/auth.controller.js';

const router = Router();
router.use(requireAdminHeader);

router.post('/login', authLimiter, validateBody(auth.loginSchema), auth.login);
router.post('/verify', authLimiter, validateBody(auth.verifySchema), auth.verify);
router.post('/forgot', authLimiter, validateBody(auth.forgotSchema), auth.forgot);
router.post('/reset', authLimiter, validateBody(auth.resetSchema), auth.reset);

router.get('/me', requireAuth, auth.me);
router.post('/logout', requireAuth, auth.logout);
router.post('/password', authLimiter, requireAuth, validateBody(auth.changePasswordSchema), auth.changePassword);

export default router;
