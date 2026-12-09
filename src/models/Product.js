// Chemin : src/models/Product.js
// Produits du catalogue, avec variantes (motif, couleur, taille) et stock.
// La disponibilité, le stock total et le prix minimum sont recalculés à chaque enregistrement.
import mongoose from 'mongoose';
import { imageSchema, videoSchema, seoSchema } from './shared.js';
import { statusFor, bestStatus, AVAILABILITY } from '../utils/availability.js';

const { Schema } = mongoose;

const variantSchema = new Schema({
  motif: { type: String, default: '', trim: true, maxlength: 60 },
  color: { type: String, default: '', trim: true, maxlength: 60 },
  size: { type: String, default: '', trim: true, maxlength: 40 },
  sku: { type: String, default: '', trim: true, maxlength: 60 },
  stock: { type: Number, default: 0, min: 0, max: 100000 },
  price: { type: Number, default: null, min: 0 }, // prix propre à la variante (sinon prix du produit)
  imageIndex: { type: Number, default: null, min: 0 }, // photo associée dans la galerie
  active: { type: Boolean, default: true },
  availability: { type: String, enum: Object.values(AVAILABILITY), default: AVAILABILITY.EPUISE },
});

variantSchema.virtual('label').get(function label() {
  return [this.motif, this.color, this.size].filter(Boolean).join(' · ');
});
variantSchema.set('toJSON', { virtuals: true });
variantSchema.set('toObject', { virtuals: true });

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 130 },
    sku: { type: String, default: '', trim: true, maxlength: 60 },
    category: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    collections: [{ type: Schema.Types.ObjectId, ref: 'Collection' }],
    tags: [{ type: String, trim: true, maxlength: 40 }],

    shortDescription: { type: String, default: '', maxlength: 300 },
    description: { type: String, default: '', maxlength: 6000 },
    dimensions: { type: String, default: '', maxlength: 300 },
    materials: { type: String, default: '', maxlength: 300 },
    care: { type: String, default: '', maxlength: 1000 },

    images: { type: [imageSchema], default: [] },
    video: { type: videoSchema, default: null },

    price: { type: Number, default: null, min: 0 },
    compareAtPrice: { type: Number, default: null, min: 0 },
    priceOnRequest: { type: Boolean, default: false },

    hasVariants: { type: Boolean, default: false },
    variants: { type: [variantSchema], default: [] },
    stock: { type: Number, default: 0, min: 0, max: 100000 },
    trackStock: { type: Boolean, default: true },
    madeToOrder: { type: Boolean, default: false },
    outOfStock: { type: String, enum: ['epuise', 'sur_commande'], default: 'epuise' },
    lowStockThreshold: { type: Number, default: 3, min: 0, max: 1000 },
    makingTime: { type: String, default: '', maxlength: 120 },
    maxPerOrder: { type: Number, default: 20, min: 1, max: 500 },

    isNewArrival: { type: Boolean, default: false }, // badge « Nouveau »
    featured: { type: Boolean, default: false },
    limitedEdition: { type: Boolean, default: false },
    customizable: { type: Boolean, default: false },
    published: { type: Boolean, default: false },
    publishedAt: { type: Date, default: null },
    order: { type: Number, default: 0 },

    seo: { type: seoSchema, default: () => ({}) },

    // Champs calculés
    availability: { type: String, enum: Object.values(AVAILABILITY), default: AVAILABILITY.EPUISE },
    totalStock: { type: Number, default: 0 },
    minPrice: { type: Number, default: null },

    // Statistiques
    views: { type: Number, default: 0 },
    sold: { type: Number, default: 0 },
  },
  { timestamps: true }
);

productSchema.index({ published: 1, category: 1, order: 1 });
productSchema.index({ published: 1, collections: 1 });
productSchema.index({ published: 1, availability: 1 });
productSchema.index({ published: 1, createdAt: -1 });
productSchema.index({ published: 1, isNewArrival: 1 });
productSchema.index({ published: 1, featured: 1 });
productSchema.index({ name: 'text', tags: 'text', shortDescription: 'text', description: 'text' }, { default_language: 'french', weights: { name: 10, tags: 5, shortDescription: 2, description: 1 } });

productSchema.methods.rules = function rules() {
  return {
    madeToOrder: this.madeToOrder,
    trackStock: this.trackStock,
    outOfStock: this.outOfStock,
    lowStockThreshold: this.lowStockThreshold,
  };
};

productSchema.methods.recompute = function recompute() {
  const rules = this.rules();
  if (this.hasVariants && this.variants.length) {
    const active = this.variants.filter((v) => v.active);
    for (const v of this.variants) v.availability = v.active ? statusFor(v.stock, rules) : AVAILABILITY.EPUISE;
    this.totalStock = active.reduce((sum, v) => sum + (v.stock || 0), 0);
    this.availability = bestStatus(active.map((v) => v.availability));
    const prices = [this.price, ...active.map((v) => v.price)].filter((p) => typeof p === 'number');
    this.minPrice = this.priceOnRequest || !prices.length ? null : Math.min(...prices);
  } else {
    this.totalStock = this.stock || 0;
    this.availability = statusFor(this.stock, rules);
    this.minPrice = this.priceOnRequest || typeof this.price !== 'number' ? null : this.price;
  }
  if (this.published && !this.publishedAt) this.publishedAt = new Date();
};

productSchema.pre('save', function preSave() {
  this.recompute();
});

// Variante ou produit correspondant à une ligne de commande
productSchema.methods.findVariant = function findVariant(variantId) {
  if (!this.hasVariants) return null;
  return this.variants.id(variantId) || null;
};

export const Product = mongoose.model('Product', productSchema);
