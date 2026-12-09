// Chemin : src/models/Category.js
// Catégories et sous-catégories du catalogue. Une catégorie désactivée
// reste masquée sur le site tant qu'elle n'est pas activée.
import mongoose from 'mongoose';
import { imageSchema, seoSchema } from './shared.js';

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 90 },
    description: { type: String, default: '', maxlength: 1000 },
    image: { type: imageSchema, default: null },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    active: { type: Boolean, default: false },
    showInMenu: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    seo: { type: seoSchema, default: () => ({}) },
  },
  { timestamps: true }
);

categorySchema.index({ parent: 1, order: 1 });

export const Category = mongoose.model('Category', categorySchema);
