# Cowork Pilot

Application de gestion multi-coworking en français. Le site public, le poste de réception, la console gérant et l’administration plateforme sont servis par Next.js. Le téléphone utilise une application Expo. Les deux clients appellent les mêmes commandes serveur et les mêmes transactions PostgreSQL.

## Ouvrir la démonstration locale

Depuis la racine, avec Node.js 22.13 ou plus récent et npm :

```sh
npm ci
npm run dev
```

Ouvrir **http://127.0.0.1:3000**. La première requête métier initialise PostgreSQL embarqué (PGlite), applique les migrations et charge le seed dans `.cowork-local`. Un seul processus web doit ouvrir ce dossier. Le mode embarqué comporte des comptes de démonstration connus et se destine à une machine de développement. Les formulaires publics, QR, cartes PNG, reçus PDF et opérations financières fonctionnent sans compte fournisseur.

| Adresse de démonstration | Rôle |
| --- | --- |
| gerant@pilot.test | Gérant d’Atlas Cowork Casablanca |
| reception@pilot.test | Réception d’Atlas |
| rabat@pilot.test | Gérant de Rabat Centre |
| admin@pilot.test | Super Admin plateforme |

Mot de passe commun du seed local : **Atlas-Pilot-2026**. La page Connexion ouvre la console correspondant au compte. Le dashboard Atlas démarre avec une vente de 35 000 DH, un versement de 30 000 DH et un loyer payé de 21 000 DH. Ces données illustratives donnent 9 000 DH de solde et 5 000 DH de créance. Un coworking créé depuis le site commence avec une caisse vide.

## Rejouer le parcours de Sara

1. Sélectionner **S’inscrire** et remplir la demande d’accès. En mode local de démonstration, la première session ouvre le tableau de bord du gérant. Avec Supabase, l’administration choisit la formule lors de l’approbation de la demande. Dans **Paramètres**, définir le nom du coworking, les horaires, le scanner et les tarifs. Pour rejoindre une équipe, ouvrir directement le lien d’invitation. Avec Supabase Auth, définir la Site URL sur l’origine publique du site pour recevoir les liens de récupération.
2. Dans **Paramètres**, prévisualiser ou imprimer l’affiche. Ouvrir son lien dans un navigateur privé, renseigner Sara et son numéro. Dans **Admissions**, vérifier puis confirmer. Le chemin **Nouvelle admission** utilise la même opération de confirmation. Un téléphone déjà présent donne le choix entre rattachement et fiche distincte.
3. Télécharger la carte de Sara ou ouvrir WhatsApp. Le QR personnel encode un identifiant opaque. Le lien de récupération et le QR d’inscription sont différents. La réémission désactive l’ancienne carte.
4. Dans **Membres**, choisir Sara, puis **Ajouter un accès**, avec 500 DH versés. La fiche et la caisse indiquent 300 DH dus. Le premier règlement active l’accès par défaut. Le gérant peut exiger le règlement intégral.
5. Dans **Pointage**, scanner le QR et confirmer l’entrée. Le carnet passe à neuf jours. Un scan supplémentaire propose la sortie. Sortir et revenir le même jour conserve neuf jours. La recherche manuelle permet de reproduire le parcours sans périphérique. Le mode test du scanner affiche la lecture seule.
6. Dans **Caisse**, cliquer sur **Facture PDF** sur la ligne de la vente. Ouvrir **Encaisser** ou **Détails** pour retrouver les reçus de cette vente.
7. Le gérant peut ouvrir **Personnaliser les factures** ou **Paramètres → Factures**, choisir le modèle, la couleur, la police et le texte, puis télécharger un exemple avant de sauvegarder. Le logo du profil s’ajoute automatiquement. Les factures et reçus téléchargés par l’équipe utilisent la présentation actuelle du coworking. Le numéro, la date, l’émetteur, les lignes et le paiement sont figés à la première émission.

## Exécuter avec la pile Supabase locale

Prérequis : Supabase CLI et un moteur de conteneurs en fonctionnement. Utiliser ce dépôt dans un **nouveau projet local de développement**.

```sh
supabase start
supabase status
cp .env.example .env.local
```

Le premier démarrage initialise les migrations de `supabase/migrations` et `supabase/seed.sql`. Reporter dans `.env.local` la chaîne PostgreSQL locale, l’URL API, la clé publique et la clé serveur indiquées par la CLI (variables décrites dans le fichier exemple). Redémarrer `npm run dev`. Pour appliquer de nouvelles migrations sur ce projet local déjà initialisé : `supabase migration up --local`. Les comptes et mots de passe du seed sont réservés aux environnements de test.

