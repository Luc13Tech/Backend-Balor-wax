// Chemin : src/controllers/products.controller.js
// Administration des produits et des stocks.
import mongoose from 'mongoose';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Collection } from '../models/Collection.js';
import { Settings } from '../models/Settings.js';
import { uniqueSlug, escapeRegex } from '../utils/slug.js';
import { audit } from '../utils/audit.js';
import { AVAILABILITY } from '../utils/availability.js';
import { badRequest, notFound } from '../utils/HttpError.js';

const t = mongoose.trusted;

export const adminListQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(20),
  q: z.string().trim().max(80).optional(),
  category: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  collection: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  published: z.enum(['1', '0']).optional(),
  availability: z.enum(Object.values(AVAILABILITY)).optional(),
  sort: z.enum(['recent', 'name', 'stock', 'order', 'views']).default('recent'),
});

export const stockListQuery = z.object({
  filter: z.enum(['tous', 'faible', 'epuise', 'sur_commande']).default('tous'),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(5).max(200).default(50),
});

const SORTS = {
  recent: { createdAt: -1 },
  name: { name: 1 },
  stock: { totalStock: 1 },
  order: { order: 1, createdAt: -1 },
  views: { views: -1 },
};

async function checkRefs({ category, collections }) {
  if (category && !(await Category.exists({ _id: category }))) throw badRequest('Catégorie introuvable.');
  if (collections?.length) {
    const found = await Collection.countDocuments({ _id: t({ $in: collections }) });
    if (found !== new Set(collections.map(String)).size) throw badRequest('Une des collections est introuvable.');
  }
}

function checkPrice(product) {
  if (!product.priceOnRequest && product.minPrice === null) {
    throw badRequest('Indiquez un prix, ou cochez « Prix sur demande ».', [{ champ: 'price', message: 'Prix manquant.' }]);
  }
  if (product.hasVariants && product.variants.length === 0) {
    throw badRequest('Ajoutez au moins une variante, ou désactivez les variantes.');
  }
}

