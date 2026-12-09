// Chemin : src/controllers/stats.controller.js
// Mesure d'audience sans cookie ni donnée personnelle, et tableau de bord de l'administration :
// visiteurs (en ce moment, par jour), provenance, appareils, pages, produits vus et ajoutés
// au panier, commandes, montants vérifiés, clients, messages, stocks, activité récente.
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { VisitDaily, VisitFingerprint, VisitLive, ProductDaily } from '../models/Visit.js';
import { Order, ORDER_STATUS, PAYMENT_STATUS } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Message } from '../models/Message.js';
import { AuditLog } from '../models/AuditLog.js';

const t = mongoose.trusted;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|lighthouse|headless|curl|wget|python/i;
const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const safeKey = (k) => String(k).replace(/[.$]/g, '·').slice(0, 80) || 'inconnu';

export const SOURCE_LABELS = {
  direct: 'Accès direct',
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  google: 'Google',
  autres_moteurs: 'Autres moteurs de recherche',
  autres_sites: 'Autres sites',
  application: 'Application installée',
};
export const DEVICE_LABELS = { telephone: 'Téléphone', tablette: 'Tablette', ordinateur: 'Ordinateur' };

function sourceOf(referrer, utm, path) {
  const u = (utm || '').toLowerCase();
  if (u) {
    if (u.includes('whatsapp') || u === 'wa') return 'whatsapp';
    if (u.includes('facebook') || u === 'fb') return 'facebook';
    if (u.includes('instagram') || u === 'ig') return 'instagram';
    if (u.includes('tiktok')) return 'tiktok';
    if (u.includes('google')) return 'google';
    if (u === 'application') return 'application';
    return 'autres_sites';
  }
  if (path.includes('source=application')) return 'application';
  if (!referrer) return 'direct';
  let host = '';
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return 'direct';
  }
  const site = env.siteUrl ? new URL(env.siteUrl).hostname : '';
  if (site && host === site) return 'direct';
  if (/whatsapp|wa\.me|l\.wl\.co/.test(host)) return 'whatsapp';
  if (/facebook|fb\.com|fb\.me/.test(host)) return 'facebook';
  if (/instagram/.test(host)) return 'instagram';
  if (/tiktok/.test(host)) return 'tiktok';
  if (/google\./.test(host)) return 'google';
  if (/bing\.|yahoo\.|duckduckgo|qwant|ecosia/.test(host)) return 'autres_moteurs';
  return 'autres_sites';
}

function deviceOf(ua) {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return 'tablette';
  if (/mobi|iphone|android/i.test(ua)) return 'telephone';
  return 'ordinateur';
}

// Appelé par le site à chaque page vue
export async function recordVisit(req, res) {
  res.status(204).end();
  try {
    const ua = req.get('user-agent') || '';
    if (!ua || BOT.test(ua)) return;
    const day = dayKey();
    const { path, sid, referrer, source, newSession } = req.body;
    const device = deviceOf(ua);

    // Empreinte anonyme : non réversible et différente chaque jour (visiteurs uniques)
    const fp = crypto.createHmac('sha256', env.jwtSecret).update(`${day}|${req.ip}|${ua}`).digest('hex').slice(0, 32);
    let newVisitor = false;
    try {
      await VisitFingerprint.create({ key: `${day}:${fp}` });
      newVisitor = true;
    } catch (err) {
      if (err.code !== 11000) throw err;
    }

    const inc = { views: 1, [`pages.${safeKey(path.split('?')[0])}`]: 1 };
    if (newVisitor) {
      inc.visitors = 1;
      inc[`devices.${device}`] = 1;
    }
    if (newSession) {
      inc.sessions = 1;
      inc[`sources.${sourceOf(referrer, source, path)}`] = 1;
    }
    await VisitDaily.updateOne({ day }, { $inc: inc }, { upsert: true });
    if (sid) await VisitLive.updateOne({ sid }, { $set: { path: path.slice(0, 200), device, at: new Date() } }, { upsert: true });
  } catch (err) {
    console.error('[BALOR WAX] Visite non enregistrée :', err.message);
  }
}

// Ajout au panier, clic WhatsApp, début de commande
export async function recordEvent(req, res) {
  res.status(204).end();
  try {
    const ua = req.get('user-agent') || '';
    if (!ua || BOT.test(ua)) return;
    const day = dayKey();
    const { type, productId } = req.body;
    await VisitDaily.updateOne({ day }, { $inc: { [`events.${type}`]: 1 } }, { upsert: true });
    if (type === 'add_to_cart' && productId && (await Product.exists({ _id: productId, published: true }))) {
      await ProductDaily.updateOne({ day, product: productId }, { $inc: { cartAdds: 1 } }, { upsert: true });
    }
  } catch (err) {
    console.error('[BALOR WAX] Événement non enregistré :', err.message);
  }
}

