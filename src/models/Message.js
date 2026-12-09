// Chemin : src/models/Message.js
// Messages reçus depuis le site : contact, demande de renseignement, personnalisation.
import mongoose from 'mongoose';

export const MESSAGE_TYPES = Object.freeze({
  contact: 'Contact',
  renseignement: 'Demande de renseignement',
  personnalisation: 'Demande de personnalisation',
});

const messageSchema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.keys(MESSAGE_TYPES), default: 'contact' },
    name: { type: String, required: true, maxlength: 120 },
    phone: { type: String, default: '', maxlength: 40 },
    email: { type: String, default: '', maxlength: 160 },
    subject: { type: String, default: '', maxlength: 160 },
    message: { type: String, required: true, maxlength: 3000 },
    product: { name: { type: String, default: '' }, slug: { type: String, default: '' } },
    images: [{ url: String, publicId: String, _id: false }],
    status: { type: String, enum: ['nouveau', 'lu', 'traite'], default: 'nouveau', index: true },
    notes: [{ text: { type: String, maxlength: 2000 }, by: String, at: { type: Date, default: Date.now } }],
    consentAt: { type: Date, required: true },
  },
  { timestamps: true }
);

messageSchema.index({ createdAt: -1 });

export const Message = mongoose.model('Message', messageSchema);
