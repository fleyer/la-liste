# 17 — Cocher / décocher un groupe depuis la recherche

## Objectif
En magasin ou à la maison, taper le nom d'une recette (« lasagnes ») suffit pour **cocher ou décocher tout le groupe** d'un geste, sans chercher son en-tête dans la liste. Aujourd'hui seul le bouton ☑ / ☐ de l'en-tête de chaque groupe le permet (spec 06) et la recherche (spec 12) ne regarde que les noms d'articles.

## Exigences
- **La recherche trouve aussi les groupes** : le texte saisi est comparé au nom des groupes (même normalisation que les articles : casse et accents ignorés, « contient »). « Divers » compte comme un groupe.
- **Propositions de groupes** : dans le menu de propositions du champ unique, une ligne par groupe correspondant, **avant** les suggestions d'articles et la ligne « ＋ Créer » :
  - `☑ Tout cocher « Lasagnes » (2/5)` si au moins un article du groupe n'est pas coché ;
  - `☐ Tout décocher « Lasagnes » (5/5)` si tous le sont.
  - Le compteur `done/total` porte sur tous les articles du groupe, comme la progression d'en-tête.
  - Un groupe vide (aucun article) n'est pas proposé.
- **Action** : choisir la ligne (clic, tap, ↑/↓ + Entrée) applique `checkGroup` (mise à jour optimiste et file hors ligne, specs 05 / 14), **sans** créer d'article, puis **conserve le texte** de recherche pour voir le résultat ; le focus reste dans le champ. Le menu se referme.
- **Affichage du groupe trouvé** : quand le texte correspond au nom d'un groupe, **tous les articles du groupe** sont affichés (même si leur nom ne contient pas le texte), sous son en-tête, comme en vue « Tout ». Les articles des autres groupes sont filtrés comme avant (par leur nom).
- **Entrée** : sans proposition active, le comportement de la spec 12 est inchangé (création en vue « Tout »). Les propositions de groupe ne sont jamais actives par défaut, pour ne pas cocher un groupe par accident en validant un nouvel article.

## Vues
- **Vue « Tout »** : propositions de groupes affichées dans le menu existant.
- **Vue « À acheter »** (mode courses, spec 07) : le champ reste une recherche seule, **mais** il affiche les propositions de groupes (et uniquement elles : ni suggestions d'articles, ni « Créer »). C'est une action de coche, donc autorisée dans cette vue.
  - Aucune action d'édition n'est ajoutée : seulement cocher / décocher.
  - Décocher un groupe depuis ce champ remet ses articles dans la liste principale ; cocher les déplace dans la section « Pris ».
- Interaction avec la sélection multiple (spec 15) : pendant la sélection, les propositions de groupes sont masquées.

## Cas limites
- Plusieurs groupes correspondent (« pâtes » → « Pâtes carbonara », « Pâtes pesto ») : une ligne par groupe, ordre des groupes de la liste.
- Un article et un groupe portent le même nom : les deux sont proposés (le groupe en premier).
- Aucun groupe ne correspond : aucune ligne de groupe, rien ne change.
- Texte vide : aucune proposition de groupe (pas de liste de tous les groupes).
- Un autre membre modifie le groupe pendant la saisie (temps réel, spec 09) : libellé et compteurs se mettent à jour.
- Accessibilité : les lignes de groupe ont `role="option"` comme les autres propositions, libellé explicite (« Tout cocher le groupe Lasagnes »).

## Implémentation
- `logic.ts` : `matchGroups(groups, items, query)` → `{ group, done, total }[]` (nom normalisé contient la requête, groupes non vides) ; `buildSections` reçoit en plus l'ensemble des groupes dont le nom correspond, pour y afficher tous les articles.
- Store `detail` : expose `groupMatches` ; l'action utilise `checkGroup` existant.
- `SuggestInput` : accepte des lignes d'action supplémentaires (type `group-check`), rendues avant les suggestions, avec `data-testid="group-check-option"`.
- Tests :
  - unitaires : `matchGroups` (accents, casse, groupe vide, « Divers », ordre) et `buildSections` (articles d'un groupe trouvé par son nom) ;
  - e2e : taper un nom de groupe → ligne proposée avec compteur ; la choisir coche tout, la rouvrir propose « Tout décocher » ; en vue « À acheter » les articles passent dans « Pris » puis reviennent ; Entrée sans proposition active ne coche rien ; aucune ligne de groupe en sélection multiple.

## Questions ouvertes
- Faut-il aussi cocher **uniquement les articles filtrés** (ex. « pâtes » dans tous les groupes) avec une ligne « Tout cocher les résultats (N) » ? Non retenu ici : l'action porte sur un groupe entier.
- Le texte de recherche doit-il être effacé après l'action ? Choix actuel : conservé.
