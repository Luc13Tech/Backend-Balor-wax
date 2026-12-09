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
5. Au premier démarrage, le compte du super-administrateur est créé à partir de `SUPERADMIN_EMAIL`.

## Connexion à l'administration

- Étape 1 : e-mail et mot de passe.
- Étape 2 : code à 6 chiffres reçu par e-mail (valable 10 minutes).
- Première connexion ou mot de passe oublié : un code reçu par e-mail permet de choisir son mot de passe.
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
| POST | `/api/auth/login` | Connexion, étape 1 |
| POST | `/api/auth/verify` | Connexion, étape 2 (code) |
| POST | `/api/auth/forgot` | Envoi d'un code de réinitialisation |
| POST | `/api/auth/reset` | Nouveau mot de passe avec le code |
| GET | `/api/auth/me` | Compte connecté |
| POST | `/api/auth/password` | Changement de mot de passe |
| POST | `/api/auth/logout` | Déconnexion |
| GET | `/api/admin/settings` | Réglages visibles selon le rôle |
| PUT | `/api/admin/settings/:section` | Modification d'une section |
| GET, POST | `/api/admin/admins` | Liste et création de comptes |
| PATCH, DELETE | `/api/admin/admins/:id` | Modification et suppression |
| POST | `/api/admin/admins/:id/invitation` | Renvoi de l'invitation |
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

### Disponibilité automatique

Calculée à chaque enregistrement à partir du stock : **Disponible**, **Stock faible** (sous le seuil du produit), **Sur commande** ou **Épuisé** (selon le réglage du produit quand le stock tombe à zéro). Un produit « fait sur commande » est toujours affiché « Sur commande ». Une catégorie désactivée masque ses produits et ses sous-catégories.

### Photos et vidéos

L'administration demande une signature à l'API, envoie le fichier directement à Cloudinary (photos jusqu'à 10 Mo, vidéos jusqu'à 100 Mo), puis l'enregistre dans la médiathèque. Seuls les fichiers du compte Cloudinary de la plateforme sont acceptés dans les fiches.

Sections de réglages : `brand`, `contact`, `socials`, `order`, `payment`, `catalog`, `announcement`, `seo`, `analytics`, `maintenance`.

Toutes les requêtes de l'administration (hors lecture) doivent porter l'en-tête `x-balor-admin: 1`.
