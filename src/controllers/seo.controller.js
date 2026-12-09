// Chemin : src/controllers/seo.controller.js
// Plan du site (sitemap.xml) généré à partir du catalogue publié.
// Côté Vercel, /sitemap.xml est redirigé vers cette adresse.
import { env } from '../config/env.js';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Collection } from '../models/Collection.js';
import { Page } from '../models/Page.js';
import { baseFilter } from './catalog.controller.js';

const STATIC_PAGES = ['/boutique', '/collections', '/suivi'];
// Pages de contenu : adresse propre pour les pages prévues, /p/… pour les pages ajoutées
const SYSTEM_PATHS = { accueil: '/', 'a-propos': '/a-propos', personnalisation: '/personnalisation', contact: '/contact', livraison: '/livraison', retours: '/retours', confidentialite: '/confidentialite', cgv: '/cgv', 'mentions-legales': '/mentions-legales' };
export const pagePath = (key) => SYSTEM_PATHS[key] || `/p/${key}`;

const xmlEscape = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

export async function sitemap(_req, res) {
  const site = env.siteUrl;
  const base = await baseFilter();
  const [products, categories, collections, pages] = await Promise.all([
    Product.find(base).select('slug updatedAt images').lean(),
    Category.find({ active: true }).select('slug updatedAt').lean(),
    Collection.find({ active: true }).select('slug updatedAt').lean(),
    Page.find({ published: true }).select('key updatedAt').lean(),
  ]);
  const url = (loc, lastmod, extra = '') =>
    `<url><loc>${xmlEscape(site + loc)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}${extra}</url>`;

  const body = [
    ...pages.map((p) => url(pagePath(p.key), p.updatedAt)),
    ...STATIC_PAGES.map((p) => url(p)),
    ...categories.map((c) => url(`/boutique/categorie/${c.slug}`, c.updatedAt)),
    ...collections.map((c) => url(`/collections/${c.slug}`, c.updatedAt)),
    ...products.map((p) =>
      url(`/produit/${p.slug}`, p.updatedAt, (p.images || []).slice(0, 3).map((i) => `<image:image><image:loc>${xmlEscape(i.url)}</image:loc></image:image>`).join(''))
    ),
  ].join('');

  res.set('Content-Type', 'application/xml; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=3600');
  res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${body}</urlset>`);
}
