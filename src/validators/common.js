// Chemin : src/validators/common.js
// Règles de validation réutilisées dans toute l'API.
import { z } from 'zod';

export const email = z
  .string({ required_error: 'L’adresse e-mail est obligatoire.' })
  .trim()
  .toLowerCase()
  .max(160)
  .email('Adresse e-mail invalide.');

export const password = z
  .string({ required_error: 'Le mot de passe est obligatoire.' })
  .min(10, 'Le mot de passe doit contenir au moins 10 caractères.')
  .max(128, 'Le mot de passe est trop long.')
  .regex(/[A-Za-zÀ-ÿ]/, 'Le mot de passe doit contenir au moins une lettre.')
  .regex(/\d/, 'Le mot de passe doit contenir au moins un chiffre.');

export const code6 = z.string().trim().regex(/^\d{6}$/, 'Le code doit comporter 6 chiffres.');

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Identifiant invalide.');

// Texte court nettoyé
export const text = (max, label = 'Ce champ') =>
  z.string().trim().max(max, `${label} ne doit pas dépasser ${max} caractères.`);

// Lien : vide ou adresse http(s)
export const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Lien invalide (il doit commencer par https://).');

// Numéro de téléphone : vide ou chiffres, espaces, +, tirets, points, parenthèses
export const phone = z
  .string()
  .trim()
  .max(40)
  .refine((v) => v === '' || /^[+\d][\d\s.\-()]{5,}$/.test(v), 'Numéro de téléphone invalide.');

// Fichier Cloudinary déjà envoyé (url + identifiant)
export const mediaRef = z.object({
  url: optionalUrl.default(''),
  publicId: z.string().trim().max(300).default(''),
});
