// Chemin : src/controllers/pages.controller.js
// Contenus des pages : lecture publique, modification par l'administration.
import { z } from 'zod';
import { Page, SECTION_KINDS } from '../models/Page.js';
import { audit } from '../utils/audit.js';
import { slugify } from '../utils/slug.js';
import { text, objectId } from '../validators/common.js';
import { imageInput, videoInput, seoInput } from '../validators/catalog.js';
import { badRequest, notFound, conflict } from '../utils/HttpError.js';

const link = z.string().trim().max(300).refine((v) => v === '' || v === 'whatsapp' || /^\/[^\s]*$/.test(v) || /^https?:\/\/[^\s]+$/i.test(v), 'Lien invalide.');

const sectionInput = z.object({
  _id: objectId.optional(),
  kind: z.enum(Object.keys(SECTION_KINDS)),
  visible: z.boolean().default(true),
  eyebrow: text(80, 'Le petit titre').default(''),
  title: text(200, 'Le titre').default(''),
  subtitle: text(400, 'Le sous-titre').default(''),
  body: text(12000, 'Le texte').default(''),
  image: imageInput.nullable().default(null),
  images: z.array(imageInput).max(30).default([]),
  video: videoInput.nullable().default(null),
  focus: z.enum(['gauche', 'centre', 'droite']).default('centre'),
  overlay: z.number().int().min(0).max(90).default(45),
  imagePosition: z.enum(['gauche', 'droite']).default('droite'),
  buttons: z.array(z.object({ label: text(60, 'Le bouton').min(1), link, style: z.enum(['principal', 'secondaire', 'whatsapp']).default('principal') })).max(3).default([]),
  entries: z
    .array(z.object({ _id: objectId.optional(), title: text(160, 'Le titre').default(''), text: text(3000, 'Le texte').default(''), image: imageInput.nullable().default(null), link: link.default('') }))
    .max(40)
    .default([]),
  products: z
    .object({
      mode: z.enum(['nouveautes', 'vedette', 'collection', 'categorie', 'manuel']).default('nouveautes'),
      reference: z.string().trim().max(90).default(''),
      ids: z.array(objectId).max(24).default([]),
      limit: z.number().int().min(1).max(24).default(8),
    })
    .default({}),
});

export const pageInput = z.object({
  title: text(160, 'Le titre').min(1, 'Le titre est obligatoire.'),
  intro: text(1000, 'L’introduction').default(''),
  published: z.boolean().default(true),
  showInFooter: z.boolean().default(false),
  sections: z.array(sectionInput).max(40).default([]),
  seo: seoInput.default({}),
});
export const pageUpdate = pageInput.partial();
export const pageCreate = pageInput.extend({ key: z.string().trim().max(60).optional() });

// ---------- Public ----------
export async function publicPage(req, res) {
  const page = await Page.findOne({ key: req.params.key, published: true }).lean();
  if (!page) throw notFound('Page introuvable.');
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    item: {
      key: page.key,
      title: page.title,
      intro: page.intro,
      sections: page.sections.filter((s) => s.visible),
      seo: page.seo,
      updatedAt: page.updatedAt,
    },
  });
}

// Liens du pied de page (pages publiées seulement)
export async function footerPages(_req, res) {
  const pages = await Page.find({ published: true, showInFooter: true }).select('key title').sort({ title: 1 }).lean();
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ items: pages.map((p) => ({ key: p.key, title: p.title })) });
}

// ---------- Administration ----------
export async function listPages(_req, res) {
  const items = await Page.find().select('key title published system showInFooter updatedAt updatedBy sections.kind').sort({ system: -1, title: 1 }).lean();
  res.json({ items: items.map((p) => ({ ...p, sectionsCount: p.sections.length, sections: undefined })), kinds: SECTION_KINDS });
}

export async function getPage(req, res) {
  const item = await Page.findOne({ key: req.params.key });
  if (!item) throw notFound('Page introuvable.');
  res.json({ item, kinds: SECTION_KINDS });
}

export async function createPage(req, res) {
  const key = slugify(req.body.key || req.body.title);
  if (await Page.exists({ key })) throw conflict('Une page existe déjà avec cette adresse.');
  const item = await Page.create({ ...req.body, key, system: false, updatedBy: req.admin.email });
  await audit(req, 'page_creee', { target: key });
  res.status(201).json({ item });
}

export async function updatePage(req, res) {
  const item = await Page.findOne({ key: req.params.key });
  if (!item) throw notFound('Page introuvable.');
  item.set({ ...req.body, updatedBy: req.admin.email });
  await item.save();
  await audit(req, 'page_modifiee', { target: item.key, details: { champs: Object.keys(req.body) } });
  res.json({ item });
}

export async function deletePage(req, res) {
  const item = await Page.findOne({ key: req.params.key });
  if (!item) throw notFound('Page introuvable.');
  if (item.system) throw badRequest('Cette page fait partie du site : vous pouvez la masquer, mais pas la supprimer.');
  await item.deleteOne();
  await audit(req, 'page_supprimee', { target: item.key });
  res.json({ ok: true });
}
