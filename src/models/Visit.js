// Chemin : src/models/Visit.js
// Mesure d'audience interne, sans cookie et sans donnée personnelle :
// un total par jour, et une empreinte anonyme quotidienne pour compter les visiteurs uniques
// (supprimée automatiquement après 2 jours).
import mongoose from 'mongoose';

const dailySchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true }, // AAAA-MM-JJ
  views: { type: Number, default: 0 },
  visitors: { type: Number, default: 0 },
  pages: { type: Map, of: Number, default: {} },
});

export const VisitDaily = mongoose.model('VisitDaily', dailySchema);

const fingerprintSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // jour + empreinte
  createdAt: { type: Date, default: Date.now, expires: 2 * 24 * 3600 },
});

export const VisitFingerprint = mongoose.model('VisitFingerprint', fingerprintSchema);