En mode Supabase, le serveur vérifie le jeton auprès de Supabase Auth. Les accès métier transitent par les routes Next et une connexion PostgreSQL serveur. Les écritures directes client sont fermées par privilèges et RLS. Les références composées incluent l’espace. Les justificatifs ont une limite de 5 Mio et sont stockés dans le bucket privé `cowork-proofs`, sous un préfixe par espace ; le téléchargement vérifie le rôle gérant. En mode embarqué, les fichiers résident dans le dossier local et passent par la même vérification HTTP.

Le catalogue comprend un essai gratuit de 7 jours, un abonnement mensuel à 249 DH et un abonnement annuel à 2 400 DH, soit 200 DH par mois. La [console d’administration](admin-app/README.md) active la formule choisie à la date d’approbation. Les dates et le statut sont contrôlés à chaque opération métier et à l’ouverture des formulaires et cartes publics. Les données restent présentes après suspension.

## Utiliser la réception mobile

Sur un réseau de développement de confiance, lancer le serveur web à une adresse accessible depuis le téléphone. En mode local embarqué, arrêter d’abord le serveur de démonstration qui utilise le même dossier.

```sh
npx next dev --hostname 0.0.0.0 --port 3000
```

Dans un deuxième terminal :

```sh
cd mobile
npm ci
cp .env.example .env
# Modifier EXPO_PUBLIC_API_URL dans .env avec l’adresse LAN du serveur.
npm start
```

Utiliser un client Expo compatible avec le SDK 54, ou compiler l’application avec `npx expo run:android` ou `npx expo run:ios` et les outils natifs correspondants. Se connecter avec le compte de réception. Sélectionner l’espace, accorder la permission caméra et présenter la carte, puis confirmer l’entrée ou la sortie. La recherche manuelle reste accessible. Le jeton mobile est conservé par SecureStore ; une session expirée demande une nouvelle connexion.

## Intégrations optionnelles

Le web utilise WhatsApp avec texte et lien de récupération ; sur un navigateur compatible, le partage natif transmet le PNG. Une ouverture manuelle ne génère jamais de statut de livraison.

Configurer `PILOT_PROVIDERS` côté serveur sous forme d’objet JSON dont chaque clé est un UUID d’espace. Obtenir cet identifiant dans la réponse authentifiée à `me` ou dans la table `spaces`. Chaque objet espace peut contenir les entrées suivantes :

| Entrée | Champs de configuration | Validation réelle requise |
| --- | --- | --- |
| `apple` | `passTypeIdentifier`, `teamIdentifier`, `cert`, `key`, `wwdr` (PEM), `passphrase` si nécessaire, `icon` et `icon2x` (chemins PNG sur le serveur) | Certificat Pass Type ID, chaîne Apple et ajout sur iPhone |
| `google` | `issuerId`, `classId` (classe générique déjà créée), `email`, `privateKey` (PKCS8 PEM) | Compte émetteur autorisé, clé de service et ajout dans Wallet |
| `meta` | `phoneId`, `token`, `version`, `template`, `language` | Numéro WhatsApp Business configuré, modèle approuvé avec une variable de corps, webhook public HTTPS |

Définir aussi `PUBLIC_URL` pour l’origine Wallet, `META_VERIFY_TOKEN` pour la vérification GET et `META_APP_SECRET` pour la signature des notifications POST sur `/api/whatsapp`. Les clés de signature et la clé privilégiée Storage restent sur le serveur. Le lot d’envoi réserve ses destinataires en base avant les appels HTTP. Une réponse incertaine doit être rapprochée avant réémission. Les confirmations « envoyé », « livré » et « lu » viennent des notifications authentifiées du fournisseur.

## Recette et builds

```sh
npm run typecheck
npm test
npm run test:native
npm run build
npx playwright install chromium
npm run test:browser
cd mobile
npm run typecheck
npx expo export --platform ios --platform android --output-dir /tmp/cowork-mobile-export
```

Le test navigateur lance son propre serveur local et initialise une base temporaire. Pour utiliser Chrome installé sur macOS : `CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:browser`. Le test natif lance un PostgreSQL isolé (ports locaux 56384 et 56385) et simule le service de vérification d’identité. Le test de pass Apple requiert OpenSSL.

