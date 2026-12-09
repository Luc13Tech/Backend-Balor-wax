// Chemin : src/controllers/stats.controller.js
// Mesure d'audience (sans cookie) et tableau de bord de l'administration.
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { VisitDaily, VisitFingerprint } from '../models/Visit.js';
import { Order, ORDER_STATUS } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Message } from '../models/Message.js';

const t = mongoose.trusted;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|lighthouse|headless/i;

const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

// Appelé par le site à chaque page vue
export async function recordVisit(req, res) {
  res.status(204).end();
  try {
    const ua = req.get('user-agent') || '';
    if (!ua || BOT.test(ua)) return;
    const day = dayKey();
    // Empreinte anonyme : non réversible et différente chaque jour
    const fp = crypto.createHmac('sha256', env.jwtSecret).update(`${day}|${req.ip}|${ua}`).digest('hex').slice(0, 32);
    let newVisitor = false;
    try {
      await VisitFingerprint.create({ key: `${day}:${fp}` });
      newVisitor = true;
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
    const page = req.body.path.split('?')[0].replace(/\./g, '·').slice(0, 80) || '/';
    await VisitDaily.updateOne(
      { day },
      { $inc: { views: 1, visitors: newVisitor ? 1 : 0, [`pages.${page.replace(/\$/g, '')}`]: 1 } },
      { upsert: true }
    );
  } catch (err) {
    console.error('[BALOR WAX] Visite non enregistrée :', err.message);
  }
}

export const dashboardQuery = z.object({ days: z.coerce.number().int().refine((v) => [7, 30, 90, 365].includes(v)).default(30) });

export async function dashboard(req, res) {
  const { days } = req.validQuery;
  const since = new Date(Date.now() - (days - 1) * 24 * 3600 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  const sinceKey = dayKey(since);

  const [visits, orders, byStatus, revenue, topViewed, byCategory, lowStock, newMessages] = await Promise.all([
    VisitDaily.find({ day: t({ $gte: sinceKey }) }).sort({ day: 1 }).lean(),
    Order.aggregate([
      { $match: { createdAt: t({ $gte: since }) } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    ]),
    Order.aggregate([{ $match: { createdAt: t({ $gte: since }) } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    // Fonds vérifiés et enregistrés sur la période (remboursements déduits)
    Order.aggregate([
      { $unwind: '$payments' },
      { $match: { 'payments.receivedAt': t({ $gte: since }) } },
      { $group: { _id: null, total: { $sum: '$payments.amount' } } },
    ]),
    Product.find({ published: true }).sort({ views: -1 }).limit(5).select('name slug views sold images').lean(),
    Order.aggregate([
      { $match: { createdAt: t({ $gte: since }), status: t({ $in: ['preparation', 'livraison', 'livree'] }) } },
      { $unwind: '$items' },
      { $match: { 'items.removed': { $ne: true } } },
      { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } },
      { $lookup: { from: 'categories', localField: 'p.category', foreignField: '_id', as: 'c' } },
      { $group: { _id: { $ifNull: [{ $arrayElemAt: ['$c.name', 0] }, 'Sans catégorie'] }, quantity: { $sum: '$items.quantity' } } },
      { $sort: { quantity: -1 } },
    ]),
    Product.find({ $or: [{ availability: 'stock_faible' }, { 'variants.availability': 'stock_faible' }, { availability: 'epuise', published: true }] })
      .sort({ totalStock: 1 })
      .limit(8)
      .select('name totalStock availability images')
      .lean(),
    Message.countDocuments({ status: 'nouveau' }),
  ]);

  // Série jour par jour (les jours sans activité valent 0)
  const visitsBy = Object.fromEntries(visits.map((v) => [v.day, v]));
  const ordersBy = Object.fromEntries(orders.map((o) => [o._id, o.n]));
  const series = [];
  for (let i = 0; i < days; i += 1) {
    const key = dayKey(new Date(since.getTime() + i * 24 * 3600 * 1000));
    series.push({ day: key, visitors: visitsBy[key]?.visitors || 0, views: visitsBy[key]?.views || 0, orders: ordersBy[key] || 0 });
  }

  const pages = {};
  for (const v of visits) for (const [p, n] of Object.entries(v.pages || {})) pages[p] = (pages[p] || 0) + n;
  const statusCounts = Object.fromEntries(Object.keys(ORDER_STATUS).map((s) => [s, byStatus.find((b) => b._id === s)?.n || 0]));

  res.json({
    period: { days, since: sinceKey },
    kpis: {
      visitors: series.reduce((s, d) => s + d.visitors, 0),
      views: series.reduce((s, d) => s + d.views, 0),
      orders: series.reduce((s, d) => s + d.orders, 0),
      revenue: revenue[0]?.total || 0,
      awaitingPayment: await Order.countDocuments({ status: 'attente_paiement' }),
      awaitingStock: await Order.countDocuments({ status: 'attente_stock' }),
      newMessages,
    },
    series,
    statusCounts: Object.entries(statusCounts).map(([k, n]) => ({ status: k, label: ORDER_STATUS[k], count: n })),
    topPages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([path, views]) => ({ path: path.replace(/·/g, '.'), views })),
    topProducts: topViewed.map((p) => ({ name: p.name, slug: p.slug, views: p.views, sold: p.sold, image: p.images?.[0]?.url || null })),
    salesByCategory: byCategory.map((c) => ({ category: c._id, quantity: c.quantity })),
    stockAlerts: lowStock.map((p) => ({ id: p._id, name: p.name, totalStock: p.totalStock, availability: p.availability, image: p.images?.[0]?.url || null })),
  });
}
