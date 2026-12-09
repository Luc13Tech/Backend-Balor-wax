// Chemin : src/controllers/catalog.controller.js
// Catalogue public lu par le site : catégories, collections, produits, recherche.
// Seuls les éléments publiés et les catégories ou collections activées sont visibles.
import mongoose from 'mongoose';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Collection } from '../models/Collection.js';
import { Settings } from '../models/Settings.js';
import { escapeRegex } from '../utils/slug.js';
import { AVAILABILITY, AVAILABILITY_LABELS } from '../utils/availability.js';
import { notFound } from '../utils/HttpError.js';
import { countProductView } from './stats.controller.js';

const t = mongoose.trusted;
const slugRx = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const productsQuery = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(4).max(48).optional(),
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(90).regex(slugRx).optional(),
  collection: z.string().trim().max(90).regex(slugRx).optional(),
  availability: z.string().trim().max(80).optional(), // ex. « disponible,sur_commande »
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  nouveautes: z.enum(['1']).optional(),
  vedette: z.enum(['1']).optional(),
  limitee: z.enum(['1']).optional(),
  ids: z.string().regex(/^[a-f\d]{24}(,[a-f\d]{24}){0,23}$/i).optional(), // sélection manuelle (sections de page)
  sort: z.enum(['nouveautes', 'prix_croissant', 'prix_decroissant', 'populaires', 'selection']).default('selection'),
});

export const suggestQuery = z.object({ q: z.string().trim().min(2).max(60) });

const SORTS = {
  selection: { featured: -1, order: 1, publishedAt: -1 },
  nouveautes: { publishedAt: -1 },
  prix_croissant: { minPrice: 1, publishedAt: -1 },
  prix_decroissant: { minPrice: -1, publishedAt: -1 },
  populaires: { sold: -1, views: -1 },
};

const CARD_FIELDS =
  'name slug shortDescription images price compareAtPrice priceOnRequest minPrice availability hasVariants variants.price variants.active isNewArrival featured limitedEdition customizable madeToOrder category';

async function priceVisibility() {
  const settings = await Settings.getMain();
  return { showPrices: settings.catalog.showPrices, currency: settings.catalog.currencyLabel };
}

function toCard(p, { showPrices }) {
  const hidden = !showPrices || p.priceOnRequest;
  const prices = p.hasVariants ? (p.variants || []).filter((v) => v.active && typeof v.price === 'number').map((v) => v.price) : [];
  return {
    id: p._id,
    name: p.name,
    slug: p.slug,
    shortDescription: p.shortDescription,
    image: p.images?.[0] || null,
    hoverImage: p.images?.[1] || null,
    price: hidden ? null : p.minPrice,
    priceFrom: !hidden && p.hasVariants && prices.some((x) => x !== p.price), // « À partir de »
    compareAtPrice: hidden ? null : p.compareAtPrice,
    priceOnRequest: hidden,
    availability: p.availability,
    availabilityLabel: AVAILABILITY_LABELS[p.availability],
    isNewArrival: p.isNewArrival,
    featured: p.featured,
    limitedEdition: p.limitedEdition,
    customizable: p.customizable,
    category: p.category && p.category.slug ? { name: p.category.name, slug: p.category.slug } : null,
  };
}

async function activeCategoryIds() {
  const cats = await Category.find({ active: true }).select('_id parent').lean();
  const ids = new Set(cats.map((c) => String(c._id)));
  // Une sous-catégorie dont la parente est masquée est masquée aussi
  return cats.filter((c) => !c.parent || ids.has(String(c.parent))).map((c) => c._id);
}

// Filtre commun : publié, et catégorie active (ou sans catégorie)
export async function baseFilter() {
  const ids = await activeCategoryIds();
  return { published: true, $or: [{ category: null }, { category: t({ $in: ids }) }] };
}