// Vue d'une fiche produit (appelé par le catalogue)
export async function countProductView(productId) {
  try {
    await ProductDaily.updateOne({ day: dayKey(), product: productId }, { $inc: { views: 1 } }, { upsert: true });
  } catch {
    // sans conséquence
  }
}

export const dashboardQuery = z.object({ days: z.coerce.number().int().refine((v) => [7, 30, 90, 365].includes(v)).default(30) });

function sumMaps(docs, field) {
  const out = {};
  for (const d of docs) for (const [k, n] of Object.entries(d[field] || {})) out[k] = (out[k] || 0) + n;
  return out;
}

export async function dashboard(req, res) {
  const { days } = req.validQuery;
  const since = new Date(Date.now() - (days - 1) * 24 * 3600 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  const sinceKey = dayKey(since);
  const prevSince = new Date(since.getTime() - days * 24 * 3600 * 1000);
  const prevKey = dayKey(prevSince);
  const today = dayKey();

  const [visits, prevVisits, live, ordersByDay, byStatus, byPayment, revenue, prevRevenue, productStats, byCategory, lowStock, newMessages, customers, recentOrders, activity, counts] =
    await Promise.all([
      VisitDaily.find({ day: t({ $gte: sinceKey }) }).sort({ day: 1 }).lean(),
      VisitDaily.find({ day: t({ $gte: prevKey, $lt: sinceKey }) }).lean(),
      VisitLive.find({ at: t({ $gte: new Date(Date.now() - 5 * 60 * 1000) }) }).lean(),
      Order.aggregate([
        { $match: { createdAt: t({ $gte: since }) } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
      ]),
      Order.aggregate([{ $match: { createdAt: t({ $gte: since }) } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      Order.aggregate([{ $match: { createdAt: t({ $gte: since }) } }, { $group: { _id: '$paymentStatus', n: { $sum: 1 } } }]),
      Order.aggregate([{ $unwind: '$payments' }, { $match: { 'payments.receivedAt': t({ $gte: since }) } }, { $group: { _id: null, total: { $sum: '$payments.amount' } } }]),
      Order.aggregate([{ $unwind: '$payments' }, { $match: { 'payments.receivedAt': t({ $gte: prevSince, $lt: since }) } }, { $group: { _id: null, total: { $sum: '$payments.amount' } } }]),
      ProductDaily.aggregate([
        { $match: { day: t({ $gte: sinceKey }) } },
        { $group: { _id: '$product', views: { $sum: '$views' }, cartAdds: { $sum: '$cartAdds' } } },
        { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'p' } },
        { $unwind: '$p' },
        { $project: { name: '$p.name', slug: '$p.slug', image: { $arrayElemAt: ['$p.images.url', 0] }, views: 1, cartAdds: 1, sold: '$p.sold' } },
      ]),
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
      Order.aggregate([
        { $group: { _id: '$customer.phoneKey', first: { $min: '$createdAt' } } },
        { $group: { _id: null, total: { $sum: 1 }, nouveaux: { $sum: { $cond: [{ $gte: ['$first', since] }, 1, 0] } } } },
      ]),
      Order.find().sort({ createdAt: -1 }).limit(6).select('ref customer.fullName itemsTotal amounts.confirmedTotal status paymentStatus createdAt type').lean(),
      AuditLog.find({ action: t({ $nin: ['connexion_echec'] }) }).sort({ createdAt: -1 }).limit(10).select('action target adminEmail createdAt').lean(),
      Promise.all([
        Order.countDocuments({ status: 'attente_stock' }),
        Order.countDocuments({ status: 'attente_paiement' }),
        Order.countDocuments({ status: 'preparation' }),
        Order.countDocuments({ status: 'livraison' }),
        Order.countDocuments({ paymentStatus: 'a_verifier' }),
        Order.countDocuments({ whatsappContacted: false, status: t({ $nin: ['annulee', 'livree'] }) }),
        Product.countDocuments({ published: true }),
      ]),
    ]);

  // Série jour par jour (les jours sans activité valent 0)
  const visitsBy = Object.fromEntries(visits.map((v) => [v.day, v]));
  const ordersBy = Object.fromEntries(ordersByDay.map((o) => [o._id, o.n]));
  const series = [];
  for (let i = 0; i < days; i += 1) {
    const key = dayKey(new Date(since.getTime() + i * 24 * 3600 * 1000));
    series.push({ day: key, visitors: visitsBy[key]?.visitors || 0, views: visitsBy[key]?.views || 0, orders: ordersBy[key] || 0 });
  }
  const total = (list, f) => list.reduce((s, d) => s + (d[f] || 0), 0);
  const visitors = total(series, 'visitors');
  const prevVisitors = total(prevVisits, 'visitors');
  const orders = total(series, 'orders');
  const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
  const events = sumMaps(visits, 'events');
  const sources = sumMaps(visits, 'sources');
  const devices = sumMaps(visits, 'devices');
  const pages = sumMaps(visits, 'pages');
  const [attenteStock, attentePaiement, preparation, livraison, aVerifier, aContacter, produitsPublies] = counts;

  res.json({
    period: { days, since: sinceKey },
    live: {
      total: live.length,
      devices: Object.entries(live.reduce((m, l) => ({ ...m, [l.device]: (m[l.device] || 0) + 1 }), {})).map(([k, n]) => ({ device: k, label: DEVICE_LABELS[k] || k, count: n })),
      pages: Object.entries(live.reduce((m, l) => ({ ...m, [l.path]: (m[l.path] || 0) + 1 }), {}))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([path, count]) => ({ path, count })),
    },
    today: { visitors: visitsBy[today]?.visitors || 0, views: visitsBy[today]?.views || 0, orders: ordersBy[today] || 0 },
    kpis: {
      visitors,
      visitorsTrend: pct(visitors, prevVisitors),
      views: total(series, 'views'),
      sessions: total(visits, 'sessions'),
      orders,
      conversion: visitors ? Math.round((orders / visitors) * 1000) / 10 : 0,
      revenue: revenue[0]?.total || 0,
      revenueTrend: pct(revenue[0]?.total || 0, prevRevenue[0]?.total || 0),
      customers: customers[0]?.total || 0,
      newCustomers: customers[0]?.nouveaux || 0,
      newMessages,
      publishedProducts: produitsPublies,
      cartAdds: events.add_to_cart || 0,
      whatsappClicks: events.whatsapp_click || 0,
      checkoutStarts: events.checkout_start || 0,
    },
    pipeline: { attenteStock, attentePaiement, preparation, livraison, aVerifier, aContacter },
    series,
    statusCounts: Object.keys(ORDER_STATUS).map((s) => ({ status: s, label: ORDER_STATUS[s], count: byStatus.find((b) => b._id === s)?.n || 0 })),
    paymentCounts: Object.keys(PAYMENT_STATUS).map((s) => ({ status: s, label: PAYMENT_STATUS[s], count: byPayment.find((b) => b._id === s)?.n || 0 })),
    sources: Object.entries(sources).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ source: k, label: SOURCE_LABELS[k] || k, count: n })),
    devices: Object.entries(devices).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ device: k, label: DEVICE_LABELS[k] || k, count: n })),
    topPages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([path, views]) => ({ path: path.replace(/·/g, '.'), views })),
    topViewed: [...productStats].sort((a, b) => b.views - a.views).slice(0, 6),
    topCartAdds: [...productStats].filter((p) => p.cartAdds > 0).sort((a, b) => b.cartAdds - a.cartAdds).slice(0, 6),
    salesByCategory: byCategory.map((c) => ({ category: c._id, quantity: c.quantity })),
    stockAlerts: lowStock.map((p) => ({ id: p._id, name: p.name, totalStock: p.totalStock, availability: p.availability, image: p.images?.[0]?.url || null })),
    recentOrders: recentOrders.map((o) => ({
      id: o._id,
      ref: o.ref,
      customer: o.customer.fullName,
      amount: o.amounts?.confirmedTotal ?? o.itemsTotal,
      confirmed: typeof o.amounts?.confirmedTotal === 'number',
      status: o.status,
      statusLabel: ORDER_STATUS[o.status],
      paymentStatus: o.paymentStatus,
      paymentStatusLabel: PAYMENT_STATUS[o.paymentStatus],
      type: o.type,
      createdAt: o.createdAt,
    })),
    activity,
  });
}

// Visiteurs présents (rafraîchi toutes les 30 secondes par le tableau de bord)
export async function liveNow(_req, res) {
  const live = await VisitLive.countDocuments({ at: t({ $gte: new Date(Date.now() - 5 * 60 * 1000) }) });
  res.json({ live });
}
