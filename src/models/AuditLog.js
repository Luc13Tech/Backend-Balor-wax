// Chemin : src/models/AuditLog.js
// Journal des actions de l'administration (conservé 365 jours).
import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    adminEmail: { type: String, default: '' },
    action: { type: String, required: true },
    target: { type: String, default: '' },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
