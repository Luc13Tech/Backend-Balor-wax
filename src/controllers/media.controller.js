// Chemin : src/controllers/media.controller.js
// Médiathèque : signature des envois vers Cloudinary, enregistrement, liste, suppression.
// Une photo utilisée (produit, catégorie, collection, réglages) ne peut pas être supprimée.
import mongoose from 'mongoose';
import { z } from 'zod';
import { Media } from '../models/Media.js';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Collection } from '../models/Collection.js';
import { Settings } from '../models/Settings.js';
import { Page } from '../models/Page.js';
import { uploadSignature, destroy, FOLDERS, ROOT_FOLDER } from '../utils/cloudinary.js';
import { audit } from '../utils/audit.js';
import { badRequest, notFound } from '../utils/HttpError.js';
import { escapeRegex } from '../utils/slug.js';

const t = mongoose.trusted;

export const signatureQuery = z.object({
  type: z.enum(['image', 'video']).default('image'),
  folder: z.enum(FOLDERS).default('divers'),
});

export const mediaListQuery = z.object({
  type: z.enum(['image', 'video']).optional(),
  folder: z.enum(FOLDERS).optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(6).max(100).default(36),
});

export function signature(req, res) {
  const { type, folder } = req.validQuery;
  res.json(uploadSignature(type, folder));
}

export async function registerMedia(req, res) {
  const folder = req.body.publicId.split('/')[1] || 'divers';
  const item = await Media.findOneAndUpdate(
    { publicId: req.body.publicId },
    { ...req.body, folder: FOLDERS.includes(folder) ? folder : 'divers', uploadedBy: req.admin.email },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await audit(req, 'media_ajoute', { target: item.publicId });
  res.status(201).json({ item });
}

export async function listMedia(req, res) {
  const { type, folder, q, page, limit } = req.validQuery;
  const filter = {};
  if (type) filter.resourceType = type;
  if (folder) filter.folder = folder;
  if (q) {
    const rx = t({ $regex: escapeRegex(q), $options: 'i' });
    filter.$or = [{ alt: rx }, { description: rx }, { publicId: rx }];
  }
  const [items, total] = await Promise.all([
    Media.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Media.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}

export async function updateMedia(req, res) {
  const item = await Media.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!item) throw notFound('Fichier introuvable.');
  res.json({ item });
}

// Où ce fichier est-il utilisé ?
async function usages(publicId) {
  const [products, categories, collections, settings, pages] = await Promise.all([
    Product.find({ $or: [{ 'images.publicId': publicId }, { 'video.publicId': publicId }] }).select('name').lean(),
    Category.find({ 'image.publicId': publicId }).select('name').lean(),
    Collection.find({ 'image.publicId': publicId }).select('name').lean(),
    Settings.getMain(),
    Page.find({
      $or: [
        { 'sections.image.publicId': publicId },
        { 'sections.images.publicId': publicId },
        { 'sections.video.publicId': publicId },
        { 'sections.entries.image.publicId': publicId },
      ],
    })
      .select('title')
      .lean(),
  ]);
  const list = [
    ...products.map((p) => `Produit « ${p.name} »`),
    ...categories.map((c) => `Catégorie « ${c.name} »`),
    ...collections.map((c) => `Collection « ${c.name} »`),
    ...pages.map((p) => `Page « ${p.title} »`),
  ];
  const s = settings.toObject();
  if ([s.brand.logoDark?.publicId, s.brand.logoLight?.publicId, s.brand.favicon?.publicId].includes(publicId)) list.push('Logo de la marque');
  if (s.seo.ogImage?.publicId === publicId) list.push('Image de partage (référencement)');
  return list;
}

export async function mediaUsage(req, res) {
  const item = await Media.findById(req.params.id);
  if (!item) throw notFound('Fichier introuvable.');
  res.json({ usages: await usages(item.publicId) });
}

export async function deleteMedia(req, res) {
  const item = await Media.findById(req.params.id);
  if (!item) throw notFound('Fichier introuvable.');
  const used = await usages(item.publicId);
  if (used.length) throw badRequest(`Ce fichier est utilisé : ${used.slice(0, 5).join(', ')}. Retirez-le d’abord.`, used);
  if (item.publicId.startsWith(`${ROOT_FOLDER}/`)) await destroy(item.publicId, item.resourceType);
  await item.deleteOne();
  await audit(req, 'media_supprime', { target: item.publicId });
  res.json({ ok: true });
}
