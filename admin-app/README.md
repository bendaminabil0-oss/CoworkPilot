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

Dans **En attente**, vérifiez les coordonnées du responsable et sélectionnez la formule convenue avant de cliquer sur **Approuver**.

| Formule | Tarif | Durée |
| --- | --- | --- |
| Essai | Gratuit | 7 jours |
| Mensuel | 249 DH par mois | 1 mois |
| Annuel | 2 400 DH par an, soit 200 DH par mois | 1 an |

L’accès commence le jour de l’approbation, à la date locale de Casablanca. Le responsable se connecte avec le mot de passe choisi pendant l’inscription, sans e-mail de confirmation. L’approbation ne déclenche aucun prélèvement. L’onglet **Approuvées** présente la formule et la date de fin. Vous pouvez refuser une demande sans choisir de formule, puis la réexaminer dans **Refusées**.

Appliquez les migrations `202612200001_subscription_catalog.sql` et `202612200002_approval_plans.sql` dans cet ordre. Déployez les deux applications avec ces migrations, car la décision d’approbation exige désormais le paramètre `p_plan`.
