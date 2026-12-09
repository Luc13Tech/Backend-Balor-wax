// Chemin : src/utils/uploads.js
// Photos jointes par les clients (demandes personnalisées) : 3 fichiers au maximum,
// 5 Mo chacun, JPG, PNG ou WebP. Le contenu réel du fichier est contrôlé avant l'envoi
// vers Cloudinary (dossier balorwax/demandes).
import multer from 'multer';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { badRequest, HttpError } from './HttpError.js';
import { ROOT_FOLDER } from './cloudinary.js';

export const MAX_FILES = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: MAX_FILES, fields: 5 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED.includes(file.mimetype)) return cb(badRequest('Formats acceptés : JPG, PNG ou WebP.'));
    cb(null, true);
  },
});

// Middleware Express : traduit les erreurs de multer en messages clairs
export function customerImages(req, res, next) {
  upload.array('images', MAX_FILES)(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(badRequest('Chaque image doit peser 5 Mo au maximum.'));
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return next(badRequest('3 images au maximum.'));
    return next(err.status ? err : badRequest('Envoi du fichier impossible.'));
  });
}

// Vérification des premiers octets (signature réelle du fichier)
function realType(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

export async function uploadCustomerImages(files) {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) throw new HttpError(503, 'L’envoi d’images est momentanément indisponible.');

  const results = [];
  for (const file of files || []) {
    const kind = realType(file.buffer);
    if (!kind) throw badRequest('Un des fichiers n’est pas une image valide.');

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `${ROOT_FOLDER}/demandes`;
    const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest('hex');

    const form = new FormData();
    form.append('file', new Blob([file.buffer], { type: file.mimetype }), `demande.${kind}`);
    form.append('folder', folder);
    form.append('timestamp', String(timestamp));
    form.append('api_key', apiKey);
    form.append('signature', signature);

    // eslint-disable-next-line no-await-in-loop
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    // eslint-disable-next-line no-await-in-loop
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.secure_url) throw new HttpError(502, 'L’image n’a pas pu être enregistrée. Réessayez.');
    results.push({ url: data.secure_url, publicId: data.public_id });
  }
  return results;
}

// Une image de demande doit venir de ce dossier précis
export function isCustomerImage(img) {
  return (
    img &&
    typeof img.url === 'string' &&
    typeof img.publicId === 'string' &&
    img.publicId.startsWith(`${ROOT_FOLDER}/demandes/`) &&
    img.url.startsWith(`https://res.cloudinary.com/${env.cloudinary.cloudName}/image/upload/`)
  );
}
