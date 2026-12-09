// Chemin : src/validators/orders.js
// Validation des demandes de commande, messages et opérations de l'administration.
import { z } from 'zod';
import { objectId, text } from './common.js';
import { ORDER_STATUS, PAYMENT_STATUS, CUSTOM_STATUS } from '../models/Order.js';
import { MESSAGE_TYPES } from '../models/Message.js';
import { isCustomerImage } from '../utils/uploads.js';

const money = z.number().int('Montant en FCFA, sans décimales.').min(0).max(100_000_000);

const requiredPhone = z
  .string({ required_error: 'Le téléphone est obligatoire.' })
  .trim()
  .max(40)
  .refine((v) => v.replace(/\D/g, '').length >= 8 && v.replace(/\D/g, '').length <= 15, 'Numéro de téléphone invalide.');

const optionalPhone = z
  .string()
  .trim()
  .max(40)
  .refine((v) => v === '' || (v.replace(/\D/g, '').length >= 8 && v.replace(/\D/g, '').length <= 15), 'Numéro WhatsApp invalide.')
  .default('');

const required = (max, label) => text(max, label).min(1, `${label} : champ obligatoire.`);

const customerImage = z
  .object({ url: z.string().max(600), publicId: z.string().max(300) })
  .refine(isCustomerImage, 'Image non reconnue. Ajoutez-la à nouveau.');

// Champ piège invisible : rempli uniquement par les robots
const honeypot = z.string().max(200).optional().default('');

export const orderCreateInput = z.object({
  items: z
    .array(
      z.object({
        productId: objectId,
        variantId: objectId.optional(),
        quantity: z.number().int().min(1, 'Quantité invalide.').max(500),
      })
    )
    .max(50, '50 articles au maximum par demande.')
    .default([]),
  customer: z.object({
    fullName: required(120, 'Nom et prénom'),
    phone: requiredPhone,
    whatsapp: optionalPhone,
  }),
  address: z.object({
    city: required(120, 'Ville / commune'),
    district: required(120, 'Quartier'),
    street: required(200, 'Rue ou repère'),
    details: text(400, 'Les précisions').default(''),
  }),
  zoneId: objectId.optional(),
  deliveryInstructions: text(600, 'Les instructions de livraison').default(''),
  note: text(1000, 'La note').default(''),
  customRequest: z
    .object({
      description: text(3000, 'La demande personnalisée').default(''),
      images: z.array(customerImage).max(3).default([]),
    })
    .default({}),
  consent: z.literal(true, { errorMap: () => ({ message: 'Merci d’accepter l’utilisation de vos informations pour traiter la demande.' }) }),
  website: honeypot,
}).refine((v) => v.items.length > 0 || v.customRequest.description.length >= 10, {
  message: 'Ajoutez au moins un article, ou décrivez votre demande personnalisée.',
  path: ['items'],
});

export const trackInput = z.object({
  ref: z.string().trim().toUpperCase().regex(/^BW-\d{4}-\d{4,6}$/, 'Référence invalide (ex. BW-2026-0001).'),
  phone: requiredPhone,
});

export const messageInput = z
  .object({
    type: z.enum(Object.keys(MESSAGE_TYPES)).default('contact'),
    name: required(120, 'Nom'),
    phone: optionalPhone,
    email: z.string().trim().max(160).refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Adresse e-mail invalide.').default(''),
    subject: text(160, 'L’objet').default(''),
    message: text(3000, 'Le message').min(5, 'Le message est trop court.'),
    productSlug: z.string().trim().max(130).optional(),
    images: z.array(customerImage).max(3).default([]),
    consent: z.literal(true, { errorMap: () => ({ message: 'Merci d’accepter l’utilisation de vos informations pour vous répondre.' }) }),
    website: honeypot,
  })
  .refine((v) => v.phone !== '' || v.email !== '', { message: 'Indiquez un téléphone ou une adresse e-mail.', path: ['phone'] });

// ---------- Administration ----------
export const adminOrdersQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(20),
  q: z.string().trim().max(80).optional(),
  status: z.enum(Object.keys(ORDER_STATUS)).optional(),
  paymentStatus: z.enum(Object.keys(PAYMENT_STATUS)).optional(),
  type: z.enum(['standard', 'personnalisee']).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  flag: z.enum(['a_contacter', 'a_relancer', 'non_vues']).optional(),
});

export const statusInput = z.object({
  status: z.enum(Object.keys(ORDER_STATUS)),
  reason: text(500, 'Le motif').default(''),
});

export const amountsInput = z.object({
  lines: z
    .array(
      z.object({
        id: objectId,
        quantity: z.number().int().min(0).max(500).optional(),
        unitPrice: money.nullable().optional(),
      })
    )
    .max(50)
    .optional(),
  deliveryFee: money.nullable().optional(),
  customizationFee: money.optional(),
  discount: money.optional(),
  extraLines: z.array(z.object({ label: required(120, 'Libellé'), amount: z.number().int().min(-100_000_000).max(100_000_000) })).max(10).optional(),
  confirm: z.boolean().default(false), // fige le montant final communiqué au client
  reason: text(300, 'Le motif').default(''),
});

export const customRequestInput = z.object({
  status: z.enum(Object.keys(CUSTOM_STATUS)).optional(),
  proposedPrice: money.nullable().optional(),
  proposedDelay: text(200, 'Le délai').optional(),
});

export const paymentInput = z.object({
  amount: z.number().int().min(1, 'Montant invalide.').max(100_000_000),
  receivedAt: z.coerce.date(),
  method: required(80, 'Moyen de paiement'),
  transactionRef: text(120, 'La référence de transaction').default(''),
  note: text(500, 'La note').default(''),
  refund: z.boolean().default(false),
});

export const paymentStatusInput = z.object({
  paymentStatus: z.enum(['non_paye', 'a_verifier']), // « Payé / vérifié » s'obtient en enregistrant les fonds reçus
});

export const contactFlagInput = z.object({ whatsappContacted: z.boolean() });
export const noteInput = z.object({ text: required(2000, 'Note') });

export const zoneInput = z.object({
  name: required(100, 'Nom de la zone'),
  description: text(400, 'La description').default(''),
  fee: money.nullable().default(null), // vide = frais à confirmer
  delay: text(120, 'Le délai').default(''),
  active: z.boolean().default(true),
  order: z.number().int().min(0).max(10000).default(0),
});
export const zoneUpdate = zoneInput.partial();

export const messageUpdateInput = z.object({
  status: z.enum(['nouveau', 'lu', 'traite']).optional(),
  note: text(2000, 'La note').optional(),
});

export const visitInput = z.object({
  path: z.string().trim().max(300).regex(/^\//, 'Chemin invalide.'),
  sid: z.string().trim().regex(/^[a-z0-9]{8,40}$/i).optional(),
  referrer: z.string().trim().max(500).optional().default(''),
  source: z.string().trim().max(60).optional().default(''), // utm_source éventuel
  newSession: z.boolean().optional().default(false),
});

export const eventInput = z.object({
  type: z.enum(['add_to_cart', 'whatsapp_click', 'checkout_start']),
  productId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
});
