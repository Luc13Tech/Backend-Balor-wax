// Chemin : src/config/env.js
// Lecture et contrôle des variables d'environnement. Le serveur refuse de
// démarrer si une variable indispensable manque ou est trop faible.

const isProd = process.env.NODE_ENV === 'production';

function required(name) {
  const value = (process.env[name] || '').trim();
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

function list(name) {
  return (process.env[name] || '')
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) {
  throw new Error('JWT_SECRET doit contenir au moins 32 caractères.');
}

const frontendUrls = list('FRONTEND_URLS');
if (isProd && frontendUrls.length === 0) {
  throw new Error('FRONTEND_URLS doit contenir au moins une adresse en production.');
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT) || 10000,
  mongodbUri: required('MONGODB_URI'),
  jwtSecret,
  frontendUrls,
  cookieDomain: (process.env.COOKIE_DOMAIN || '').trim() || undefined,
  brevoApiKey: (process.env.BREVO_API_KEY || '').trim(),
  mailFromEmail: (process.env.MAIL_FROM_EMAIL || '').trim(),
  mailFromName: (process.env.MAIL_FROM_NAME || 'BALOR WAX').trim(),
  notifyEmail: (process.env.NOTIFY_EMAIL || '').trim(),
  adminUrl: (process.env.ADMIN_URL || '').trim().replace(/\/+$/, ''),
  // Adresse publique du site (liens de suivi, plan du site) ; par défaut la première de FRONTEND_URLS
  siteUrl: ((process.env.SITE_URL || '').trim() || frontendUrls[0] || '').replace(/\/+$/, ''),
  superadminEmail: (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase(),
  superadminInitialPassword: process.env.SUPERADMIN_INITIAL_PASSWORD || '',
  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  },
});
