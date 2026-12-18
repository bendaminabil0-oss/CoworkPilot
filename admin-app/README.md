# Cowork Pilot · Administration

Application Next.js autonome pour accepter ou refuser l’ouverture de nouveaux espaces Cowork Pilot. Elle utilise la base et les comptes Supabase du projet principal.

## Démarrage local

Dans ce dossier, copiez `.env.example` vers `.env.local` et renseignez `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` avec les valeurs du projet Cowork Pilot. La clé serveur sert à activer le compte lors de l’approbation. Gardez-la dans l’environnement serveur.

```sh
npm ci
npm run dev
```

L’interface est disponible sur [127.0.0.1:3001/admin](http://127.0.0.1:3001/admin).

## Hébergement

Le fichier vercel.json à la racine du dépôt distribue les requêtes sous /admin au service admin-app, y compris ses ressources Next.js. Le reste va au service app. Ne définissez pas ADMIN_APP_URL sur Vercel. Les deux services utilisent directement Supabase et conservent des sessions distinctes. Les clés restent côté serveur.

Configurez DATABASE_URL et les trois variables Supabase du projet principal dans Vercel. Définissez PUBLIC_URL sur l’origine HTTPS du site. Lancez `vercel dev` à la racine pour tester les deux services ensemble. Pour deux serveurs locaux indépendants, définissez ADMIN_APP_URL=http://127.0.0.1:3001/admin dans le projet principal.

## Validation des demandes

Appliquez les migrations depuis le dépôt principal avant de déployer les deux applications. Le droit d’administration repose sur l’identifiant Supabase Auth enregistré dans `pilot_private.admins`. La liste et les décisions sont contrôlées dans la base et chaque décision est inscrite dans le journal du coworking.

Le formulaire présente le nom du responsable, l’e-mail, le téléphone, la ville et le nom du coworking dans la file **En attente**. Cliquez sur **Approuver** pour activer le compte et démarrer ses 7 jours d’essai. Le responsable se connecte avec le mot de passe choisi pendant l’inscription. Le parcours de demande fonctionne sans e-mail de confirmation. L’onglet **Refusées** permet de réexaminer une demande.
