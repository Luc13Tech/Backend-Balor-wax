// Chemin : src/models/Admin.js
// Comptes de l'administration. Les mots de passe sont chiffrés (bcrypt).
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES } from '../config/roles.js';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

const adminSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    name: { type: String, trim: true, maxlength: 120, default: '' },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.EDITEUR },
    passwordHash: { type: String, required: true, select: false },
    active: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: true },
    // Incrémenté à chaque changement de mot de passe : invalide les sessions ouvertes
    tokenVersion: { type: Number, default: 0 },
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, default: null, select: false },
    lastLoginAt: { type: Date, default: null },
    // Empreinte du dernier mot de passe provisoire appliqué depuis Render (récupération d'accès)
    bootstrapFingerprint: { type: String, default: '', select: false },
  },
  { timestamps: true }
);

adminSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 12);
  this.tokenVersion += 1;
};

adminSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

adminSchema.methods.isLocked = function isLocked() {
  return Boolean(this.lockedUntil && this.lockedUntil > new Date());
};

adminSchema.methods.registerFailure = async function registerFailure() {
  this.failedLogins = (this.failedLogins || 0) + 1;
  if (this.failedLogins >= MAX_FAILED) {
    this.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
    this.failedLogins = 0;
  }
  await this.save();
};

adminSchema.methods.registerSuccess = async function registerSuccess() {
  this.failedLogins = 0;
  this.lockedUntil = null;
  await this.save();
};

adminSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    email: this.email,
    name: this.name,
    role: this.role,
    active: this.active,
    mustChangePassword: this.mustChangePassword,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

export const Admin = mongoose.model('Admin', adminSchema);
