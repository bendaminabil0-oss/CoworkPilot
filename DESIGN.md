# Cowork Pilot · Interface de gestion

Le site public et l’espace de gestion utilisent la même palette rouge et saumon. Les surfaces de lecture gardent un fond clair. Le site présente la même carte et les mêmes statistiques que la réception, avec des exemples signalés.

## Fondations

| Teinte | Valeur | Usage |
| --- | --- | --- |
| Rouge profond | #8B0000 | En-tête du site, navigation active, contraste fort |
| Rouge brique | #B22222 | Action principale et indicateurs |
| Rouge rosé | #CD5C5C | Séries de graphiques et bordures de sélection |
| Saumon foncé | #E9967A | Accent de séparation |
| Saumon | #FA8072 | Accent de titre sur fond rouge profond |
| Succès | #115540 | Confirmation avec texte |
| Erreur | #982823 | Explication et correction |

Les titres de la page d’accueil utilisent Outfit. Le texte et la console utilisent Inter. Les deux polices sont hébergées localement. Les nombres utilisent des chiffres tabulaires et les montants sont exprimés en DH. Le texte courant mesure 15 à 16 px. Le titre de la console mesure 32 px et la promesse publique varie entre 39 et 82 px. Sur iOS et Android, les polices système suivent les préférences du téléphone.

La grille utilise des multiples de 4 et 8 px. Les contrôles sont arrondis à 8 ou 9 px, les panneaux à 14 px. La navigation latérale passe en bandeau horizontal sur petit écran. Les tableaux et plannings défilent dans leur conteneur. Les graphiques passent sur une colonne.

## Composants

- Les boutons pleins valident une opération. La barre latérale regroupe les modules et le bandeau supérieur donne accès aux admissions, aux paramètres et au compte. Les liens ouvrent des pages. S’inscrire et Connexion ouvrent directement les formulaires de compte.
- Les formulaires conservent les libellés au-dessus des champs. Une erreur s’affiche dans une alerte. Une confirmation apparaît au niveau du formulaire et les opérations de gestion déclenchent une notification brève.
- Les opérations sensibles utilisent un dialogue natif avec annulation par Échap. Le focus clavier a un contour de 3 px. Les photos de la page d’accueil défilent à un rythme distinct du contenu. Le parallaxe se désactive si le navigateur ne le prend pas en charge ou si la personne préfère réduire les animations.
- La console distingue les flux de la période, les visites du jour et les échéances des sept prochains jours. Les montants proviennent des règlements et des dépenses payées. Le taux d’occupation conserve la règle métier de disponibilité sur 24 heures. Les horaires renseignés servent à l’information.
- Le compte gérant ouvre le tableau de bord, la réception ouvre le pointage, l’administration ouvre la plateforme. Le serveur contrôle chaque accès. L’inscription via une invitation utilise le rôle de l’équipe.
- Les écrans mobiles utilisent les zones sûres et des cibles tactiles d’au moins 44 points. La caméra s’arrête après une lecture. La recherche manuelle reste disponible.

Les couleurs sont dans app/palette.css et le parallaxe de la page d’accueil dans app/landing.css. Les styles communs sont dans app/design.css. L’espace de gestion possède ses propres styles dans app/console.css. Les composants partagés résident dans app/controls.tsx, app/auth.tsx, app/trends.tsx et app/room-calendar.tsx. Les vues natives résident dans mobile/App.tsx et mobile/Desk.tsx.