export async function listCategories(_req, res) {
  const ids = await activeCategoryIds();
  const [cats, counts] = await Promise.all([
    Category.find({ _id: t({ $in: ids }) }).sort({ order: 1, name: 1 }).lean(),
    Product.aggregate([{ $match: { published: true } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  const n = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  const shape = (c) => ({
    id: c._id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    image: c.image,
    showInMenu: c.showInMenu,
    seo: c.seo,
    products: n[String(c._id)] || 0,
  });
  const roots = cats.filter((c) => !c.parent).map((c) => {
    const children = cats.filter((x) => String(x.parent) === String(c._id)).map(shape);
    const own = shape(c);
    return { ...own, products: own.products + children.reduce((s, x) => s + x.products, 0), children };
  });
  res.set('Cache-Control', 'public, max-age=120');
  res.json({ items: roots });
}

export async function listCollections(_req, res) {
  const items = await Collection.find({ active: true }).sort({ order: 1, createdAt: -1 }).lean();
  res.set('Cache-Control', 'public, max-age=120');
  res.json({
    items: items.map((c) => ({ id: c._id, name: c.name, slug: c.slug, subtitle: c.subtitle, description: c.description, image: c.image, kind: c.kind, featured: c.featured, seo: c.seo })),
  });
}

export async function listProducts(req, res) {
  const qy = req.validQuery;
  const settings = await Settings.getMain();
  const vis = { showPrices: settings.catalog.showPrices };
  const limit = qy.limit || settings.catalog.productsPerPage;
  const and = [await baseFilter()];
  let context = null;

  if (qy.category) {
    const cat = await Category.findOne({ slug: qy.category, active: true }).lean();
    if (!cat) throw notFound('Catégorie introuvable.');
    const children = await Category.find({ parent: cat._id, active: true }).select('_id').lean();
    and.push({ category: t({ $in: [cat._id, ...children.map((c) => c._id)] }) });
    context = { type: 'categorie', name: cat.name, slug: cat.slug, description: cat.description, image: cat.image, seo: cat.seo };
  }
  if (qy.collection) {
    const col = await Collection.findOne({ slug: qy.collection, active: true }).lean();
    if (!col) throw notFound('Collection introuvable.');
    and.push({ collections: col._id });
    context = { type: 'collection', name: col.name, slug: col.slug, subtitle: col.subtitle, description: col.description, image: col.image, seo: col.seo };
  }
  if (qy.availability) {
    const wanted = qy.availability.split(',').filter((a) => Object.values(AVAILABILITY).includes(a));
    if (wanted.length) and.push({ availability: t({ $in: wanted }) });
  }
  if (vis.showPrices && (qy.minPrice !== undefined || qy.maxPrice !== undefined)) {
    const range = {};
    if (qy.minPrice !== undefined) range.$gte = qy.minPrice;
    if (qy.maxPrice !== undefined) range.$lte = qy.maxPrice;
    and.push({ minPrice: t(range) });
  }
  if (qy.nouveautes) and.push({ isNewArrival: true });
  if (qy.vedette) and.push({ featured: true });
  if (qy.limitee) and.push({ limitedEdition: true });
  if (qy.ids) and.push({ _id: t({ $in: qy.ids.split(',') }) });
  if (qy.q) {
    const rx = t({ $regex: escapeRegex(qy.q), $options: 'i' });
    and.push({ $or: [{ name: rx }, { tags: rx }, { shortDescription: rx }, { 'variants.motif': rx }, { 'variants.color': rx }] });
  }

  const filter = { $and: and };
  const sort = vis.showPrices ? SORTS[qy.sort] : SORTS[qy.sort === 'prix_croissant' || qy.sort === 'prix_decroissant' ? 'selection' : qy.sort];
  const [items, total] = await Promise.all([
    Product.find(filter).sort(sort).skip((qy.page - 1) * limit).limit(limit).select(CARD_FIELDS).populate('category', 'name slug').lean(),
    Product.countDocuments(filter),
  ]);

  res.set('Cache-Control', 'public, max-age=30');
  res.json({
    items: items.map((p) => toCard(p, vis)),
    total,
    page: qy.page,
    pages: Math.max(1, Math.ceil(total / limit)),
    context,
    currency: settings.catalog.currencyLabel,
  });
}

// Données des filtres : catégories, états de disponibilité et fourchette de prix
export async function filters(_req, res) {
  const base = await baseFilter();
  const vis = await priceVisibility();
  const [avail, range] = await Promise.all([
    Product.aggregate([{ $match: base }, { $group: { _id: '$availability', n: { $sum: 1 } } }]),
    Product.aggregate([{ $match: { ...base, minPrice: t({ $ne: null }) } }, { $group: { _id: null, min: { $min: '$minPrice' }, max: { $max: '$minPrice' } } }]),
  ]);
  res.set('Cache-Control', 'public, max-age=120');
  res.json({
    availability: Object.values(AVAILABILITY).map((a) => ({ value: a, label: AVAILABILITY_LABELS[a], count: avail.find((x) => x._id === a)?.n || 0 })),
    price: vis.showPrices && range[0] ? { min: range[0].min, max: range[0].max } : null,
    currency: vis.currency,
  });
}

export async function getProduct(req, res) {
  const { slug } = req.params;
  if (!slugRx.test(slug)) throw notFound('Produit introuvable.');
  const base = await baseFilter();
  const p = await Product.findOne({ $and: [base, { slug }] })
    .populate('category', 'name slug parent')
    .populate({ path: 'collections', match: { active: true }, select: 'name slug' })
    .lean();
  if (!p) throw notFound('Produit introuvable.');

  const vis = await priceVisibility();
  const hidden = !vis.showPrices || p.priceOnRequest;
  const variants = p.hasVariants
    ? p.variants
        .filter((v) => v.active)
        .map((v) => ({
          id: v._id,
          motif: v.motif,
          color: v.color,
          size: v.size,
          label: [v.motif, v.color, v.size].filter(Boolean).join(' · '),
          price: hidden ? null : typeof v.price === 'number' ? v.price : p.price,
          imageIndex: v.imageIndex,
          availability: v.availability,
          availabilityLabel: AVAILABILITY_LABELS[v.availability],
          stockLeft: v.availability === AVAILABILITY.STOCK_FAIBLE ? v.stock : null,
        }))
    : [];

  const [related] = await Promise.all([
    Product.find({ $and: [base, { _id: t({ $ne: p._id }) }, p.category ? { category: p.category._id } : {}] })
      .sort({ featured: -1, publishedAt: -1 })
      .limit(4)
      .select(CARD_FIELDS)
      .populate('category', 'name slug')
      .lean(),
    Product.updateOne({ _id: p._id }, { $inc: { views: 1 } }),
    countProductView(p._id),
  ]);

  res.set('Cache-Control', 'public, max-age=30');
  res.json({
    item: {
      ...toCard(p, vis),
      price: hidden ? null : p.price,
      sku: p.sku,
      description: p.description,
      dimensions: p.dimensions,
      materials: p.materials,
      care: p.care,
      images: p.images,
      video: p.video,
      hasVariants: p.hasVariants,
      variants,
      options: {
        motifs: [...new Set(variants.map((v) => v.motif).filter(Boolean))],
        colors: [...new Set(variants.map((v) => v.color).filter(Boolean))],
        sizes: [...new Set(variants.map((v) => v.size).filter(Boolean))],
      },
      stockLeft: !p.hasVariants && p.availability === AVAILABILITY.STOCK_FAIBLE ? p.stock : null,
      makingTime: p.makingTime,
      maxPerOrder: p.maxPerOrder,
      collections: (p.collections || []).filter(Boolean),
      tags: p.tags,
      seo: p.seo,
      updatedAt: p.updatedAt,
    },
    related: related.map((r) => toCard(r, vis)),
    currency: vis.currency,
  });
}

export async function suggest(req, res) {
  const rx = t({ $regex: escapeRegex(req.validQuery.q), $options: 'i' });
  const base = await baseFilter();
  const items = await Product.find({ $and: [base, { $or: [{ name: rx }, { tags: rx }] }] })
    .sort({ featured: -1, views: -1 })
    .limit(6)
    .select('name slug images')
    .lean();
  res.json({ items: items.map((p) => ({ name: p.name, slug: p.slug, image: p.images?.[0]?.url || null })) });
}
