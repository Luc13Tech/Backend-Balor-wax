// Chemin : src/config/db.js
// Connexion à MongoDB. sanitizeFilter neutralise les opérateurs ($gt, $ne…)
// glissés dans les filtres de requête par un visiteur malveillant.
import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

export async function connectDatabase() {
  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 15000,
    autoIndex: true,
  });
  console.log('[BALOR WAX] Base de données connectée');

  mongoose.connection.on('error', (err) => {
    console.error('[BALOR WAX] Erreur MongoDB :', err.message);
  });
}

export async function disconnectDatabase() {
  await mongoose.connection.close();
}
