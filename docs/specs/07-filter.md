# 07 — Filtre « à acheter »

## Exigences
- Bascule en haut de la liste : **Tout** / **À acheter** (non cochés uniquement).
- En mode « À acheter », les articles cochés sont masqués, ainsi que les groupes dont tout est coché (message « Tout est pris 🎉 » si la liste entière est complète).
- Le choix est mémorisé par liste (localStorage).
- Les compteurs restent calculés sur l'ensemble des articles.

## Critères d'acceptation
- Cocher un article en mode « À acheter » le fait disparaître immédiatement.

## Mode « courses » (vue « À acheter »)
Cette vue sert en magasin : elle doit rester épurée.
- **Pas de formulaire d'ajout** : en mode « À acheter », on masque le champ d'ajout d'article, le formulaire de création de groupe et les boutons « + » d'ajout dans un groupe. Ils restent disponibles en mode « Tout ».
- **Interrupteur « Grouper par recette »**, visible uniquement en mode « À acheter », sur sa **propre ligne sous le sélecteur de vue** (jamais dans le même groupe de boutons que « Tout / À acheter »). Libellé fixe, état exposé via `role="switch"` / `aria-checked` :
  - *Activé = groupé* (défaut) : articles sous leurs groupes/recettes, comme en mode « Tout ».
  - *Désactivé = dégroupé* : une seule liste plate des articles à acheter (ordre des groupes conservé), sans en-têtes de groupe ; le nom du groupe est affiché en petit sous chaque article pour garder le contexte.
- Le choix est mémorisé par liste (localStorage), comme le filtre.
- La recherche (spec 12) reste disponible dans les deux cas.
- Tests : unitaire sur l'aplatissement des sections ; e2e sur le masquage des formulaires, le bouton bascule, la persistance.
