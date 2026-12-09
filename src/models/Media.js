// Chemin : src/models/Media.js
// Médiathèque : chaque photo ou vidéo envoyée depuis l'administration.
import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true, unique: true, maxlength: 300 },
    url: { type: String, required: true, maxlength: 600 },
    resourceType: { type: String, enum: ['image', 'video'], default: 'image' },
    folder: { type: String, default: 'divers', maxlength: 40 },
    format: { type: String, default: '', maxlength: 20 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    duration: { type: Number, default: 0 },
    alt: { type: String, default: '', maxlength: 200 },
    description: { type: String, default: '', maxlength: 500 },
    uploadedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

mediaSchema.index({ folder: 1, createdAt: -1 });

export const Media = mongoose.model('Media', mediaSchema);
