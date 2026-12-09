// Chemin : src/controllers/orders.admin.controller.js
// Gestion des commandes par l'administratrice : vérification du stock, montant final,
// paiements vérifiés manuellement, statuts, notes internes, historique, messages types.
import mongoose from 'mongoose';
import { Order, ORDER_STATUS, PAYMENT_STATUS, CUSTOM_STATUS } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Settings } from '../models/Settings.js';
import { Message } from '../models/Message.js';
import { audit } from '../utils/audit.js';
import { escapeRegex } from '../utils/slug.js';
import { digits, phoneKey, waLink, renderTemplate, money } from '../utils/format.js';
import { messageVars } from './orders.public.controller.js';
import { badRequest, notFound } from '../utils/HttpError.js';

const t = mongoose.trusted;

// Passages de statut autorisés
const TRANSITIONS = {
  attente_stock: ['attente_paiement', 'annulee'],
  attente_paiement: ['attente_stock', 'preparation', 'annulee'],
  preparation: ['livraison', 'annulee'],
  livraison: ['livree', 'preparation', 'annulee'],
  livree: [],
  annulee: [],
};

const EDITABLE_AMOUNTS = ['attente_stock', 'attente_paiement'];

const TEMPLATE_LABELS = {
  reception: 'Réception de la demande',
  stockConfirme: 'Confirmation du stock',
  montantDepot: 'Montant et instructions de dépôt',
  paiementConfirme: 'Confirmation du paiement',
  preparation: 'Commande en préparation',
  expedition: 'Remise au livreur',
  livraison: 'Commande livrée',
};

function who(req) {
  return req.admin.email;
}

async function staleDate() {
  const settings = await Settings.getMain();
  return new Date(Date.now() - settings.order.staleAfterDays * 24 * 3600 * 1000);
}

async function buildFilter(q) {
  const filter = {};
  if (q.status) filter.status = q.status;
  if (q.paymentStatus) filter.paymentStatus = q.paymentStatus;
  if (q.type) filter.type = q.type;
  if (q.from || q.to) {
    const range = {};
    if (q.from) range.$gte = new Date(`${q.from}T00:00:00Z`);
    if (q.to) range.$lte = new Date(`${q.to}T23:59:59Z`);
    filter.createdAt = t(range);
  }
  if (q.flag === 'a_contacter') {
    filter.whatsappContacted = false;
    filter.status = t({ $nin: ['annulee', 'livree'] });
  }
  if (q.flag === 'a_relancer') {
    filter.status = t({ $in: ['attente_stock', 'attente_paiement'] });
    filter.updatedAt = t({ $lte: await staleDate() });
  }
  if (q.flag === 'non_vues') filter.seenAt = null;
  if (q.q) {
    const d = digits(q.q);
    const rx = t({ $regex: escapeRegex(q.q), $options: 'i' });
    filter.$or = [{ ref: rx }, { 'customer.fullName': rx }];
    if (d.length >= 6) filter.$or.push({ 'customer.phoneKey': phoneKey(d) });
  }
  return filter;
}

function summary(o, staleBefore) {
  return {
    id: o._id,
    ref: o.ref,
    type: o.type,
    createdAt: o.createdAt,
    customer: { fullName: o.customer.fullName, phone: o.customer.phone },
    city: o.address.city,
    itemsCount: o.items.filter((i) => !i.removed).reduce((s, i) => s + i.quantity, 0),
    itemsTotal: o.itemsTotal,
    confirmedTotal: o.amounts?.confirmedTotal ?? null,
    amountReceived: o.amountReceived,
    status: o.status,
    statusLabel: ORDER_STATUS[o.status],
    paymentStatus: o.paymentStatus,
    paymentStatusLabel: PAYMENT_STATUS[o.paymentStatus],
    whatsappContacted: o.whatsappContacted,
    unseen: !o.seenAt,
    stale: ['attente_stock', 'attente_paiement'].includes(o.status) && o.updatedAt <= staleBefore,
  };
}

export async function listOrders(req, res) {
  const q = req.validQuery;
  const filter = await buildFilter(q);
  const staleBefore = await staleDate();
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items: items.map((o) => summary(o, staleBefore)), total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) });
}

