// Chemin : src/models/Counter.js
// Compteurs atomiques (références de commandes BW-AAAA-0001, remises à zéro chaque année).
import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

counterSchema.statics.next = async function next(key) {
  const doc = await this.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return doc.seq;
};

export const Counter = mongoose.model('Counter', counterSchema);
