// Chemin : src/models/Settings.js
// Réglages généraux de la plateforme (document unique, clé « main »).
// Tout ce qui figure ici se modifie depuis l'administration.
import mongoose from 'mongoose';

const { Schema } = mongoose;

const brandSchema = new Schema(
  {
    name: { type: String, default: 'BALOR WAX', maxlength: 80 },
    baseline: { type: String, default: 'Maroquinerie et accessoires en pagne faits main', maxlength: 160 },
    promise: { type: String, default: 'L’élégance africaine, façonnée à la main.', maxlength: 200 },
    slogan: { type: String, default: 'L’art et la créativité dans votre quotidien et à votre service.', maxlength: 200 },
    values: { type: [String], default: ['Authenticité', 'Créativité', 'Élégance', 'Africanité', 'Savoir-faire'] },
    // Fichiers du logo (Cloudinary) : version noire pour fonds clairs, version blanche pour fonds foncés
    logoDark: { url: { type: String, default: '' }, publicId: { type: String, default: '' } },
    logoLight: { url: { type: String, default: '' }, publicId: { type: String, default: '' } },
    favicon: { url: { type: String, default: '' }, publicId: { type: String, default: '' } },
  },
  { _id: false }
);

const contactSchema = new Schema(
  {
    phone: { type: String, default: '+229 01 53 95 74 64', maxlength: 40 },
    whatsapp: { type: String, default: '+229 01 53 95 74 64', maxlength: 40 },
    email: { type: String, default: '', maxlength: 160 },
    address: { type: String, default: '', maxlength: 240 },
    city: { type: String, default: '', maxlength: 120 },
    country: { type: String, default: 'Bénin', maxlength: 80 },
    hours: { type: String, default: '', maxlength: 200 },
    mapUrl: { type: String, default: '', maxlength: 500 },
  },
  { _id: false }
);

const socialsSchema = new Schema(
  {
    facebook: { type: String, default: '' },
    instagram: { type: String, default: '' },
    tiktok: { type: String, default: '' },
    youtube: { type: String, default: '' },
    linkedin: { type: String, default: '' },
    pinterest: { type: String, default: '' },
  },
  { _id: false }
);

// Modèles de messages : {ref} {nom} {articles} {livraison} {total} {numero} {beneficiaire} {suivi}
const orderSchema = new Schema(
  {
    whatsappEnabled: { type: Boolean, default: true },
    whatsappNumber: { type: String, default: '+229 01 53 95 74 64', maxlength: 40 },
    depositNumber: { type: String, default: '', maxlength: 40 },
    depositOperator: { type: String, default: '', maxlength: 80 },
    beneficiaryName: { type: String, default: '', maxlength: 120 },
    customerMessageTemplate: {
      type: String,
      maxlength: 1500,
      default:
        'Bonjour BALOR WAX, je viens de passer la commande {ref} :\n{articles}\nLivraison : {livraison}\nTotal : {total}\nMerci de m’envoyer le numéro de dépôt.',
    },
    depositMessageTemplate: {
      type: String,
      maxlength: 1500,
      default:
        'Bonjour {nom}, merci pour votre commande {ref}.\nMontant à régler : {total}\nNuméro de dépôt : {numero}\nBénéficiaire : {beneficiaire}\nMerci de nous envoyer la capture du dépôt une fois le paiement effectué.',
    },
    paymentConfirmedTemplate: {
      type: String,
      maxlength: 1500,
      default:
        'Bonjour {nom}, nous avons bien reçu votre paiement pour la commande {ref}. Elle est confirmée et passe en préparation. Suivi : {suivi}',
    },
    orderNotice: { type: String, default: '', maxlength: 1000 },
  },
  { _id: false }
);

const providerSchema = new Schema(
  { enabled: { type: Boolean, default: false }, publicKey: { type: String, default: '' }, sandbox: { type: Boolean, default: true } },
  { _id: false }
);