Les contrôles exécutés couvrent le parcours navigateur de la landing jusqu’au dashboard, le dépôt public, la lecture du QR dans le PNG, le scan HID simulé et la génération PDF. Les tests métier couvrent le retour après expiration, le doublon de téléphone, le blocage inter-espace, les rôles, la suspension et les KPI du seed. Le test PostgreSQL natif fait concourir huit entrées sur la même carte et deux confirmations sur le même créneau. Les contrats fournisseurs sont testés avec des clés de test ou des réponses simulées.

La pile Supabase en conteneurs, les callbacks réels des fournisseurs, les applications signées sur appareils et le scanner USB physique restent à vérifier. Les exports Expo produits sont des bundles applicatifs. Pour la mise à disposition commerciale, les prix, textes légaux, modèles de pièces et politique de conservation demandent validation.

## Organisation du dépôt

- `app/` contient les pages Next.js, la console, les composants carte et affiche et les routes serveur.
- `server/` contient les transactions, authentification, règles de portée, indicateurs et adaptateurs Wallet et Meta.
- `lib/` contient les types et règles de présentation et de journée métier.
- `mobile/` contient l’application Expo indépendante.
- `supabase/` contient la configuration locale, les migrations et le seed.
- [`admin-app/`](admin-app/README.md) contient l’application indépendante de validation des demandes de coworking.
- `tests/` et `scripts/` contiennent les contrôles métier, fournisseurs, PostgreSQL et navigateur.
- `projet-cowork/` et `outputs/` conservent le cahier des charges et le SQL de conception.

Les salles sont disponibles 24 h/24 dans cette version. Le taux d’utilisation divise les heures réservées dans la période par les heures offertes par les salles. Les ventes membres et la facturation SaaS disposent de registres séparés. La photo de la landing est une illustration issue d’Unsplash (identifiant photo-1497366811353-6870744d04b2).

Le gérant peut téléverser un logo PNG ou JPEG depuis Paramètres. Le serveur conserve le fichier dans le stockage de l’espace ; seule l’image de marque actuellement publiée dispose d’une route publique. Les justificatifs passent par le contrôle du rôle gérant.

Documentation des fournisseurs utilisée pour les contrats d’intégration :
[Supabase local](https://supabase.com/docs/guides/local-development/cli/getting-started),
[Expo Camera](https://docs.expo.dev/versions/v54.0.0/sdk/camera/),
[Apple Wallet](https://developer.apple.com/documentation/walletpasses/building-a-pass),
[Google Wallet](https://developers.google.com/wallet/generic/web/prerequisites) et
[notifications WhatsApp Business](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview).
# CoworkPilot

### APK de réception Android

Dans **Paramètres → Profil du coworking → Pointage**, choisir **Application mobile · Scan QR** ou le mode mixte et enregistrer. Le téléchargement est également disponible dans **Pointage et admissions**. Le QR de téléchargement contient uniquement l’adresse publique du fichier, sans identifiant de connexion.

Sur le téléphone, installer le fichier puis se connecter directement avec le compte web du gérant ou de la réception. Si l’APK ne contient pas d’adresse fixe, l’origine HTTPS peut être enregistrée une fois dans les options de connexion sur l’écran d’identification. L’application ouvre le pointage. Le serveur conserve les contrôles de rôle et de mode de scan. En développement, une adresse locale du Mac ne permet pas de joindre le serveur depuis le téléphone.

Pour reconstruire le fichier, installer les dépendances dans mobile avec `npm ci`, préparer Java 17 et le SDK Android 36 avec le NDK 27.1.12297006. Définir ANDROID_HOME et ajouter les build-tools 36 au PATH. Exécuter `scripts/android-apk.sh` depuis la racine. Le script produit `public/cowork-pilot.apk` pour les appareils ARM 32 et 64 bits. Pour ouvrir directement la connexion sur une nouvelle installation, définir EXPO_PUBLIC_API_URL avec l’origine HTTPS avant compilation. Sans cette variable, le téléphone conserve l’adresse choisie dans les options de connexion.

La signature de mise à jour requiert le même fichier reception.p12 (alias reception) et son mot de passe dans le fichier password du dossier PILOT_SIGNING_DIR (par défaut ~/.cowork-pilot-signing). Sauvegarder ce dossier de façon sécurisée en dehors du dépôt. Incrémenter android.versionCode dans mobile/app.json pour chaque nouvelle livraison.
