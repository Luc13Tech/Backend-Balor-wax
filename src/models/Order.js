// Chemin : src/models/Order.js
// Demandes de commande (cahier fonctionnel « Commande sur le site et paiement via WhatsApp »).
// Les articles sont copiés au moment de la demande : le récapitulatif reste exact
// même si le catalogue change ensuite. Statut de commande et statut de paiement sont distincts.
import mongoose from 'mongoose';

const { Schema } = mongoose;

export const ORDER_STATUS = Object.freeze({
  attente_stock: 'En attente de vérification du stock',
  attente_paiement: 'En attente de paiement',
  preparation: 'En préparation',
  livraison: 'En livraison',
  livree: 'Livrée',
  annulee: 'Annulée',
});

export const PAYMENT_STATUS = Object.freeze({
  non_paye: 'Non payé',
  a_verifier: 'À vérifier',
  partiel: 'Partiellement reçu',
  paye: 'Payé / vérifié',
  rembourse: 'Remboursé',
});

export const CUSTOM_STATUS = Object.freeze({
  a_etudier: 'À étudier',
  proposee: 'Conditions proposées au client',
  acceptee: 'Acceptée par le client',
  refusee: 'Non réalisable ou refusée',
});

const itemSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
  variantId: { type: Schema.Types.ObjectId, default: null },
  name: { type: String, required: true, maxlength: 120 },
  slug: { type: String, default: '', maxlength: 130 },
  variantLabel: { type: String, default: '', maxlength: 160 },
  sku: { type: String, default: '', maxlength: 60 },
  image: { type: String, default: '', maxlength: 600 },
  unitPrice: { type: Number, default: null, min: 0 }, // null = prix sur demande, à fixer par l'administratrice
  quantity: { type: Number, required: true, min: 0, max: 500 },
  availabilityAtOrder: { type: String, default: '' },
  stockAtOrder: { type: Number, default: null },
  removed: { type: Boolean, default: false }, // retiré avec l'accord du client (conservé pour l'historique)
});

itemSchema.virtual('lineTotal').get(function lineTotal() {
  return typeof this.unitPrice === 'number' ? this.unitPrice * this.quantity : null;
});
itemSchema.set('toJSON', { virtuals: true });
itemSchema.set('toObject', { virtuals: true });

const paymentSchema = new Schema({
  amount: { type: Number, required: true }, // négatif pour un remboursement
  receivedAt: { type: Date, required: true },
  method: { type: String, default: '', maxlength: 80 },
  transactionRef: { type: String, default: '', maxlength: 120 },
  note: { type: String, default: '', maxlength: 500 },
  recordedBy: { type: String, default: '' },
  recordedAt: { type: Date, default: Date.now },
});

const historySchema = new Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: String, default: '' }, // compte administrateur ou « client »
    action: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: {} },
    public: { type: Boolean, default: false }, // visible sur la page de suivi
  },
  { _id: false }
);

const noteSchema = new Schema({
  text: { type: String, required: true, maxlength: 2000 },
  by: { type: String, default: '' },
  at: { type: Date, default: Date.now },
});

const orderSchema = new Schema(
  {
    ref: { type: String, required: true, unique: true },
    type: { type: String, enum: ['standard', 'personnalisee'], default: 'standard' },

    customer: {
      fullName: { type: String, required: true, maxlength: 120 },
      phone: { type: String, required: true, maxlength: 40 },
      whatsapp: { type: String, default: '', maxlength: 40 },
      phoneKey: { type: String, required: true, index: true }, // 8 derniers chiffres, pour la recherche et le suivi
    },
    address: {
      city: { type: String, required: true, maxlength: 120 }, // ville / commune
      district: { type: String, required: true, maxlength: 120 }, // quartier
      street: { type: String, required: true, maxlength: 200 }, // rue ou repère
      details: { type: String, default: '', maxlength: 400 }, // précisions utiles
    },
    deliveryInstructions: { type: String, default: '', maxlength: 600 },
    note: { type: String, default: '', maxlength: 1000 },
    zone: {
      id: { type: Schema.Types.ObjectId, default: null },
      name: { type: String, default: '' },
      fee: { type: Number, default: null },
      delay: { type: String, default: '' },
    },

    customRequest: {
      description: { type: String, default: '', maxlength: 3000 },
      images: [{ url: String, publicId: String, _id: false }],
      status: { type: String, enum: Object.keys(CUSTOM_STATUS), default: 'a_etudier' },
      proposedPrice: { type: Number, default: null, min: 0 },
      proposedDelay: { type: String, default: '', maxlength: 200 },
    },

    items: { type: [itemSchema], default: [] },
    itemsTotal: { type: Number, default: 0 }, // total des prix connus au moment de la demande
    hasPriceOnRequest: { type: Boolean, default: false },

    // Montant final confirmé par l'administratrice (après vérification du stock)
    amounts: {
      deliveryFee: { type: Number, default: null, min: 0 },
      customizationFee: { type: Number, default: 0, min: 0 },
      discount: { type: Number, default: 0, min: 0 },
      extraLines: [{ label: { type: String, maxlength: 120 }, amount: Number, _id: false }],
      confirmedTotal: { type: Number, default: null, min: 0 },
      confirmedAt: { type: Date, default: null },
      confirmedBy: { type: String, default: '' },
    },

    status: { type: String, enum: Object.keys(ORDER_STATUS), default: 'attente_stock', index: true },
    paymentStatus: { type: String, enum: Object.keys(PAYMENT_STATUS), default: 'non_paye', index: true },
    payments: { type: [paymentSchema], default: [] },
    amountReceived: { type: Number, default: 0 },
    cancelReason: { type: String, default: '', maxlength: 500 },

    whatsappContacted: { type: Boolean, default: false }, // le client a bien écrit sur WhatsApp
    seenAt: { type: Date, default: null }, // première ouverture par l'administration
    stockDeducted: { type: Boolean, default: false },
    deliveredAt: { type: Date, default: null },

    notes: { type: [noteSchema], default: [] }, // notes internes, jamais visibles par le client
    history: { type: [historySchema], default: [] },
    whatsappMessage: { type: String, default: '' }, // message prérempli exact envoyé au client
    consentAt: { type: Date, required: true },
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ 'customer.fullName': 1 });
orderSchema.index({ type: 1, status: 1 });

orderSchema.methods.activeItems = function activeItems() {
  return this.items.filter((i) => !i.removed && i.quantity > 0);
};

orderSchema.methods.computeItemsTotal = function computeItemsTotal() {
  return this.activeItems().reduce((sum, i) => sum + (typeof i.unitPrice === 'number' ? i.unitPrice * i.quantity : 0), 0);
};

orderSchema.methods.log = function log(by, action, details = {}, isPublic = false) {
  this.history.push({ by, action, details, public: isPublic, at: new Date() });
};

orderSchema.methods.recomputePayments = function recomputePayments() {
  this.amountReceived = this.payments.reduce((s, p) => s + p.amount, 0);
};

export const Order = mongoose.model('Order', orderSchema);
