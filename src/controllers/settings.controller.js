// Chemin : src/controllers/settings.controller.js
// Lecture et modification des réglages, section par section.
// Chaque section est protégée par la permission correspondante.
import { z } from 'zod';
import { Settings } from '../models/Settings.js';
import { audit } from '../utils/audit.js';
import { can } from '../config/roles.js';
import { badRequest, forbidden } from '../utils/HttpError.js';
import { text, optionalUrl, phone, mediaRef } from '../validators/common.js';

const provider = z.object({
  enabled: z.boolean().optional(),
  publicKey: text(200, 'La clé publique').optional(),
  sandbox: z.boolean().optional(),
});

// Schéma de chaque section (champs tous facultatifs : mise à jour partielle)
const SECTIONS = {
  brand: {
    permission: 'settings',
    schema: z.object({
      name: text(80, 'Le nom').min(1, 'Le nom est obligatoire.').optional(),
      baseline: text(160, 'La signature').optional(),
      promise: text(200, 'La promesse').optional(),
      slogan: text(200, 'Le slogan').optional(),
      values: z.array(text(40, 'Une valeur')).max(10).optional(),
      logoDark: mediaRef.optional(),
      logoLight: mediaRef.optional(),
      favicon: mediaRef.optional(),
    }),
  },
  contact: {
    permission: 'settings',
    schema: z.object({
      phone: phone.optional(),
      whatsapp: phone.optional(),
      email: z.string().trim().max(160).refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Adresse e-mail invalide.').optional(),
      address: text(240, 'L’adresse').optional(),
      city: text(120, 'La ville').optional(),
      country: text(80, 'Le pays').optional(),
      hours: text(200, 'Les horaires').optional(),
      mapUrl: optionalUrl.optional(),
    }),
  },
  socials: {
    permission: 'settings',
    schema: z.object({
      facebook: optionalUrl.optional(),
      instagram: optionalUrl.optional(),
      tiktok: optionalUrl.optional(),
      youtube: optionalUrl.optional(),
      linkedin: optionalUrl.optional(),
      pinterest: optionalUrl.optional(),
    }),
  },
  order: {
    permission: 'payment_settings',
    schema: z.object({
      whatsappEnabled: z.boolean().optional(),
      whatsappNumber: phone.optional(),
      depositAccounts: z
        .array(
          z.object({
            operator: text(80, 'L’opérateur').default(''),
            number: phone.refine((v) => v !== '', 'Le numéro de dépôt est obligatoire.'),
            beneficiary: text(120, 'Le bénéficiaire').default(''),
            active: z.boolean().default(true),
          })
        )
        .max(10)
        .optional(),
      depositInstructions: text(1000, 'Les instructions').optional(),
      notificationEmail: z.string().trim().max(160).refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Adresse e-mail invalide.').optional(),
      staleAfterDays: z.number().int().min(1).max(60).optional(),
      orderNotice: text(1000, 'La mention').optional(),
      privacyNotice: text(1000, 'La mention').optional(),
      customRequestsEnabled: z.boolean().optional(),
      customerMessageTemplate: text(2000, 'Le message').optional(),
      templates: z
        .object({
          reception: text(2000, 'Le message').optional(),
          stockConfirme: text(2000, 'Le message').optional(),
          montantDepot: text(2000, 'Le message').optional(),
          paiementConfirme: text(2000, 'Le message').optional(),
          preparation: text(2000, 'Le message').optional(),
          expedition: text(2000, 'Le message').optional(),
          livraison: text(2000, 'Le message').optional(),
        })
        .optional(),
    }),
  },
  payment: {
    permission: 'payment_settings',
    schema: z.object({
      onlineEnabled: z.boolean().optional(),
      providers: z.object({ momopay: provider.optional(), kkiapay: provider.optional(), fedapay: provider.optional() }).optional(),
      notice: text(600, 'La mention').optional(),
    }),
  },
  catalog: {
    permission: 'settings',
    schema: z.object({
      showPrices: z.boolean().optional(),
      currencyLabel: text(12, 'La devise').min(1).optional(),
      lowStockDefault: z.number().int().min(0).max(1000).optional(),
      productsPerPage: z.number().int().min(4).max(60).optional(),
    }),
  },
  announcement: {
    permission: 'content',
    schema: z.object({
      enabled: z.boolean().optional(),
      text: text(200, 'Le bandeau').optional(),
      link: z.string().trim().max(300).optional(),
    }),
  },
  seo: {
    permission: 'seo',
    schema: z.object({
      defaultTitle: text(120, 'Le titre').optional(),
      titleSuffix: text(60, 'Le suffixe').optional(),
      defaultDescription: text(320, 'La description').optional(),
      ogImage: mediaRef.optional(),
      googleVerification: text(120, 'Le code').optional(),
    }),
  },
  analytics: {
    permission: 'settings',
    schema: z.object({
      gaMeasurementId: z.string().trim().max(40).refine((v) => v === '' || /^G-[A-Z0-9]+$/.test(v), 'Identifiant Google Analytics invalide (ex. G-XXXXXXX).').optional(),
      requireConsent: z.boolean().optional(),
    }),
  },
  maintenance: {
    permission: 'settings',
    schema: z.object({
      enabled: z.boolean().optional(),
      message: text(300, 'Le message').optional(),
    }),
  },
};

export const SECTION_NAMES = Object.keys(SECTIONS);

// Fusion profonde simple pour les sous-objets (ex. payment.providers.kkiapay)
function merge(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && target[key] && typeof target[key] === 'object') {
      merge(target[key], value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

export async function getPublicSettings(_req, res) {
  const settings = await Settings.getMain();
  res.set('Cache-Control', 'public, max-age=60');
  res.json(settings.toPublic());
}

export async function getAdminSettings(req, res) {
  const settings = await Settings.getMain();
  const all = settings.toObject();
  // Chaque section n'est renvoyée qu'aux rôles autorisés à la voir
  const visible = {};
  for (const [name, def] of Object.entries(SECTIONS)) {
    if (can(req.admin.role, def.permission)) visible[name] = all[name];
  }
  res.json({ settings: visible, editable: Object.keys(visible), updatedAt: all.updatedAt });
}

export async function updateSection(req, res) {
  const def = SECTIONS[req.params.section];
  if (!def) throw badRequest('Section de réglages inconnue.');
  if (!can(req.admin.role, def.permission)) throw forbidden('Votre rôle ne permet pas de modifier cette section.');

  const result = def.schema.strict().safeParse(req.body ?? {});
  if (!result.success) {
    throw badRequest(
      'Certaines informations sont invalides.',
      result.error.issues.map((i) => ({ champ: i.path.join('.'), message: i.message }))
    );
  }

  const settings = await Settings.getMain();
  const current = settings.toObject()[req.params.section] || {};
  settings.set(req.params.section, merge(structuredClone(current), result.data));
  await settings.save();

  await audit(req, 'reglages_modifies', { target: req.params.section, details: { champs: Object.keys(result.data) } });
  res.json({ section: req.params.section, value: settings.toObject()[req.params.section] });
}
