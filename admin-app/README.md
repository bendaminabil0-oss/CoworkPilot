# Cowork Pilot · Administration

Application Next.js autonome pour accepter ou refuser l’ouverture de nouveaux espaces Cowork Pilot. Elle utilise la base et les comptes Supabase du projet principal.

## Démarrage local

Dans ce dossier, copiez `.env.example` vers `.env.local` et renseignez `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` avec les valeurs du projet Cowork Pilot. La clé serveur sert à activer le compte lors de l’approbation. Gardez-la dans l’environnement serveur.

```sh
npm ci
npm run dev
```

L’interface est disponible sur [127.0.0.1:3001](http://127.0.0.1:3001).

## Hébergement

Créez un projet Next.js indépendant chez votre hébergeur avec `admin-app` comme dossier racine. Configurez les variables Supabase côté serveur, puis lancez `npm run build` et `npm start` si l’hébergeur demande une commande de démarrage. L’application utilise des Server Actions et nécessite un serveur Next.js avec HTTPS.

Définissez `ADMIN_APP_URL` dans le projet principal avec l’URL HTTPS de l’administration pour rediriger sa route `/admin`. Les deux applications ont leurs propres sessions.

## Validation des demandes

Appliquez les migrations depuis le dépôt principal avant de déployer les deux applications. Le droit d’administration repose sur l’identifiant Supabase Auth enregistré dans `pilot_private.admins`. La liste et les décisions sont contrôlées dans la base et chaque décision est inscrite dans le journal du coworking.

Le formulaire présente le nom du responsable, l’e-mail, le téléphone, la ville et le nom du coworking dans la file **En attente**. Cliquez sur **Approuver** pour activer le compte et démarrer ses 7 jours d’essai. Le responsable se connecte avec le mot de passe choisi pendant l’inscription. Le parcours de demande fonctionne sans e-mail de confirmation. L’onglet **Refusées** permet de réexaminer une demande.
