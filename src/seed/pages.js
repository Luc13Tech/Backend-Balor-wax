// Chemin : src/seed/pages.js
// Pages prévues par la plateforme, créées une seule fois si elles n'existent pas.
// Les textes repris ici proviennent uniquement de la présentation de marque et du cahier
// des charges de BALOR WAX. Les pages légales et commerciales sont créées vides et non publiées.
import { Page } from '../models/Page.js';

const HOME_SECTIONS = [
  {
    kind: 'hero',
    eyebrow: 'Maroquinerie et accessoires en pagne faits main',
    title: 'L’élégance africaine, façonnée à la main.',
    subtitle: 'L’art et la créativité dans votre quotidien et à votre service.',
    buttons: [
      { label: 'Découvrir la boutique', link: '/boutique', style: 'principal' },
      { label: 'Commander sur WhatsApp', link: 'whatsapp', style: 'whatsapp' },
    ],
  },
  { kind: 'categories', title: 'Nos univers' },
  { kind: 'produits', title: 'Nouveautés', products: { mode: 'nouveautes', limit: 8 } },
  {
    kind: 'valeurs',
    title: 'Ce qui nous guide',
    entries: [
      { title: 'Authenticité' },
      { title: 'Créativité' },
      { title: 'Élégance' },
      { title: 'Africanité' },
      { title: 'Savoir-faire' },
    ],
  },
  { kind: 'collections', title: 'Collections', visible: false },
  { kind: 'galerie', title: 'Galerie', visible: false },
];

const DEFAULT_PAGES = [
  { key: 'accueil', title: 'Accueil', sections: HOME_SECTIONS },
  {
    key: 'a-propos',
    title: 'À propos',
    intro: 'BALOR WAX est une marque de maroquinerie et d’accessoires en pagne faits main.',
    sections: [
      { kind: 'texte', title: 'Notre vision', body: 'Devenir une grande marque africaine de mode et d’accessoires, reconnue à l’échelle internationale pour l’élégance, l’exclusivité, la qualité et l’originalité de ses créations.' },
      {
        kind: 'valeurs',
        title: 'Nos valeurs',
        entries: [{ title: 'Authenticité' }, { title: 'Créativité' }, { title: 'Élégance' }, { title: 'Africanité' }, { title: 'Savoir-faire' }],
      },
    ],
  },
  { key: 'personnalisation', title: 'Personnalisation', published: false, sections: [] },
  { key: 'contact', title: 'Contact et aide', sections: [{ kind: 'faq', title: 'Questions fréquentes', visible: false }] },
  { key: 'livraison', title: 'Livraison', published: false, showInFooter: true },
  { key: 'retours', title: 'Retours, échanges et remboursements', published: false, showInFooter: true },
  { key: 'confidentialite', title: 'Politique de confidentialité', published: false, showInFooter: true },
  { key: 'cgv', title: 'Conditions générales de vente', published: false, showInFooter: true },
  { key: 'mentions-legales', title: 'Mentions légales', published: false, showInFooter: true },
];

export async function seedPages() {
  for (const page of DEFAULT_PAGES) {
    // eslint-disable-next-line no-await-in-loop
    const exists = await Page.exists({ key: page.key });
    // eslint-disable-next-line no-await-in-loop
    if (!exists) await Page.create({ ...page, system: true });
  }
}
