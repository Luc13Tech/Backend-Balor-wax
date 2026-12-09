// Chemin : src/models/Collection.js
// Collections : nouveautés, séries limitées, sélections thématiques ou saisonnières.
import mongoose from 'mongoose';
import { imageSchema, seoSchema } from './shared.js';

const collectionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 90 },
    subtitle: { type: String, default: '', maxlength: 160 },
    description: { type: String, default: '', maxlength: 2000 },
    image: { type: imageSchema, default: null },
    kind: { type: String, enum: ['saison', 'edition_limitee', 'selection', 'nouveautes'], default: 'selection' },
    active: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    seo: { type: seoSchema, default: () => ({}) },
  },
  { timestamps: true }
);

collectionSchema.index({ active: 1, order: 1 });

export const Collection = mongoose.model('Collection', collectionSchema);