function detail(order, settings) {
  const o = order.toObject();
  const vars = messageVars(order, settings);
  const clientNumber = order.customer.whatsapp || order.customer.phone;
  return {
    ...o,
    statusLabel: ORDER_STATUS[o.status],
    paymentStatusLabel: PAYMENT_STATUS[o.paymentStatus],
    customRequestStatusLabel: CUSTOM_STATUS[o.customRequest?.status],
    allowedTransitions: TRANSITIONS[o.status].map((s) => ({ value: s, label: ORDER_STATUS[s] })),
    amountsEditable: EDITABLE_AMOUNTS.includes(o.status),
    computedTotal: totalOf(order),
    currency: settings.catalog.currencyLabel,
    whatsappChatUrl: waLink(clientNumber, ''),
    templates: Object.entries(TEMPLATE_LABELS).map(([key, label]) => {
      const text = renderTemplate(settings.order.templates?.[key], vars);
      return { key, label, text, url: waLink(clientNumber, text) };
    }),
  };
}

export async function getOrder(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  if (!order.seenAt) {
    order.seenAt = new Date();
    await order.save({ timestamps: false });
  }
  const settings = await Settings.getMain();
  res.json({ item: detail(order, settings) });
}

function totalOf(order) {
  const a = order.amounts;
  const extras = (a.extraLines || []).reduce((s, l) => s + l.amount, 0);
  return order.computeItemsTotal() + (a.deliveryFee ?? 0) + (a.customizationFee || 0) - (a.discount || 0) + extras;
}

async function respond(req, res, order, action, details = {}) {
  await audit(req, action, { target: order.ref, details });
  const settings = await Settings.getMain();
  res.json({ item: detail(order, settings) });
}

// Lignes, frais de livraison, personnalisation, remise ; « confirm » fige le montant à régler
export async function updateAmounts(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  if (!EDITABLE_AMOUNTS.includes(order.status)) throw badRequest('Le montant ne peut plus être modifié à ce stade de la commande.');
  if (order.amountReceived > 0) throw badRequest('Un paiement a déjà été enregistré : enregistrez un remboursement avant de modifier le montant.');

  const before = { itemsTotal: order.computeItemsTotal(), total: order.amounts.confirmedTotal };
  const b = req.body;

  for (const line of b.lines || []) {
    const item = order.items.id(line.id);
    if (!item) throw badRequest('Ligne de commande introuvable.');
    if (line.quantity !== undefined) {
      item.quantity = line.quantity;
      item.removed = line.quantity === 0;
    }
    if (line.unitPrice !== undefined) item.unitPrice = line.unitPrice;
  }
  if (b.deliveryFee !== undefined) order.amounts.deliveryFee = b.deliveryFee;
  if (b.customizationFee !== undefined) order.amounts.customizationFee = b.customizationFee;
  if (b.discount !== undefined) order.amounts.discount = b.discount;
  if (b.extraLines !== undefined) order.amounts.extraLines = b.extraLines;

  order.itemsTotal = order.computeItemsTotal();
  order.hasPriceOnRequest = order.activeItems().some((i) => i.unitPrice === null);

  if (b.confirm) {
    if (order.activeItems().length === 0 && !order.customRequest.description) throw badRequest('La commande ne contient plus aucun article.');
    if (order.hasPriceOnRequest) throw badRequest('Indiquez le prix de chaque article « sur demande » avant de confirmer le montant.');
    if (order.amounts.deliveryFee === null) throw badRequest('Indiquez les frais de livraison (0 si offerts) avant de confirmer le montant.');
    if (order.type === 'personnalisee' && order.customRequest.status !== 'acceptee') {
      throw badRequest('La demande personnalisée doit d’abord être acceptée par le client (prix et délai).');
    }
    const total = totalOf(order);
    if (total < 0) throw badRequest('Le montant final ne peut pas être négatif.');
    order.amounts.confirmedTotal = total;
    order.amounts.confirmedAt = new Date();
    order.amounts.confirmedBy = who(req);
  } else {
    // Toute modification après confirmation exige une nouvelle confirmation
    order.amounts.confirmedTotal = null;
    order.amounts.confirmedAt = null;
  }

  order.log(who(req), b.confirm ? 'montant_confirme' : 'montant_modifie', {
    avant: before,
    apres: { itemsTotal: order.itemsTotal, total: order.amounts.confirmedTotal },
    motif: b.reason,
  });
  await order.save();
  await respond(req, res, order, b.confirm ? 'commande_montant_confirme' : 'commande_montant_modifie', { total: order.amounts.confirmedTotal });
}

export async function updateCustomRequest(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  if (order.type !== 'personnalisee') throw badRequest('Cette commande ne comporte pas de demande personnalisée.');
  const before = order.customRequest.status;
  Object.assign(order.customRequest, req.body);
  if (req.body.proposedPrice !== undefined && req.body.proposedPrice !== null) order.amounts.customizationFee = req.body.proposedPrice;
  order.log(who(req), 'personnalisation_mise_a_jour', { avant: before, apres: order.customRequest.status, prix: order.customRequest.proposedPrice, delai: order.customRequest.proposedDelay });
  await order.save();
  await respond(req, res, order, 'commande_personnalisation', { statut: order.customRequest.status });
}

