// Chemin : src/controllers/customers.controller.js
// Clients : regroupés à partir des commandes (même numéro de téléphone = même client).
// Aucun compte client n'est créé : ces informations ne servent qu'au suivi des commandes.
import mongoose from 'mongoose';
import { z } from 'zod';
import { Order, ORDER_STATUS, PAYMENT_STATUS } from '../models/Order.js';
import { escapeRegex } from '../utils/slug.js';
import { digits, phoneKey, waLink } from '../utils/format.js';
import { notFound } from '../utils/HttpError.js';

const t = mongoose.trusted;

export const customersQuery = z.object({
  q: z.string().trim().max(80).optional(),
  sort: z.enum(['recent', 'commandes', 'montant', 'nom']).default('recent'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(25),
});

const SORTS = { recent: { lastOrderAt: -1 }, commandes: { orders: -1 }, montant: { paid: -1 }, nom: { name: 1 } };

export async function listCustomers(req, res) {
  const { q, sort, page, limit } = req.validQuery;
  const match = {};
  if (q) {
    const d = digits(q);
    const rx = t({ $regex: escapeRegex(q), $options: 'i' });
    match.$or = [{ 'customer.fullName': rx }, { 'address.city': rx }];
    if (d.length >= 6) match.$or.push({ 'customer.phoneKey': phoneKey(d) });
  }
  const pipeline = [
    { $match: match },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$customer.phoneKey',
        name: { $first: '$customer.fullName' },
        phone: { $first: '$customer.phone' },
        whatsapp: { $first: '$customer.whatsapp' },
        city: { $first: '$address.city' },
        district: { $first: '$address.district' },
        orders: { $sum: 1 },
        delivered: { $sum: { $cond: [{ $eq: ['$status', 'livree'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'annulee'] }, 1, 0] } },
        custom: { $sum: { $cond: [{ $eq: ['$type', 'personnalisee'] }, 1, 0] } },
        paid: { $sum: '$amountReceived' },
        lastOrderAt: { $first: '$createdAt' },
        firstOrderAt: { $last: '$createdAt' },
        lastStatus: { $first: '$status' },
      },
    },
    { $sort: SORTS[sort] },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: 'n' }] } },
  ];
  const [result] = await Order.aggregate(pipeline);
  const total = result.total[0]?.n || 0;
  res.json({
    items: result.items.map((c) => ({
      key: c._id,
      ...c,
      _id: undefined,
      lastStatusLabel: ORDER_STATUS[c.lastStatus],
      whatsappUrl: waLink(c.whatsapp || c.phone, ''),
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}

export async function getCustomer(req, res) {
  const key = String(req.params.key || '');
  if (!/^\d{6,8}$/.test(key)) throw notFound('Client introuvable.');
  const orders = await Order.find({ 'customer.phoneKey': key }).sort({ createdAt: -1 }).lean();
  if (!orders.length) throw notFound('Client introuvable.');
  const last = orders[0];
  res.json({
    customer: {
      key,
      name: last.customer.fullName,
      phone: last.customer.phone,
      whatsapp: last.customer.whatsapp,
      address: last.address,
      whatsappUrl: waLink(last.customer.whatsapp || last.customer.phone, ''),
      orders: orders.length,
      paid: orders.reduce((s, o) => s + (o.amountReceived || 0), 0),
      firstOrderAt: orders[orders.length - 1].createdAt,
    },
    orders: orders.map((o) => ({
      id: o._id,
      ref: o.ref,
      type: o.type,
      createdAt: o.createdAt,
      items: o.items.filter((i) => !i.removed).map((i) => `${i.quantity} × ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ''}`),
      amount: o.amounts?.confirmedTotal ?? o.itemsTotal,
      amountReceived: o.amountReceived,
      status: o.status,
      statusLabel: ORDER_STATUS[o.status],
      paymentStatus: o.paymentStatus,
      paymentStatusLabel: PAYMENT_STATUS[o.paymentStatus],
    })),
  });
}
