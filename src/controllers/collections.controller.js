// Chemin : src/controllers/collections.controller.js
// Administration des collections (nouveautés, saisons, éditions limitées, sélections).
import mongoose from 'mongoose';
import { Collection } from '../models/Collection.js';
import { Product } from '../models/Product.js';
import { uniqueSlug } from '../utils/slug.js';
import { audit } from '../utils/audit.js';
import { notFound } from '../utils/HttpError.js';

const t = mongoose.trusted;

export async function listCollections(_req, res) {
  const [items, counts] = await Promise.all([
    Collection.find().sort({ order: 1, createdAt: -1 }).lean(),
    Product.aggregate([{ $unwind: '$collections' }, { $group: { _id: '$collections', total: { $sum: 1 } } }]),
  ]);
  const byId = Object.fromEntries(counts.map((c) => [String(c._id), c.total]));
  res.json({ items: items.map((c) => ({ ...c, products: byId[String(c._id)] || 0 })) });
}

export async function createCollection(req, res) {
  const slug = await uniqueSlug(Collection, req.body.slug || req.body.name);
  const item = await Collection.create({ ...req.body, slug });
  await audit(req, 'collection_creee', { target: item.name });
  res.status(201).json({ item });
}

export async function updateCollection(req, res) {
  const item = await Collection.findById(req.params.id);
  if (!item) throw notFound('Collection introuvable.');
  const { slug, ...rest } = req.body;
  item.set(rest);
  if (slug && slug !== item.slug) item.slug = await uniqueSlug(Collection, slug, item._id);
  await item.save();
  await audit(req, 'collection_modifiee', { target: item.name });
  res.json({ item });
}

export async function deleteCollection(req, res) {
  const item = await Collection.findById(req.params.id);
  if (!item) throw notFound('Collection introuvable.');
  // Les produits sont conservés : seul leur rattachement à la collection est retiré
  await Product.updateMany({ collections: item._id }, t({ $pull: { collections: item._id } }));
  await item.deleteOne();
  await audit(req, 'collection_supprimee', { target: item.name });
  res.json({ ok: true });
}

export async function reorderCollections(req, res) {
  const ops = req.body.items.map(({ id, order }) => ({ updateOne: { filter: { _id: id }, update: t({ $set: { order } }) } }));
  await Collection.bulkWrite(ops);
  res.json({ ok: true });
}
