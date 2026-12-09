// Chemin : src/controllers/audit.controller.js
// Consultation du journal des actions de l'administration.
import { z } from 'zod';
import { AuditLog } from '../models/AuditLog.js';

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(30),
  action: z.string().trim().max(60).optional(),
  admin: z.string().trim().toLowerCase().max(160).optional(),
});

export async function listAudit(req, res) {
  const { page, limit, action, admin } = req.validQuery;
  const filter = {};
  if (action) filter.action = action;
  if (admin) filter.adminEmail = admin;

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}
