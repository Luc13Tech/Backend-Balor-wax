// Chemin : src/controllers/orders.public.controller.js
// Parcours client : enregistrement de la demande AVANT l'ouverture de WhatsApp,
// message prérempli identique à la demande enregistrée, suivi par référence + téléphone.
import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Order, ORDER_STATUS, PAYMENT_STATUS } from '../models/Order.js';
import { DeliveryZone } from '../models/DeliveryZone.js';
import { Counter } from '../models/Counter.js';
import { Settings } from '../models/Settings.js';
import { env } from '../config/env.js';
import { baseFilter } from './catalog.controller.js';
import { AVAILABILITY } from '../utils/availability.js';
import { money, phoneKey, waLink, renderTemplate, formatAddress, formatItems } from '../utils/format.js';
import { uploadCustomerImages } from '../utils/uploads.js';
import { notifyNewOrder } from '../utils/notify.js';
import { badRequest, notFound, HttpError } from '../utils/HttpError.js';

const t = mongoose.trusted;

async function nextRef() {
  const year = new Date().getFullYear();
  const seq = await Counter.next(`commande-${year}`);
  return `BW-${year}-${String(seq).padStart(4, '0')}`;
}

export function trackingUrl(ref) {
  return env.siteUrl ? `${env.siteUrl}/suivi?ref=${encodeURIComponent(ref)}` : '';
}

// Variables communes à tous les messages (client et administratrice)
export function messageVars(order, settings) {
  const currency = settings.catalog.currencyLabel;
  const items = order.items.filter((i) => !i.removed && i.quantity > 0);
  const accounts = (settings.order.depositAccounts || []).filter((a) => a.active && a.number);
  return {
    ref: order.ref,
    nom: order.customer.fullName,
    telephone: order.customer.phone,
    articles: formatItems(items, currency),
    total_produits: money(order.itemsTotal, currency) + (order.hasPriceOnRequest ? ' (hors articles sur demande)' : ''),
    zone: order.zone?.name || 'à préciser',
    frais_livraison: money(order.amounts?.deliveryFee ?? order.zone?.fee ?? null, currency),
    montant: money(order.amounts?.confirmedTotal ?? null, currency),
    numero: accounts.map((a) => [a.operator, a.number].filter(Boolean).join(' : ') + (a.beneficiary ? ` (${a.beneficiary})` : '')).join('\n'),
    beneficiaire: accounts.map((a) => a.beneficiary).filter(Boolean).join(', '),
    instructions: settings.order.depositInstructions,
    adresse: formatAddress(order.address, order.deliveryInstructions),
    personnalisation: order.customRequest?.description ? `\nDemande personnalisée : ${order.customRequest.description}\n` : '',
    suivi: trackingUrl(order.ref),
    statut: ORDER_STATUS[order.status],
  };
}

// Envoi des photos d'une demande personnalisée (avant la validation de la demande)
export async function uploadImages(req, res) {
  if (!req.files?.length) throw badRequest('Aucune image reçue.');
  const items = await uploadCustomerImages(req.files);
  res.status(201).json({ items });
}

export async function listZones(_req, res) {
  const zones = await DeliveryZone.find({ active: true }).sort({ order: 1, name: 1 }).lean();
  res.set('Cache-Control', 'public, max-age=120');
  res.json({ items: zones.map((z) => ({ id: z._id, name: z.name, description: z.description, fee: z.fee, delay: z.delay })) });
}

