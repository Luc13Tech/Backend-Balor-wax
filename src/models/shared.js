// Chemin : src/models/shared.js
// Sous-schémas communs (image, référencement).
import mongoose from 'mongoose';

export const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, maxlength: 600 },
    publicId: { type: String, default: '', maxlength: 300 },
    alt: { type: String, default: '', maxlength: 200 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
  },
  { _id: false }
);

export const videoSchema = new mongoose.Schema(
  {
    url: { type: String, default: '', maxlength: 600 },
    publicId: { type: String, default: '', maxlength: 300 },
    poster: { type: String, default: '', maxlength: 600 },
  },
  { _id: false }
);

export const seoSchema = new mongoose.Schema(
  {
    title: { type: String, default: '', maxlength: 120 },
    description: { type: String, default: '', maxlength: 320 },
  },
  { _id: false }
);
