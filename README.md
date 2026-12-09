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

## Routes disponibles (lot 1)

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

Sections de réglages : `brand`, `contact`, `socials`, `order`, `payment`, `catalog`, `announcement`, `seo`, `analytics`, `maintenance`.

Toutes les requêtes de l'administration (hors lecture) doivent porter l'en-tête `x-balor-admin: 1`.
