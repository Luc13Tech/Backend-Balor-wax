<!-- Chemin : README.md -->
# API BALOR WAX

API de la plateforme BALOR WAX : catalogue, stocks, commandes, contenus et administration.

## Technologies

Node.js 20 ou plus, Express 5, MongoDB (Mongoose), Brevo (e-mails), Cloudinary (photos et vidéos). Hébergement sur Render.

## Mise en route sur Render

1. Nouveau service **Web Service** relié au dépôt `Luc13Tech/Backend-Balor-wax`, branche `main`.
2. Commande de construction : `npm install` · Commande de démarrage : `npm start`.
3. Chemin de vérification (Health Check Path) : `/api/health`.
4. Créer les variables d'environnement listées dans `.env.example`.
5. Au premier démarrage, le compte du super-administrateur est créé à partir de `SUPERADMIN_EMAIL` et `SUPERADMIN_INITIAL_PASSWORD` (mot de passe provisoire, à remplacer à la première connexion).

## Connexion à l'administration

- Adresse e-mail et mot de passe, sans code par e-mail.
- Les comptes sont créés par le super-administrateur avec un mot de passe provisoire, à remplacer à la première connexion.
- Mot de passe oublié : le super-administrateur fixe un nouveau mot de passe provisoire (Comptes et rôles).
- Super-administrateur bloqué hors de son compte : saisir une **nouvelle** valeur dans `SUPERADMIN_INITIAL_PASSWORD` sur Render puis redémarrer ; elle devient son mot de passe provisoire (appliquée une seule fois).
- Après 5 mots de passe erronés, le compte est bloqué 15 minutes.

## Rôles

| Rôle | Accès |
| --- | --- |
| Super-administrateur | Tout, y compris comptes, réglages et journal |
| Gestionnaire | Tableau de bord, commandes, catalogue, stocks, médias, livraison, messages |
| Éditeur | Tableau de bord, contenus, médias, référencement |

## Routes disponibles

| Méthode | Adresse | Rôle |
| --- | --- | --- |
| GET | `/api/health` | État du service |
| GET | `/api/settings/public` | Réglages publics du site |
| POST | `/api/auth/login` | Connexion (e-mail et mot de passe) |
| GET | `/api/auth/me` | Compte connecté |
| POST | `/api/auth/password` | Changement de mot de passe |
| POST | `/api/auth/logout` | Déconnexion |
| GET | `/api/admin/settings` | Réglages visibles selon le rôle |
| PUT | `/api/admin/settings/:section` | Modification d'une section |
| GET, POST | `/api/admin/admins` | Liste et création de comptes |
| PATCH, DELETE | `/api/admin/admins/:id` | Modification et suppression |
| POST | `/api/admin/admins/:id/password` | Nouveau mot de passe provisoire |
| GET | `/api/admin/audit` | Journal des actions |

| GET | `/api/catalog/categories` | Catégories actives (avec sous-catégories) |
| GET | `/api/catalog/collections` | Collections actives |
| GET | `/api/catalog/filters` | Données des filtres de la boutique |
| GET | `/api/catalog/products` | Produits publiés (recherche, filtres, tri, pages) |
| GET | `/api/catalog/products/:slug` | Fiche produit et produits associés |
| GET | `/api/catalog/suggest?q=` | Suggestions de recherche |
| GET, POST | `/api/admin/categories` | Liste et création |
| PATCH, DELETE | `/api/admin/categories/:id` | Modification et suppression |
| PUT | `/api/admin/categories/reorder` | Ordre d'affichage |
| GET, POST | `/api/admin/collections` | Liste et création |
| PATCH, DELETE | `/api/admin/collections/:id` | Modification et suppression |
| PUT | `/api/admin/collections/reorder` | Ordre d'affichage |
| GET, POST | `/api/admin/products` | Liste filtrée et création |
| GET, PATCH, DELETE | `/api/admin/products/:id` | Détail, modification, suppression |
| POST | `/api/admin/products/:id/duplicate` | Copie d'un produit (non publiée) |
| GET | `/api/admin/stock` | Vue des stocks (faible, épuisé, sur commande) |
| PATCH | `/api/admin/products/:id/stock` | Nouvelle quantité ou ajustement (+/−) |
| GET | `/api/admin/media/signature` | Autorisation d'envoi direct vers Cloudinary |
| GET, POST | `/api/admin/media` | Médiathèque : liste et enregistrement |
| PATCH, DELETE | `/api/admin/media/:id` | Texte alternatif, suppression (refusée si utilisé) |
| GET | `/api/admin/media/:id/usage` | Où le fichier est utilisé |

