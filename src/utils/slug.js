// Chemin : src/utils/slug.js
// Adresses lisibles (« Éventail Akwaba » → « eventail-akwaba »), uniques par collection.
import mongoose from 'mongoose';

export function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'element';
}

// Renvoie un slug libre en ajoutant -2, -3… si nécessaire
export async function uniqueSlug(Model, base, excludeId) {
  const root = slugify(base);
  let candidate = root;
  for (let i = 2; i < 500; i += 1) {
    const filter = { slug: candidate };
    if (excludeId) filter._id = mongoose.trusted({ $ne: excludeId });
    // eslint-disable-next-line no-await-in-loop
    const taken = await Model.exists(filter);
    if (!taken) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${Date.now()}`;
}

// Échappe un texte pour une recherche par expression régulière
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
