// Chemin : src/models/Visit.js
// Mesure d'audience interne, sans cookie et sans donnée personnelle :
// un total par jour, et une empreinte anonyme quotidienne pour compter les visiteurs uniques
// (supprimée automatiquement après 2 jours).
import mongoose from 'mongoose';

const dailySchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true }, // AAAA-MM-JJ
  views: { type: Number, default: 0 },
  visitors: { type: Number, default: 0 },
  sessions: { type: Number, default: 0 },
  pages: { type: Map, of: Number, default: {} },
  sources: { type: Map, of: Number, default: {} },
  devices: { type: Map, of: Number, default: {} },
  events: { type: Map, of: Number, default: {} },
});

export const VisitDaily = mongoose.model('VisitDaily', dailySchema);

const fingerprintSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // jour + empreinte
  createdAt: { type: Date, default: Date.now, expires: 2 * 24 * 3600 },
});

export const VisitFingerprint = mongoose.model('VisitFingerprint', fingerprintSchema);

// Visiteurs présents : une ligne par session, supprimée 5 minutes après la dernière page vue
const liveSchema = new mongoose.Schema({
  sid: { type: String, required: true, unique: true },
  path: { type: String, default: '/' },
  device: { type: String, default: '' },
  at: { type: Date, default: Date.now, expires: 300 },
});
export const VisitLive = mongoose.model('VisitLive', liveSchema);

// Compteurs par produit et par jour (vues, ajouts au panier)
const productDailySchema = new mongoose.Schema({
  day: { type: String, required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  views: { type: Number, default: 0 },
  cartAdds: { type: Number, default: 0 },
});
productDailySchema.index({ day: 1, product: 1 }, { unique: true });
productDailySchema.index({ day: 1 });
export const ProductDaily = mongoose.model('ProductDaily', productDailySchema);