| GET | `/api/pages/:key` | Contenu publié d'une page (accueil, a-propos…) |
| GET | `/api/pages/footer` | Pages affichées dans le pied de page |
| GET | `/api/delivery/zones` | Zones de livraison actives |
| POST | `/api/uploads/images` | Photos d'une demande personnalisée (3 × 5 Mo, JPG/PNG/WebP) |
| POST | `/api/orders` | Enregistrement de la demande, puis lien WhatsApp prérempli |
| POST | `/api/orders/track` | Suivi (référence + téléphone) |
| POST | `/api/messages` | Contact, renseignement, personnalisation |
| POST | `/api/stats/visit` | Page vue (sans cookie) |
| GET | `/api/seo/sitemap.xml` | Plan du site |
| GET | `/api/admin/dashboard?days=30` | Tableau de bord |
| GET | `/api/admin/notifications` | Compteurs des pastilles |
| GET | `/api/admin/orders` | Commandes : recherche et filtres |
| GET | `/api/admin/orders/export` | Export CSV |
| GET | `/api/admin/orders/:id` | Fiche commande et messages types WhatsApp |
| PATCH | `/api/admin/orders/:id/amounts` | Lignes, livraison, personnalisation, remise, confirmation du montant |
| PATCH | `/api/admin/orders/:id/custom-request` | Étude de la demande personnalisée |
| PATCH | `/api/admin/orders/:id/status` | Statut de commande |
| POST, DELETE | `/api/admin/orders/:id/payments` | Fonds vérifiés reçus / remboursement |
| PATCH | `/api/admin/orders/:id/payment-status` | « À vérifier » ou « Non payé » |
| PATCH | `/api/admin/orders/:id/contact` | Contact WhatsApp effectué ou à effectuer |
| POST | `/api/admin/orders/:id/notes` | Note interne |
| GET, POST, PATCH, DELETE | `/api/admin/delivery-zones` | Zones et tarifs de livraison |
| GET, PATCH, DELETE | `/api/admin/messages` | Messages reçus |
| GET, POST, PUT, DELETE | `/api/admin/pages` | Contenus des pages et sections |

### Commandes via WhatsApp (cahier fonctionnel)

1. La demande est **enregistrée avant** l'ouverture de WhatsApp, avec une référence `BW-AAAA-0001` et une copie figée des articles. Les prix sont recalculés par le serveur.
2. Le message WhatsApp prérempli est généré à partir du modèle saisi dans l'administration et correspond exactement à la demande.
3. Statuts de commande : En attente de vérification du stock → En attente de paiement → En préparation → En livraison → Livrée (ou Annulée, motif obligatoire).
4. Statuts de paiement, distincts : Non payé, À vérifier, Partiellement reçu, Payé / vérifié, Remboursé. Seuls les fonds enregistrés par l'administratrice rendent une commande « Payé / vérifié ».
5. Le passage « En préparation » est refusé tant que le paiement intégral n'est pas vérifié. Le stock est déduit à ce moment, et remis en cas d'annulation.
6. Frais de livraison, numéros de dépôt, opérateurs, instructions, modèles de messages, délai de relance et e-mail d'alerte : tout se règle dans l'administration. Rien n'est prérempli à part le numéro WhatsApp fourni.

### Disponibilité automatique

Calculée à chaque enregistrement à partir du stock : **Disponible**, **Stock faible** (sous le seuil du produit), **Sur commande** ou **Épuisé** (selon le réglage du produit quand le stock tombe à zéro). Un produit « fait sur commande » est toujours affiché « Sur commande ». Une catégorie désactivée masque ses produits et ses sous-catégories.

### Photos et vidéos

L'administration demande une signature à l'API, envoie le fichier directement à Cloudinary (photos jusqu'à 10 Mo, vidéos jusqu'à 100 Mo), puis l'enregistre dans la médiathèque. Seuls les fichiers du compte Cloudinary de la plateforme sont acceptés dans les fiches.

Sections de réglages : `brand`, `contact`, `socials`, `order`, `payment`, `catalog`, `announcement`, `seo`, `analytics`, `maintenance`.

Toutes les requêtes de l'administration (hors lecture) doivent porter l'en-tête `x-balor-admin: 1`.