export async function listProducts(req, res) {
  const { page, limit, q, category, collection, published, availability, sort } = req.validQuery;
  const filter = {};
  if (category) filter.category = category;
  if (collection) filter.collections = collection;
  if (published) filter.published = published === '1';
  if (availability) filter.availability = availability;
  if (q) {
    const rx = t({ $regex: escapeRegex(q), $options: 'i' });
    filter.$or = [{ name: rx }, { sku: rx }, { tags: rx }, { 'variants.sku': rx }];
  }
  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort(SORTS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .select('name slug sku images price minPrice priceOnRequest availability totalStock hasVariants variants published isNewArrival featured limitedEdition category views sold updatedAt')
      .populate('category', 'name slug')
      .lean(),
    Product.countDocuments(filter),
  ]);
  res.json({
    items: items.map((p) => ({ ...p, image: p.images?.[0] || null, images: undefined, variantsCount: p.variants?.length || 0, variants: undefined })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}

export async function getProduct(req, res) {
  const item = await Product.findById(req.params.id).populate('category', 'name slug').populate('collections', 'name slug');
  if (!item) throw notFound('Produit introuvable.');
  res.json({ item });
}

export async function createProduct(req, res) {
  await checkRefs(req.body);
  const settings = await Settings.getMain();
  const data = { ...req.body };
  if (data.lowStockThreshold === undefined) data.lowStockThreshold = settings.catalog.lowStockDefault;
  data.slug = await uniqueSlug(Product, data.slug || data.name);
  if (!data.hasVariants) data.variants = [];

  const item = new Product(data);
  item.recompute();
  checkPrice(item);
  await item.save();
  await audit(req, 'produit_cree', { target: item.name, details: { publie: item.published } });
  res.status(201).json({ item });
}

export async function updateProduct(req, res) {
  const item = await Product.findById(req.params.id);
  if (!item) throw notFound('Produit introuvable.');
  await checkRefs(req.body);

  const { slug, variants, ...rest } = req.body;
  item.set(rest);
  if (variants !== undefined) {
    // Les variantes existantes gardent leur identifiant (utile pour les commandes en cours)
    item.variants = variants.map((v) => {
      const existing = v._id ? item.variants.id(v._id) : null;
      if (existing) {
        existing.set({ ...v, _id: existing._id });
        return existing;
      }
      const { _id, ...fresh } = v;
      return fresh;
    });
  }
  if (item.hasVariants === false) item.variants = [];
  // L'adresse de la page ne change que sur demande (elle peut déjà être partagée ou référencée)
  if (slug && slug !== item.slug) item.slug = await uniqueSlug(Product, slug, item._id);

  item.recompute();
  checkPrice(item);
  await item.save();
  await audit(req, 'produit_modifie', { target: item.name, details: { champs: Object.keys(req.body) } });
  res.json({ item });
}

export async function duplicateProduct(req, res) {
  const source = await Product.findById(req.params.id).lean();
  if (!source) throw notFound('Produit introuvable.');
  const { _id, createdAt, updatedAt, views, sold, publishedAt, ...data } = source;
  data.name = `${source.name} (copie)`.slice(0, 120);
  data.slug = await uniqueSlug(Product, data.name);
  data.published = false;
  data.variants = (data.variants || []).map(({ _id: vid, ...v }) => v);
  const item = await Product.create(data);
  await audit(req, 'produit_duplique', { target: item.name });
  res.status(201).json({ item });
}

export async function deleteProduct(req, res) {
  const item = await Product.findById(req.params.id);
  if (!item) throw notFound('Produit introuvable.');
  await item.deleteOne();
  // Les photos restent dans la médiathèque : elles peuvent être supprimées depuis celle-ci
  await audit(req, 'produit_supprime', { target: item.name });
  res.json({ ok: true });
}

// ---------- Stocks ----------
export async function listStock(req, res) {
  const { filter: f, q, page, limit } = req.validQuery;
  const filter = {};
  if (f === 'faible') filter.$or = [{ availability: 'stock_faible' }, { 'variants.availability': 'stock_faible' }];
  if (f === 'epuise') filter.$or = [{ availability: 'epuise' }, { 'variants.availability': 'epuise' }];
  if (f === 'sur_commande') filter.availability = 'sur_commande';
  if (q) {
    const rx = t({ $regex: escapeRegex(q), $options: 'i' });
    filter.$and = [{ $or: [{ name: rx }, { sku: rx }, { 'variants.sku': rx }] }];
  }
  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort({ totalStock: 1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('name sku images stock totalStock availability hasVariants variants trackStock madeToOrder lowStockThreshold published')
      .lean(),
    Product.countDocuments(filter),
  ]);
  const [faible, epuise] = await Promise.all([
    Product.countDocuments({ $or: [{ availability: 'stock_faible' }, { 'variants.availability': 'stock_faible' }] }),
    Product.countDocuments({ $or: [{ availability: 'epuise' }, { 'variants.availability': 'epuise' }] }),
  ]);
  res.json({
    items: items.map((p) => ({
      ...p,
      image: p.images?.[0] || null,
      images: undefined,
      variants: (p.variants || []).map((v) => ({
        _id: v._id,
        label: [v.motif, v.color, v.size].filter(Boolean).join(' · '),
        sku: v.sku,
        stock: v.stock,
        availability: v.availability,
        active: v.active,
      })),
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts: { faible, epuise },
  });
}

export async function updateStock(req, res) {
  const item = await Product.findById(req.params.id);
  if (!item) throw notFound('Produit introuvable.');
  const { variantId, stock, delta } = req.body;

  let target = item;
  if (item.hasVariants) {
    if (!variantId) throw badRequest('Précisez la variante à modifier.');
    target = item.variants.id(variantId);
    if (!target) throw notFound('Variante introuvable.');
  }
  const before = target.stock || 0;
  const after = stock !== undefined ? stock : Math.max(0, before + delta);
  target.stock = after;
  await item.save();

  await audit(req, 'stock_modifie', {
    target: item.name,
    details: { variante: variantId ? target.label : null, avant: before, apres: after },
  });
  res.json({
    id: item._id,
    variantId: variantId || null,
    stock: after,
    availability: variantId ? target.availability : item.availability,
    productAvailability: item.availability,
    totalStock: item.totalStock,
  });
}
