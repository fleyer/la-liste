# 07 — Filtre « à acheter »

## Exigences
- Bascule en haut de la liste : **Tout** / **À acheter** (non cochés uniquement).
- En mode « À acheter », la liste principale ne montre que les articles non cochés ; les groupes dont tout est coché n'y figurent plus (message « Tout est pris 🎉 » si la liste entière est complète). Les articles cochés ne disparaissent pas : ils sont regroupés **en bas** dans la section « Pris » (voir ci-dessous).
- Le choix est mémorisé par liste (localStorage).
- Les compteurs restent calculés sur l'ensemble des articles.

## Critères d'acceptation
- Cocher un article en mode « À acheter » le fait passer immédiatement de la liste principale à la section « Pris », en bas.
- Décocher un article depuis la section « Pris » le remet immédiatement dans la liste principale, à sa place (groupe et ordre habituels).

## Mode « courses » (vue « À acheter »)
Il y a **deux vues de nature différente** :
- **« Tout » = vue d'édition** : on construit la liste (ajouter, modifier, supprimer, renommer, étiqueter, partager).
- **« À acheter » = vue d'opération** : on **suit l'avancement** des courses, c'est-à-dire ce qui reste à acheter et ce qui a déjà été acheté. Elle sert en magasin, elle doit rester épurée et **ne propose aucune action d'édition**.

Une seule action y est possible sur un article : **cocher / décocher** (« pris » / « pas pris »).
- **Aucune action d'édition** : en mode « À acheter », on masque le champ d'ajout d'article (et sa ligne d'options), les boutons « ＋ » d'ajout dans un groupe, le menu « ⋯ » de chaque article (modifier, supprimer), le menu « ⋯ » de chaque groupe (renommer, supprimer) et les entrées d'édition de la liste dans le menu « ⋯ » du titre (renommer, étiquettes, partager). Tout cela reste disponible en mode « Tout ». Sont conservés : cocher / décocher, replier un groupe, « tout cocher / décocher » d'un groupe, la recherche, l'interrupteur « Grouper par recette », les filtres par personne / étiquette (spec 16) et le compteur.
- **Sélection multiple** (spec 15) : l'appui prolongé reste possible, mais la barre d'actions ne propose que **Cocher / Décocher** ; pas de « Supprimer », « Attribuer » ni « Étiqueter » (édition). L'entrée « ☑ Sélectionner » du menu « ⋯ » disparaît avec ce menu.
- **Lecture seule des attributions** : les pastilles de personnes et d'étiquettes (spec 16) restent affichées (on voit à qui est chaque article) mais ne se modifient pas ici.
- **Interrupteur « Grouper par recette »**, visible uniquement en mode « À acheter », sur sa **propre ligne sous le sélecteur de vue** (jamais dans le même groupe de boutons que « Tout / À acheter »). Libellé fixe, état exposé via `role="switch"` / `aria-checked` :
  - *Activé = groupé* (défaut) : articles sous leurs groupes/recettes, comme en mode « Tout ».
  - *Désactivé = dégroupé* : une seule liste plate des articles à acheter (ordre des groupes conservé), sans en-têtes de groupe ; le nom du groupe est affiché en petit sous chaque article pour garder le contexte.
- Le choix est mémorisé par liste (localStorage), comme le filtre.
- La recherche (spec 12) reste disponible dans les deux cas.
- Tests : unitaire sur l'aplatissement des sections ; e2e sur le masquage des formulaires, le bouton bascule, la persistance.

## Section « Pris » (vue « À acheter »)
Objectif : en magasin, voir ce qu'on a déjà mis dans le chariot et pouvoir **revenir en arrière sur une erreur** (article coché par mégarde, ou finalement pas pris) sans repasser en vue « Tout ».

- **Emplacement** : une seule section **« Pris (N) »** tout en bas de la vue, **après** tous les articles à acheter (groupés ou non, selon l'interrupteur « Grouper par recette »). Elle n'apparaît que s'il y a au moins un article coché (après recherche).
- **Contenu** : tous les articles cochés de la liste, **à plat** (jamais sous les en-têtes de groupe), triés du **plus récemment coché au plus ancien** (`checked_at` décroissant, repli sur l'ordre habituel) : la dernière erreur est donc en haut. Le nom du groupe est affiché en petit sous chaque article, comme en vue dégroupée, pour garder le contexte.
- **Décocher** : la case de chaque ligne reste active ; la décocher remet l'article dans la liste principale (mise à jour optimiste et file hors ligne, comme toute coche, spec 05 / 14). Comme dans le reste de la vue, ces lignes n'ont **pas** de menu d'édition ; seule la sélection multiple « Cocher / Décocher » (appui prolongé) y est possible.
- **Apparence** : lignes barrées et grisées comme en vue « Tout » (spec 05), la case restant bien visible et cochée.
- **En-tête** : « Pris (N) » avec un bouton de repli ▾ / ▸ (**déplié par défaut**, non mémorisé) et l'action **« Tout décocher »** (l'actuel « Décocher tout » de bas de page est déplacé ici dans cette vue).
- **Message « Tout est pris 🎉 »** : conservé, affiché **au-dessus** de la section « Pris », qui reste visible et dépliée pour pouvoir annuler.
- **Recherche** (spec 12) : filtre les deux zones ; la section « Pris » est masquée si aucun article coché ne correspond. Si le texte ne trouve rien nulle part, le message « Aucun article ne correspond » reste inchangé.
- **Compteurs** : « N à prendre sur M » et la progression des groupes ne changent pas (toujours sur l'ensemble).
- **Pas de formulaire d'ajout** dans la section (mode courses). La vue « Tout » est inchangée : les articles cochés y restent dans leur groupe.

### Implémentation
- `logic.ts` : `buildSections(..., 'todo')` continue de ne renvoyer que les non cochés ; nouvelle fonction `takenItems(items, query)` (cochés filtrés par la recherche, triés par `checked_at` décroissant). Le store `detail` expose `taken` ; la vue l'affiche après `displaySections`.
- Une coche faite hors ligne ou par un autre membre (temps réel) met `checked_at` à jour localement ; si la valeur est absente, le tri se rabat sur l'ordre habituel.
- Tests : unitaires sur `takenItems` (tri, recherche, vide) ; e2e : cocher → l'article passe en « Pris » ; le décocher depuis « Pris » le remet à sa place ; repli de la section ; « Tout décocher » ; message « Tout est pris » avec la section visible ; section absente en vue « Tout » ; absence des actions d'édition en vue « À acheter » (ni champ d'ajout, ni « ⋯ » d'article ou de groupe, ni menu d'édition du titre) et leur présence en vue « Tout » ; barre de sélection limitée à Cocher / Décocher ; hors ligne sur ces lignes.

### Question ouverte
- En vue « Tout », faut-il aussi **trier les articles cochés en dernier à l'intérieur de chaque groupe** (sans section dédiée) pour une cohérence entre les deux vues ? Non demandé pour l'instant ; la vue « Tout » reste telle quelle.

### Suggestion (non faite sans votre accord)
Les libellés « Tout / À acheter » ne disent pas la différence de nature entre les deux vues. À envisager : « Modifier » / « Courses » (ou « Liste » / « Courses »), et un fond ou un bandeau discret distinguant la vue d'opération. Les identifiants de test (`filter-all`, `filter-todo`) et la clé `filter:` restent inchangés dans tous les cas.
