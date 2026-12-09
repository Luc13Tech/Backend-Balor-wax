// Chemin : src/utils/codes.js
// Génération et vérification des codes à 6 chiffres envoyés par e-mail.
import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function generateCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

// Le code n'est jamais stocké en clair : seule son empreinte est conservée
export function hashCode(code) {
  return crypto.createHmac('sha256', env.jwtSecret).update(String(code)).digest('hex');
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function randomId(bytes = 24) {
  return crypto.randomBytes(bytes).toString('hex');
}