export async function createOrder(req, res) {
  const body = req.body;
  // Robot détecté : réponse neutre, rien n'est enregistré
  if (body.website) return res.status(202).json({ ok: true });

  const settings = await Settings.getMain();
  if (!settings.order.whatsappEnabled) throw new HttpError(503, 'Les commandes sont momentanément suspendues.');
  if (!settings.order.customRequestsEnabled && body.customRequest.description) {
    throw badRequest('Les demandes personnalisées ne sont pas proposées pour le moment.');
  }
  const showPrices = settings.catalog.showPrices;
  const currency = settings.catalog.currencyLabel;

  // 1. Contrôle des articles à partir du catalogue (les prix envoyés par le navigateur sont ignorés)
  const ids = [...new Set(body.items.map((i) => i.productId))];
  const base = await baseFilter();
  const products = ids.length ? await Product.find({ $and: [base, { _id: t({ $in: ids }) }] }) : [];
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const problems = [];
  const items = [];
  for (const line of body.items) {
    const p = byId.get(line.productId);
    if (!p) {
      problems.push('Un article n’est plus proposé. Retirez-le du panier.');
      continue;
    }
    let variant = null;
    if (p.hasVariants) {
      variant = line.variantId ? p.variants.id(line.variantId) : null;
      if (!variant || !variant.active) {
        problems.push(`« ${p.name} » : choisissez une variante disponible.`);
        continue;
      }
    }
    const availability = variant ? variant.availability : p.availability;
    if (availability === AVAILABILITY.EPUISE) {
      problems.push(`« ${p.name}${variant ? ` (${variant.label})` : ''} » est épuisé.`);
      continue;
    }
    if (line.quantity > p.maxPerOrder) {
      problems.push(`« ${p.name} » : ${p.maxPerOrder} pièce(s) au maximum par demande.`);
      continue;
    }
    const rawPrice = variant && typeof variant.price === 'number' ? variant.price : p.price;
    const unitPrice = showPrices && !p.priceOnRequest && typeof rawPrice === 'number' ? rawPrice : null;
    items.push({
      product: p._id,
      variantId: variant ? variant._id : null,
      name: p.name,
      slug: p.slug,
      variantLabel: variant ? variant.label : '',
      sku: (variant && variant.sku) || p.sku,
      image: (variant && variant.imageIndex !== null && p.images[variant.imageIndex]?.url) || p.images[0]?.url || '',
      unitPrice,
      quantity: line.quantity,
      availabilityAtOrder: availability,
      stockAtOrder: p.trackStock ? (variant ? variant.stock : p.stock) : null,
    });
  }
  if (problems.length) throw badRequest('Certains articles du panier doivent être revus.', problems.map((m) => ({ champ: 'items', message: m })));

  // 2. Zone de livraison (facultative : sinon les frais sont confirmés par l'administratrice)
  let zone = { id: null, name: '', fee: null, delay: '' };
  if (body.zoneId) {
    const z = await DeliveryZone.findOne({ _id: body.zoneId, active: true }).lean();
    if (!z) throw badRequest('Zone de livraison introuvable. Choisissez-en une autre.');
    zone = { id: z._id, name: z.name, fee: z.fee, delay: z.delay };
  }

  // 3. Enregistrement (référence unique) — WhatsApp ne s'ouvre qu'après cette étape
  const order = new Order({
    ref: await nextRef(),
    type: body.customRequest.description ? 'personnalisee' : 'standard',
    customer: { ...body.customer, phoneKey: phoneKey(body.customer.phone) },
    address: body.address,
    deliveryInstructions: body.deliveryInstructions,
    note: body.note,
    zone,
    customRequest: { description: body.customRequest.description, images: body.customRequest.images },
    items,
    consentAt: new Date(),
  });
  order.itemsTotal = order.computeItemsTotal();
  order.hasPriceOnRequest = items.some((i) => i.unitPrice === null);
  order.amounts.deliveryFee = zone.fee;

  const vars = messageVars(order, settings);
  order.whatsappMessage = renderTemplate(settings.order.customerMessageTemplate, vars);
  order.log('client', 'demande_enregistree', { articles: items.length }, true);
  await order.save();

  notifyNewOrder(order, currency); // en arrière-plan

  res.status(201).json({
    ref: order.ref,
    status: order.status,
    statusLabel: ORDER_STATUS[order.status],
    itemsTotal: order.itemsTotal,
    hasPriceOnRequest: order.hasPriceOnRequest,
    deliveryFee: zone.fee,
    currency,
    whatsappNumber: settings.order.whatsappNumber,
    whatsappUrl: waLink(settings.order.whatsappNumber, order.whatsappMessage),
    message: order.whatsappMessage,
    trackingUrl: trackingUrl(order.ref),
  });
}

// Suivi : référence ET téléphone exigés ; aucune donnée personnelle renvoyée
export async function track(req, res) {
  const { ref, phone } = req.body;
  const order = await Order.findOne({ ref }).lean();
  if (!order || order.customer.phoneKey !== phoneKey(phone)) {
    throw notFound('Aucune commande ne correspond à cette référence et à ce numéro.');
  }
  const settings = await Settings.getMain();
  res.set('Cache-Control', 'no-store');
  res.json({
    ref: order.ref,
    createdAt: order.createdAt,
    status: order.status,
    statusLabel: ORDER_STATUS[order.status],
    paymentStatus: order.paymentStatus,
    paymentStatusLabel: PAYMENT_STATUS[order.paymentStatus],
    items: order.items.filter((i) => !i.removed && i.quantity > 0).map((i) => ({ name: i.name, variantLabel: i.variantLabel, quantity: i.quantity, image: i.image })),
    confirmedTotal: order.amounts?.confirmedTotal ?? null,
    zone: order.zone?.name || '',
    currency: settings.catalog.currencyLabel,
    steps: order.history.filter((h) => h.public).map((h) => ({ at: h.at, action: h.action, label: h.details?.label || '' })),
    cancelReason: order.status === 'annulee' ? order.cancelReason : '',
    whatsappUrl: waLink(settings.order.whatsappNumber, `Bonjour BALOR WAX, je vous contacte au sujet de ma commande ${order.ref}.`),
  });
}
