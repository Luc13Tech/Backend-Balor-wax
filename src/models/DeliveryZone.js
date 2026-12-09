// Chemin : src/models/DeliveryZone.js
// Zones de livraison saisies par l'administratrice. Aucune zone ni aucun tarif n'est prérempli.
// Un tarif vide (null) signifie « frais à confirmer » par l'administratrice.
import mongoose from 'mongoose';

const deliveryZoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 400 },
    fee: { type: Number, default: null, min: 0, max: 10_000_000 },
    delay: { type: String, default: '', maxlength: 120 },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

deliveryZoneSchema.index({ active: 1, order: 1 });

export const DeliveryZone = mongoose.model('DeliveryZone', deliveryZoneSchema);
