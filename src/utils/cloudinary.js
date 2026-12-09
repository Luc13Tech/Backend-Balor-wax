// Chemin : src/utils/cloudinary.js
// Échanges avec Cloudinary sans dépendance externe :
// - signature des envois directs depuis l'administration (le fichier ne transite pas par le serveur),
// - suppression d'un fichier, contrôle des adresses reçues.
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { HttpError } from './HttpError.js';

export const ROOT_FOLDER = 'balorwax';

export const UPLOAD_RULES = Object.freeze({
  image: { formats: 'jpg,jpeg,png,webp,avif', maxBytes: 10 * 1024 * 1024 },
  video: { formats: 'mp4,webm,mov', maxBytes: 100 * 1024 * 1024 },
});

export const FOLDERS = Object.freeze(['produits', 'categories', 'collections', 'pages', 'marque', 'videos', 'divers']);

function assertConfigured() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new HttpError(503, 'Le stockage des photos n’est pas encore configuré (variables Cloudinary).');
  }
}

function sign(params) {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + env.cloudinary.apiSecret).digest('hex');
}

// Paramètres signés pour un envoi direct navigateur → Cloudinary
export function uploadSignature(resourceType, folder) {
  assertConfigured();
  const rules = UPLOAD_RULES[resourceType];
  const params = {
    timestamp: Math.floor(Date.now() / 1000),
    folder: `${ROOT_FOLDER}/${folder}`,
    allowed_formats: rules.formats,
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/${resourceType}/upload`,
    apiKey: env.cloudinary.apiKey,
    cloudName: env.cloudinary.cloudName,
    ...params,
    signature: sign(params),
    maxBytes: rules.maxBytes,
  };
}

export async function destroy(publicId, resourceType = 'image') {
  assertConfigured();
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000), invalidate: 'true' };
  const body = new URLSearchParams({ ...params, api_key: env.cloudinary.apiKey, signature: sign(params) });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/${resourceType}/destroy`, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data.result && !['ok', 'not found'].includes(data.result))) {
    throw new HttpError(502, 'Le fichier n’a pas pu être supprimé du stockage.');
  }
  return data.result;
}

// Vérifie qu'un fichier provient bien du compte Cloudinary de la plateforme
export function isOwnMedia(url, publicId) {
  if (!url) return !publicId;
  const base = `https://res.cloudinary.com/${env.cloudinary.cloudName}/`;
  const urlOk = Boolean(env.cloudinary.cloudName) && url.startsWith(base);
  const idOk = !publicId || publicId.startsWith(`${ROOT_FOLDER}/`);
  return urlOk && idOk;
}