const paymentSchema = new Schema(
  {
    onlineEnabled: { type: Boolean, default: false },
    providers: {
      momopay: { type: providerSchema, default: () => ({}) },
      kkiapay: { type: providerSchema, default: () => ({}) },
      fedapay: { type: providerSchema, default: () => ({}) },
    },
    notice: { type: String, default: '', maxlength: 600 },
  },
  { _id: false }
);

const catalogSchema = new Schema(
  {
    showPrices: { type: Boolean, default: true },
    currencyLabel: { type: String, default: 'FCFA', maxlength: 12 },
    lowStockDefault: { type: Number, default: 3, min: 0, max: 1000 },
    productsPerPage: { type: Number, default: 12, min: 4, max: 60 },
  },
  { _id: false }
);

const announcementSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    text: { type: String, default: '', maxlength: 200 },
    link: { type: String, default: '', maxlength: 300 },
  },
  { _id: false }
);

const seoSchema = new Schema(
  {
    defaultTitle: { type: String, default: 'BALOR WAX — Maroquinerie et accessoires en pagne faits main', maxlength: 120 },
    titleSuffix: { type: String, default: ' | BALOR WAX', maxlength: 60 },
    defaultDescription: {
      type: String,
      maxlength: 320,
      default:
        'BALOR WAX crée à la main des sacs, éventails et accessoires en pagne wax. L’élégance africaine, façonnée à la main.',
    },
    ogImage: { url: { type: String, default: '' }, publicId: { type: String, default: '' } },
    googleVerification: { type: String, default: '', maxlength: 120 },
  },
  { _id: false }
);

const analyticsSchema = new Schema(
  {
    gaMeasurementId: { type: String, default: '', maxlength: 40 },
    requireConsent: { type: Boolean, default: true },
  },
  { _id: false }
);

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'main', unique: true },
    brand: { type: brandSchema, default: () => ({}) },
    contact: { type: contactSchema, default: () => ({}) },
    socials: { type: socialsSchema, default: () => ({}) },
    order: { type: orderSchema, default: () => ({}) },
    payment: { type: paymentSchema, default: () => ({}) },
    catalog: { type: catalogSchema, default: () => ({}) },
    announcement: { type: announcementSchema, default: () => ({}) },
    seo: { type: seoSchema, default: () => ({}) },
    analytics: { type: analyticsSchema, default: () => ({}) },
    maintenance: {
      enabled: { type: Boolean, default: false },
      message: { type: String, default: 'Le site est en cours de mise à jour. Merci de revenir dans quelques instants.', maxlength: 300 },
    },
  },
  { timestamps: true, minimize: false }
);

settingsSchema.statics.getMain = async function getMain() {
  let doc = await this.findOne({ key: 'main' });
  if (!doc) doc = await this.create({ key: 'main' });
  return doc;
};

// Version publique : sans le numéro de dépôt ni les réglages internes
settingsSchema.methods.toPublic = function toPublic() {
  const o = this.toObject();
  return {
    brand: o.brand,
    contact: o.contact,
    socials: o.socials,
    order: {
      whatsappEnabled: o.order.whatsappEnabled,
      whatsappNumber: o.order.whatsappNumber,
      customerMessageTemplate: o.order.customerMessageTemplate,
      orderNotice: o.order.orderNotice,
    },
    payment: {
      onlineEnabled: o.payment.onlineEnabled,
      providers: Object.fromEntries(
        Object.entries(o.payment.providers || {}).map(([k, v]) => [k, { enabled: v.enabled, publicKey: v.publicKey, sandbox: v.sandbox }])
      ),
      notice: o.payment.notice,
    },
    catalog: o.catalog,
    announcement: o.announcement,
    seo: o.seo,
    analytics: o.analytics,
    maintenance: o.maintenance,
    updatedAt: o.updatedAt,
  };
};

export const Settings = mongoose.model('Settings', settingsSchema);
