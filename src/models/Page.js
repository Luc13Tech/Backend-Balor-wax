// Chemin : src/models/Page.js
// Contenus éditables des pages du site, organisés en sections ordonnables et masquables.
// Aucun texte commercial ou juridique n'est inventé : les pages légales restent vides
// (et non publiées) tant que BALOR WAX n'a pas fourni ses textes.
import mongoose from 'mongoose';
import { imageSchema, videoSchema, seoSchema } from './shared.js';

const { Schema } = mongoose;

export const SECTION_KINDS = Object.freeze({
  hero: 'Bannière principale',
  texte: 'Texte',
  image_texte: 'Image et texte',
  categories: 'Catégories mises en avant',
  produits: 'Sélection de produits',
  collections: 'Collections',
  valeurs: 'Valeurs / points forts',
  galerie: 'Galerie photos',
  video: 'Vidéo',
  faq: 'Questions fréquentes',
  appel: 'Appel à l’action',
  etapes: 'Savoir-faire en étapes',
  chiffres: 'Chiffres clés',
  temoignages: 'Avis clients',
  bandeau: 'Bandeau défilant',
});

const buttonSchema = new Schema(
  { label: { type: String, maxlength: 60 }, link: { type: String, maxlength: 300 }, style: { type: String, enum: ['principal', 'secondaire', 'whatsapp'], default: 'principal' } },
  { _id: false }
);

const entrySchema = new Schema(
  {
    title: { type: String, default: '', maxlength: 160 },
    text: { type: String, default: '', maxlength: 3000 },
    image: { type: imageSchema, default: null },
    link: { type: String, default: '', maxlength: 300 },
  },
  { _id: true }
);

const sectionSchema = new Schema({
  kind: { type: String, enum: Object.keys(SECTION_KINDS), required: true },
  visible: { type: Boolean, default: true },
  eyebrow: { type: String, default: '', maxlength: 80 },
  title: { type: String, default: '', maxlength: 200 },
  subtitle: { type: String, default: '', maxlength: 400 },
  body: { type: String, default: '', maxlength: 12000 },
  image: { type: imageSchema, default: null },
  images: { type: [imageSchema], default: [] },
  video: { type: videoSchema, default: null }, // une seule vidéo, recadrée automatiquement selon l'écran
  focus: { type: String, enum: ['gauche', 'centre', 'droite'], default: 'centre' }, // partie gardée visible sur téléphone
  overlay: { type: Number, default: 45, min: 0, max: 90 }, // voile sur la vidéo / l'image, en %
  imagePosition: { type: String, enum: ['gauche', 'droite'], default: 'droite' },
  buttons: { type: [buttonSchema], default: [] },
  entries: { type: [entrySchema], default: [] },
  // Sections « produits » : choix automatique ou manuel
  products: {
    mode: { type: String, enum: ['nouveautes', 'vedette', 'collection', 'categorie', 'manuel'], default: 'nouveautes' },
    reference: { type: String, default: '', maxlength: 90 }, // slug de la collection ou de la catégorie
    ids: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    limit: { type: Number, default: 8, min: 1, max: 24 },
  },
});

const pageSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, maxlength: 60 },
    title: { type: String, required: true, maxlength: 160 },
    intro: { type: String, default: '', maxlength: 1000 },
    published: { type: Boolean, default: true },
    system: { type: Boolean, default: false }, // page prévue par la plateforme (non supprimable)
    showInFooter: { type: Boolean, default: false },
    sections: { type: [sectionSchema], default: [] },
    seo: { type: seoSchema, default: () => ({}) },
    updatedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Page = mongoose.model('Page', pageSchema);