function paymentStatusFor(order) {
  if (order.payments.some((p) => p.amount < 0) && order.amountReceived <= 0) return 'rembourse';
  if (order.amountReceived <= 0) return order.paymentStatus === 'a_verifier' ? 'a_verifier' : 'non_paye';
  const total = order.amounts.confirmedTotal;
  if (total !== null && order.amountReceived >= total) return 'paye';
  return 'partiel';
}

// Enregistrement de fonds reçus APRÈS vérification sur le compte (ou d'un remboursement)
export async function addPayment(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  if (order.amounts.confirmedTotal === null) throw badRequest('Confirmez d’abord le montant à régler.');
  if (order.status === 'annulee' && !req.body.refund) throw badRequest('Commande annulée : seul un remboursement peut être enregistré.');
  const { refund, ...p } = req.body;
  if (refund && p.amount > order.amountReceived) throw badRequest('Le remboursement dépasse le montant reçu.');

  order.payments.push({ ...p, amount: refund ? -p.amount : p.amount, recordedBy: who(req) });
  order.recomputePayments();
  const before = order.paymentStatus;
  order.paymentStatus = paymentStatusFor(order);
  order.log(who(req), refund ? 'remboursement_enregistre' : 'paiement_enregistre', {
    montant: p.amount,
    moyen: p.method,
    reference: p.transactionRef,
    recu_total: order.amountReceived,
    statut: PAYMENT_STATUS[order.paymentStatus],
  });
  if (before !== 'paye' && order.paymentStatus === 'paye') {
    order.log(who(req), 'paiement_verifie', { label: 'Paiement vérifié' }, true);
  }
  await order.save();
  await respond(req, res, order, refund ? 'commande_remboursement' : 'commande_paiement', { montant: p.amount });
}

export async function removePayment(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  if (['preparation', 'livraison', 'livree'].includes(order.status)) {
    throw badRequest('La commande est déjà lancée : enregistrez un remboursement plutôt que de supprimer le paiement.');
  }
  const pay = order.payments.id(req.params.paymentId);
  if (!pay) throw notFound('Paiement introuvable.');
  const removed = { montant: pay.amount, moyen: pay.method, reference: pay.transactionRef };
  pay.deleteOne();
  order.recomputePayments();
  order.paymentStatus = paymentStatusFor(order);
  order.log(who(req), 'paiement_supprime', removed);
  await order.save();
  await respond(req, res, order, 'commande_paiement_supprime', removed);
}

// « À vérifier » (le client annonce avoir payé) ou retour à « Non payé » ; jamais « Payé » sans fonds enregistrés
export async function setPaymentStatus(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  if (order.amountReceived > 0) throw badRequest('Des fonds sont déjà enregistrés : le statut est calculé à partir des paiements.');
  const before = order.paymentStatus;
  order.paymentStatus = req.body.paymentStatus;
  order.log(who(req), 'statut_paiement', { avant: PAYMENT_STATUS[before], apres: PAYMENT_STATUS[order.paymentStatus] });
  await order.save();
  await respond(req, res, order, 'commande_statut_paiement', { statut: order.paymentStatus });
}

async function moveStock(order, direction) {
  const warnings = [];
  for (const item of order.activeItems()) {
    if (!item.product) continue;
    // eslint-disable-next-line no-await-in-loop
    const product = await Product.findById(item.product);
    if (!product) {
      warnings.push(`« ${item.name} » n’existe plus dans le catalogue : stock non modifié.`);
      continue;
    }
    const target = item.variantId ? product.variants.id(item.variantId) : product;
    if (!target) {
      warnings.push(`La variante « ${item.variantLabel} » de « ${item.name} » n’existe plus : stock non modifié.`);
      continue;
    }
    if (product.trackStock && !product.madeToOrder) {
      if (direction < 0 && (target.stock || 0) < item.quantity) {
        warnings.push(`Stock insuffisant pour « ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ''} » : ${target.stock || 0} en stock pour ${item.quantity} commandé(s).`);
      }
      target.stock = Math.max(0, (target.stock || 0) + direction * item.quantity);
    }
    product.sold = Math.max(0, (product.sold || 0) - direction * item.quantity);
    // eslint-disable-next-line no-await-in-loop
    await product.save();
  }
  return warnings;
}

