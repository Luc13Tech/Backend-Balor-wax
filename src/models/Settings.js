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

// Comptes de dépôt communiqués au client par l'administratrice (aucun n'est prérempli)
const depositAccountSchema = new Schema(
  {
    operator: { type: String, default: '', maxlength: 80 },
    number: { type: String, default: '', maxlength: 40 },
    beneficiary: { type: String, default: '', maxlength: 120 },
    active: { type: Boolean, default: true },
  },
  { _id: true }
);

// Variables utilisables dans les messages :
// {ref} {nom} {telephone} {articles} {total_produits} {zone} {frais_livraison} {montant}
// {numero} {beneficiaire} {instructions} {adresse} {personnalisation} {suivi} {statut}
const T = (text) => ({ type: String, maxlength: 2000, default: text });

const orderSchema = new Schema(
  {
    whatsappEnabled: { type: Boolean, default: true },
    whatsappNumber: { type: String, default: '+229 01 53 95 74 64', maxlength: 40 },
    depositAccounts: { type: [depositAccountSchema], default: [] },
    depositInstructions: { type: String, default: '', maxlength: 1000 },
    notificationEmail: { type: String, default: '', maxlength: 160 },
    staleAfterDays: { type: Number, default: 3, min: 1, max: 60 },
    orderNotice: { type: String, default: '', maxlength: 1000 },
    privacyNotice: { type: String, default: '', maxlength: 1000 },
    customRequestsEnabled: { type: Boolean, default: true },

    // Message envoyé par le client (prérempli dans WhatsApp)
    customerMessageTemplate: T(
      'Bonjour BALOR WAX,\nje souhaite passer la commande {ref}.\n\nNom : {nom}\nTéléphone : {telephone}\n\nArticles :\n{articles}\n\nTotal des produits : {total_produits}\nLivraison : {adresse}\n{personnalisation}\nJ’ai bien noté que la disponibilité et le montant final (frais de livraison compris) me seront confirmés avant tout paiement.'
    ),
    // Modèles de réponses de l'administratrice
    templates: {
      reception: T('Bonjour {nom}, nous avons bien reçu votre demande {ref}. Nous vérifions la disponibilité des articles et revenons vers vous très rapidement.'),
      stockConfirme: T('Bonjour {nom}, bonne nouvelle : les articles de votre demande {ref} sont disponibles. Nous vous communiquons le montant à régler dans un instant.'),
      montantDepot: T('Bonjour {nom}, voici le récapitulatif de votre commande {ref} :\n{articles}\nLivraison ({zone}) : {frais_livraison}\nMontant total à régler : {montant}\n\nPaiement :\n{numero}\n{instructions}\nMerci de nous envoyer la preuve de paiement une fois le dépôt effectué.'),
      paiementConfirme: T('Bonjour {nom}, nous confirmons la réception de votre paiement de {montant} pour la commande {ref}. Votre commande passe en préparation.\nSuivi : {suivi}'),
      preparation: T('Bonjour {nom}, votre commande {ref} est en cours de préparation.'),
      expedition: T('Bonjour {nom}, votre commande {ref} a été remise à notre livreur. Merci de rester joignable au {telephone}.'),
      livraison: T('Bonjour {nom}, votre commande {ref} est livrée. Merci pour votre confiance et à très bientôt chez BALOR WAX.'),
    },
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
      orderNotice: o.order.orderNotice,
      privacyNotice: o.order.privacyNotice,
      customRequestsEnabled: o.order.customRequestsEnabled,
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
