// Chemin : src/validators/catalog.js
// Validation des données du catalogue envoyées par l'administration.
import { z } from 'zod';
import { objectId, text } from './common.js';
import { isOwnMedia } from '../utils/cloudinary.js';

const money = z.number().int('Le prix doit être un nombre entier (FCFA).').min(0).max(100_000_000);

export const imageInput = z
  .object({
    url: z.string().trim().url('Adresse d’image invalide.').max(600),
    publicId: z.string().trim().max(300).default(''),
    alt: text(200, 'Le texte alternatif').default(''),
    width: z.number().int().min(0).max(20000).default(0),
    height: z.number().int().min(0).max(20000).default(0),
  })
  .refine((v) => isOwnMedia(v.url, v.publicId), 'L’image doit être envoyée depuis la médiathèque de la plateforme.');

export const videoInput = z
  .object({
    url: z.string().trim().url('Adresse de vidéo invalide.').max(600),
    publicId: z.string().trim().max(300).default(''),
    poster: z.string().trim().max(600).default(''),
  })
  .refine((v) => isOwnMedia(v.url, v.publicId), 'La vidéo doit être envoyée depuis la médiathèque de la plateforme.');

export const seoInput = z.object({
  title: text(120, 'Le titre Google').default(''),
  description: text(320, 'La description Google').default(''),
});

const slugInput = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Adresse invalide : lettres minuscules, chiffres et tirets uniquement.');

// ---------- Catégories ----------
export const categoryInput = z.object({
  name: text(80, 'Le nom').min(1, 'Le nom est obligatoire.'),
  slug: slugInput.optional(),
  description: text(1000, 'La description').default(''),
  image: imageInput.nullable().default(null),
  parent: objectId.nullable().default(null),
  active: z.boolean().default(false),
  showInMenu: z.boolean().default(true),
  order: z.number().int().min(0).max(10000).default(0),
  seo: seoInput.default({}),
});
export const categoryUpdate = categoryInput.partial();

// ---------- Collections ----------
export const collectionInput = z.object({
  name: text(80, 'Le nom').min(1, 'Le nom est obligatoire.'),
  slug: slugInput.optional(),
  subtitle: text(160, 'Le sous-titre').default(''),
  description: text(2000, 'La description').default(''),
  image: imageInput.nullable().default(null),
  kind: z.enum(['saison', 'edition_limitee', 'selection', 'nouveautes']).default('selection'),
  active: z.boolean().default(false),
  featured: z.boolean().default(false),
  order: z.number().int().min(0).max(10000).default(0),
  seo: seoInput.default({}),
});
export const collectionUpdate = collectionInput.partial();

export const reorderInput = z.object({
  items: z.array(z.object({ id: objectId, order: z.number().int().min(0).max(10000) })).min(1).max(500),
});

// ---------- Produits ----------
const variantInput = z.object({
  _id: objectId.optional(),
  motif: text(60, 'Le motif').default(''),
  color: text(60, 'La couleur').default(''),
  size: text(40, 'La taille').default(''),
  sku: text(60, 'La référence').default(''),
  stock: z.number().int().min(0).max(100000).default(0),
  price: money.nullable().default(null),
  imageIndex: z.number().int().min(0).max(50).nullable().default(null),
  active: z.boolean().default(true),
});

const productFields = {
  name: text(120, 'Le nom').min(1, 'Le nom est obligatoire.'),
  slug: slugInput.optional(),
  sku: text(60, 'La référence').default(''),
  category: objectId.nullable().default(null),
  collections: z.array(objectId).max(20).default([]),
  tags: z.array(text(40, 'Un mot-clé')).max(20).default([]),
  shortDescription: text(300, 'Le résumé').default(''),
  description: text(6000, 'La description').default(''),
  dimensions: text(300, 'Les dimensions').default(''),
  materials: text(300, 'Les matières').default(''),
  care: text(1000, 'L’entretien').default(''),
  images: z.array(imageInput).max(20, '20 photos au maximum.').default([]),
  video: videoInput.nullable().default(null),
  price: money.nullable().default(null),
  compareAtPrice: money.nullable().default(null),
  priceOnRequest: z.boolean().default(false),
  hasVariants: z.boolean().default(false),
  variants: z.array(variantInput).max(100, '100 variantes au maximum.').default([]),
  stock: z.number().int().min(0).max(100000).default(0),
  trackStock: z.boolean().default(true),
  madeToOrder: z.boolean().default(false),
  outOfStock: z.enum(['epuise', 'sur_commande']).default('epuise'),
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
  makingTime: text(120, 'Le délai de confection').default(''),
  maxPerOrder: z.number().int().min(1).max(500).default(20),
  isNewArrival: z.boolean().default(false),
  featured: z.boolean().default(false),
  limitedEdition: z.boolean().default(false),
  customizable: z.boolean().default(false),
  published: z.boolean().default(false),
  order: z.number().int().min(0).max(100000).default(0),
  seo: seoInput.default({}),
};

const productRules = (v) => {
  if (v.hasVariants && v.variants && v.variants.length === 0) return false;
  return true;
};

export const productInput = z
  .object(productFields)
  .refine(productRules, { message: 'Ajoutez au moins une variante, ou désactivez les variantes.', path: ['variants'] })
  .refine((v) => v.priceOnRequest || v.price !== null || (v.hasVariants && v.variants.some((x) => x.price !== null)), {
    message: 'Indiquez un prix, ou cochez « Prix sur demande ».',
    path: ['price'],
  });

export const productUpdate = z
  .object(Object.fromEntries(Object.entries(productFields).map(([k, s]) => [k, s.optional()])))
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification fournie.');

export const stockInput = z
  .object({
    variantId: objectId.optional(),
    stock: z.number().int().min(0).max(100000).optional(),
    delta: z.number().int().min(-100000).max(100000).optional(),
  })
  .refine((v) => (v.stock === undefined) !== (v.delta === undefined), 'Indiquez soit la nouvelle quantité, soit l’ajustement.');

// ---------- Médias ----------
export const mediaRegisterInput = z
  .object({
    publicId: z.string().trim().min(3).max(300),
    url: z.string().trim().url().max(600),
    resourceType: z.enum(['image', 'video']),
    folder: z.string().trim().max(40).default('divers'),
    format: z.string().trim().max(20).default(''),
    width: z.number().int().min(0).default(0),
    height: z.number().int().min(0).default(0),
    bytes: z.number().int().min(0).default(0),
    duration: z.number().min(0).default(0),
    alt: text(200, 'Le texte alternatif').default(''),
    description: text(500, 'La description').default(''),
  })
  .refine((v) => isOwnMedia(v.url, v.publicId), 'Ce fichier ne provient pas du stockage de la plateforme.');

export const mediaUpdateInput = z.object({
  alt: text(200, 'Le texte alternatif').optional(),
  description: text(500, 'La description').optional(),
});
