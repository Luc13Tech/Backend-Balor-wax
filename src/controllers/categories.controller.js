// Chemin : src/controllers/categories.controller.js
// Administration des catégories et sous-catégories.
import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { uniqueSlug } from '../utils/slug.js';
import { audit } from '../utils/audit.js';
import { badRequest, notFound } from '../utils/HttpError.js';

const t = mongoose.trusted;

async function checkParent(parentId, selfId) {
  if (!parentId) return;
  if (selfId && String(parentId) === String(selfId)) throw badRequest('Une catégorie ne peut pas être sa propre parente.');
  const parent = await Category.findById(parentId);
  if (!parent) throw badRequest('Catégorie parente introuvable.');
  if (parent.parent) throw badRequest('Deux niveaux maximum : choisissez une catégorie principale comme parente.');
}

export async function listCategories(_req, res) {
  const [cats, counts] = await Promise.all([
    Category.find().sort({ parent: 1, order: 1, name: 1 }).lean(),
    Product.aggregate([{ $group: { _id: '$category', total: { $sum: 1 }, published: { $sum: { $cond: ['$published', 1, 0] } } } }]),
  ]);
  const byId = Object.fromEntries(counts.map((c) => [String(c._id), c]));
  res.json({
    items: cats.map((c) => ({ ...c, products: byId[String(c._id)]?.total || 0, publishedProducts: byId[String(c._id)]?.published || 0 })),
  });
}

export async function createCategory(req, res) {
  await checkParent(req.body.parent);
  const slug = await uniqueSlug(Category, req.body.slug || req.body.name);
  const item = await Category.create({ ...req.body, slug });
  await audit(req, 'categorie_creee', { target: item.name });
  res.status(201).json({ item });
}

export async function updateCategory(req, res) {
  const item = await Category.findById(req.params.id);
  if (!item) throw notFound('Catégorie introuvable.');
  if (req.body.parent !== undefined) {
    await checkParent(req.body.parent, item._id);
    if (req.body.parent && (await Category.exists({ parent: item._id }))) {
      throw badRequest('Cette catégorie a des sous-catégories : elle doit rester une catégorie principale.');
    }
  }
  const { slug, ...rest } = req.body;
  item.set(rest);
  if (slug && slug !== item.slug) item.slug = await uniqueSlug(Category, slug, item._id);
  await item.save();
  await audit(req, 'categorie_modifiee', { target: item.name });
  res.json({ item });
}

export async function deleteCategory(req, res) {
  const item = await Category.findById(req.params.id);
  if (!item) throw notFound('Catégorie introuvable.');
  if (await Category.exists({ parent: item._id })) throw badRequest('Supprimez ou déplacez d’abord ses sous-catégories.');
  const used = await Product.countDocuments({ category: item._id });
  if (used > 0) throw badRequest(`Cette catégorie contient ${used} produit(s). Déplacez-les avant de la supprimer, ou désactivez-la.`);
  await item.deleteOne();
  await audit(req, 'categorie_supprimee', { target: item.name });
  res.json({ ok: true });
}

export async function reorderCategories(req, res) {
  const ops = req.body.items.map(({ id, order }) => ({ updateOne: { filter: { _id: id }, update: t({ $set: { order } }) } }));
  await Category.bulkWrite(ops);
  await audit(req, 'categories_reordonnees', { details: { total: ops.length } });
  res.json({ ok: true });
}

// Liste des identifiants d'une catégorie et de ses sous-catégories (utilisée par le catalogue public)
export async function categoryWithChildren(categoryId) {
  const children = await Category.find({ parent: categoryId, active: true }).select('_id').lean();
  return [categoryId, ...children.map((c) => c._id)];
}