export async function updateStatus(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  const { status: next, reason } = req.body;
  const current = order.status;
  if (next === current) throw badRequest('La commande a déjà ce statut.');
  if (!TRANSITIONS[current].includes(next)) {
    throw badRequest(`Passage impossible de « ${ORDER_STATUS[current]} » à « ${ORDER_STATUS[next]} ».`);
  }

  let warnings = [];
  if (next === 'attente_paiement') {
    if (order.amounts.confirmedTotal === null) throw badRequest('Confirmez d’abord le montant à régler (articles, livraison, personnalisation).');
  }
  if (next === 'preparation' && current === 'attente_paiement') {
    // Règle du cahier : jamais de préparation sans stock validé et paiement intégral vérifié
    if (order.paymentStatus !== 'paye' || order.amountReceived < order.amounts.confirmedTotal) {
      throw badRequest(`Paiement intégral non vérifié : ${money(order.amountReceived)} reçus sur ${money(order.amounts.confirmedTotal)}.`);
    }
    if (!order.stockDeducted) {
      warnings = await moveStock(order, -1);
      order.stockDeducted = true;
    }
  }
  if (next === 'annulee') {
    if (!reason) throw badRequest('Indiquez le motif de l’annulation.');
    order.cancelReason = reason;
    if (order.stockDeducted) {
      warnings = await moveStock(order, +1);
      order.stockDeducted = false;
    }
  }
  if (next === 'livree') order.deliveredAt = new Date();

  order.status = next;
  order.log(who(req), 'statut_commande', { avant: ORDER_STATUS[current], apres: ORDER_STATUS[next], motif: reason, label: ORDER_STATUS[next], alertes: warnings }, true);
  await order.save();

  await audit(req, 'commande_statut', { target: order.ref, details: { avant: current, apres: next } });
  const settings = await Settings.getMain();
  res.json({ item: detail(order, settings), warnings });
}

export async function setContacted(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  order.whatsappContacted = req.body.whatsappContacted;
  order.log(who(req), req.body.whatsappContacted ? 'contact_whatsapp_confirme' : 'contact_whatsapp_a_effectuer');
  await order.save();
  await respond(req, res, order, 'commande_contact', { contacte: order.whatsappContacted });
}

export async function addNote(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  order.notes.push({ text: req.body.text, by: who(req) });
  order.log(who(req), 'note_ajoutee');
  await order.save();
  await respond(req, res, order, 'commande_note');
}

// Trace dans l'historique qu'un message type a été préparé dans WhatsApp
export async function logTemplate(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Commande introuvable.');
  const label = TEMPLATE_LABELS[req.params.key];
  if (!label) throw badRequest('Message type inconnu.');
  order.log(who(req), 'message_whatsapp_prepare', { message: label });
  await order.save();
  res.json({ ok: true });
}

// Compteurs pour les pastilles de l'administration
export async function notifications(_req, res) {
  const staleBefore = await staleDate();
  const [nonVues, aContacter, aRelancer, attentePaiement, aVerifier, messages, stockFaible] = await Promise.all([
    Order.countDocuments({ seenAt: null }),
    Order.countDocuments({ whatsappContacted: false, status: t({ $nin: ['annulee', 'livree'] }) }),
    Order.countDocuments({ status: t({ $in: ['attente_stock', 'attente_paiement'] }), updatedAt: t({ $lte: staleBefore }) }),
    Order.countDocuments({ status: 'attente_paiement' }),
    Order.countDocuments({ paymentStatus: 'a_verifier' }),
    Message.countDocuments({ status: 'nouveau' }),
    Product.countDocuments({ $or: [{ availability: 'stock_faible' }, { 'variants.availability': 'stock_faible' }] }),
  ]);
  res.json({ nonVues, aContacter, aRelancer, attentePaiement, aVerifier, messages, stockFaible });
}

// Export CSV (séparateur « ; », lisible par Excel)
export async function exportCsv(req, res) {
  const filter = await buildFilter(req.validQuery);
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(5000).lean();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Référence', 'Date', 'Type', 'Client', 'Téléphone', 'Ville', 'Quartier', 'Articles', 'Total produits', 'Livraison', 'Montant confirmé', 'Montant reçu', 'Statut', 'Paiement'];
  const rows = orders.map((o) => [
    o.ref,
    new Date(o.createdAt).toISOString().slice(0, 10),
    o.type === 'personnalisee' ? 'Personnalisée' : 'Standard',
    o.customer.fullName,
    o.customer.phone,
    o.address.city,
    o.address.district,
    o.items.filter((i) => !i.removed).map((i) => `${i.quantity} x ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ''}`).join(' | '),
    o.itemsTotal,
    o.amounts?.deliveryFee ?? '',
    o.amounts?.confirmedTotal ?? '',
    o.amountReceived,
    ORDER_STATUS[o.status],
    PAYMENT_STATUS[o.paymentStatus],
  ]);
  const csv = '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="commandes-balor-wax-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
}
