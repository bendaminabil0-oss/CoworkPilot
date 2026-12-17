# Cowork Pilot — version 1.1 du 16 décembre 2026

## Compiler le cahier des charges

Extraire toute l’archive dans un dossier. Depuis ce dossier, avec TeX Live (LuaLaTeX, latexmk, babel-french, fontspec, Latin Modern et les extensions déclarées dans main.tex), exécuter :

    latexmk -lualatex -interaction=nonstopmode -halt-on-error main.tex

Le résultat est main.pdf. Les figures PDF vectorielles sont déjà fournies. La compilation du document ne nécessite ni accès réseau ni régénération des dessins.

public.tex contient le chapitre du site public. Le wireframe vectoriel est composé en TikZ dans landing.tex et compilé directement avec le document.

## Modifier les diagrammes

Les sources PlantUML sont dans uml/. Pour actualiser les figures avec PlantUML, Graphviz et librsvg :

    plantuml -tsvg uml/*.puml
    for f in uml/*.svg; do
      rsvg-convert -f pdf "$f" -o "figures/$(basename "$f" .svg).pdf"
    done

Relancer ensuite latexmk. Lors d’une modification du modèle, maintenir ensemble schema.sql, dictionary.tex et les diagrammes er0 à er5 et acquisition.

## Vérifications et portée

Les sept vues relationnelles, le dictionnaire et le SQL couvrent également la file de démonstration et la création autonome. Le SQL a été chargé dans PGlite avec btree_gist et des substituts locaux pour auth.users, auth.uid() et les rôles Supabase. Les 29 tables ont été créées. Le moteur a rejeté un chevauchement de réservation confirmée (23P01) et une référence à une salle d’un autre espace (23503). Ce contrôle ne couvre pas les interactions d’une installation Supabase réelle. Le SQL documente un schéma de référence et des politiques représentatives. Les commandes métier transactionnelles et les connecteurs restent à implémenter.

Les contrôles documentaires portent sur la compilation, la résolution des références, les débordements signalés par LaTeX, l’extraction du texte et la présence des figures. Les tests T01 à T20 décrivent la recette du futur produit. Les règles comptables et de protection des données au Maroc attendent la validation professionnelle décrite dans le document.

Version 1.1 : revue des planches de miniatures avant et après révision, lecture détaillée du wireframe, du modèle financier et des tableaux. Recompilation depuis le ZIP extrait. Vérification en PostgreSQL embarqué du refus d’une clé de demande commerciale dupliquée et de la lecture de la file par le rôle anon. Le site et ses URL sont spécifiés pour le futur produit.
