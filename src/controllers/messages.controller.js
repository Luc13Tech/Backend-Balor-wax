// Chemin : src/controllers/messages.controller.js
// Messages du site (contact, renseignement sur un article, personnalisation).
import { z } from 'zod';
import { Message, MESSAGE_TYPES } from '../models/Message.js';
import { Product } from '../models/Product.js';
import { Settings } from '../models/Settings.js';
import { notifyNewMessage } from '../utils/notify.js';
import { audit } from '../utils/audit.js';
import { waLink } from '../utils/format.js';
import { badRequest, notFound } from '../utils/HttpError.js';

export const messagesQuery = z.object({
  status: z.enum(['nouveau', 'lu', 'traite']).optional(),
  type: z.enum(Object.keys(MESSAGE_TYPES)).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(20),
});

export async function createMessage(req, res) {
  const { website, productSlug, consent, ...data } = req.body;
  if (website) return res.status(202).json({ ok: true });

  if (data.type === 'personnalisation') {
    const settings = await Settings.getMain();
    if (!settings.order.customRequestsEnabled) throw badRequest('Les demandes personnalisées ne sont pas proposées pour le moment.');
  }
  let product = { name: '', slug: '' };
  if (productSlug) {
    const p = await Product.findOne({ slug: productSlug, published: true }).select('name slug').lean();
    if (p) product = { name: p.name, slug: p.slug };
  }
  const msg = await Message.create({ ...data, product, consentAt: new Date() });
  notifyNewMessage(msg, MESSAGE_TYPES[msg.type]);
  res.status(201).json({ ok: true, message: 'Votre message a bien été envoyé. Nous vous répondrons dans les meilleurs délais.' });
}

export async function listMessages(req, res) {
  const { status, type, page, limit } = req.validQuery;
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  const [items, total] = await Promise.all([
    Message.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Message.countDocuments(filter),
  ]);
  res.json({
    items: items.map((m) => ({ ...m, typeLabel: MESSAGE_TYPES[m.type], whatsappUrl: m.phone ? waLink(m.phone, '') : null })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}

export async function updateMessage(req, res) {
  const msg = await Message.findById(req.params.id);
  if (!msg) throw notFound('Message introuvable.');
  if (req.body.status) msg.status = req.body.status;
  if (req.body.note) msg.notes.push({ text: req.body.note, by: req.admin.email });
  await msg.save();
  res.json({ item: msg });
}

export async function deleteMessage(req, res) {
  const msg = await Message.findById(req.params.id);
  if (!msg) throw notFound('Message introuvable.');
  await msg.deleteOne();
  await audit(req, 'message_supprime', { target: msg.name });
  res.json({ ok: true });
}
