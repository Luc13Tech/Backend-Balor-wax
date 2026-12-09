// Chemin : src/models/LoginCode.js
// Codes temporaires envoyés par e-mail (connexion et mot de passe oublié).
// MongoDB supprime automatiquement les codes expirés.
import mongoose from 'mongoose';

const loginCodeSchema = new mongoose.Schema(
  {
    challengeId: { type: String, required: true, unique: true },
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
    purpose: { type: String, enum: ['login', 'reset'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

loginCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
loginCodeSchema.index({ admin: 1, purpose: 1 });

export const LoginCode = mongoose.model('LoginCode', loginCodeSchema);
