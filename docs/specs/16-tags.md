# 16 — Étiquettes sur les articles (libres et applicatives)

## Objectif
Pouvoir **attribuer des articles à des personnes** (« c'est Marie qui prend ça ») et, plus largement, **étiqueter** les articles (`Bio`, `Promo`, `Urgent`…), sans enfermer la notion dans les personnes.

Principe : **un texte est un texte, une personne n'est pas un texte.** Il y a donc deux **genres** d'étiquettes (`kind`) :
- **`label`** — étiquette **libre** : un nom et une couleur, créée à la volée, propre à la liste.
- **`person`** — étiquette **applicative** : référence structurée à un **membre de la liste** (`user_id`). Son nom, son avatar et son identité viennent du profil, jamais d'une saisie. Elle ne se crée ni ne se renomme : elle existe parce que le membre existe.

Le modèle est extensible : de futurs genres applicatifs (priorité, rayon, magasin…) suivraient le même schéma (`kind` + donnée structurée + interface dédiée), sans toucher aux étiquettes libres.

> Vocabulaire : l'interface appelle déjà « tags » la quantité et le groupe de la ligne d'ajout (spec 12). Pour éviter l'ambiguïté, « étiquette » désigne ici la fonction décrite, et ces pastilles gardent leur nom (« Qté », « Groupe »).

## Modèle de données
Reporté dans `supabase/schema.sql` (spec 02) :
- `tags(id uuid pk, list_id, kind text check in ('label','person'), name null, color null, user_id null, created_at)`
  - `kind = 'label'` : `name` obligatoire (1–30 car., **unique par liste**, comparaison normalisée comme `normalize` de `logic.ts`), `color` = clé de palette (`gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, variantes claire/sombre, spec 13), `user_id` nul.
  - `kind = 'person'` : `user_id` obligatoire (membre de la liste), `name` / `color` nuls (affichage dérivé de `profiles`), **unique par `(list_id, user_id)`**.
  - Contrainte `check` garantissant ces deux formes.
- `item_tags(item_id, tag_id, list_id, created_at)` — PK `(item_id, tag_id)`, `on delete cascade` des deux côtés ; `list_id` dénormalisé pour la RLS et le temps réel ; `item_id`, `tag_id` et `list_id` doivent concerner la même liste (trigger).
- **Étiquettes de personnes automatiques** : un trigger sur `list_members` crée l'étiquette `person` à l'arrivée d'un membre (et pour les membres existants lors de la migration). Quand un membre quitte la liste ou est exclu, son étiquette est supprimée : **ses articles redeviennent non attribués** (cascade), sans être supprimés.
- Un article peut porter plusieurs étiquettes, de tout genre (max. 10), et être attribué à plusieurs personnes (courses à deux).

### Sécurité (RLS)
- Lecture/écriture de `tags` et `item_tags` : membres de la liste (`is_list_member(list_id)`). Les étiquettes `person` ne sont pas créables ni modifiables par le client (seul le trigger les gère) : policies `insert/update/delete` limitées à `kind = 'label'`.
- Realtime : `tags` et `item_tags` dans la publication `supabase_realtime`, fusion locale comme pour `items` (spec 09).

## Interface
### Affichage
Les étiquettes de personnes sont **prioritaires** : on doit voir **d'un coup d'œil, sans rien ouvrir**, à qui est chaque article.
- **Personne** : pastille **avant le nom** de l'article, sur la même ligne, toujours visible. Une seule personne = avatar (sinon initiale sur fond coloré dérivé de l'id) **+ prénom** (« 🅜 Marie ») ; plusieurs = avatars superposés (max. 3, puis « +N ») avec les prénoms dans le libellé accessible. Un article non attribué n'a aucune pastille de personne (pas de pastille « vide » qui encombre).
- **Étiquettes libres** : petites pastilles colorées **après** le nom / la quantité, **secondaires** : max. 3 puis « +N ».
- **Priorité en cas de manque de place** : la ligne se réorganise dans cet ordre, du plus au moins prioritaire — pastille de personne (jamais tronquée ni masquée), nom de l'article (passe sur 2 lignes plutôt que d'être coupé, spec 05), quantité, étiquettes libres (réduites à « +N », puis masquées sur écran très étroit). Le prénom de la pastille de personne se réduit à l'avatar seul uniquement en dessous de 320 px.
- Dans les sélecteurs (« Pour », « Étiqueter », filtres), les **personnes passent toujours avant** les étiquettes libres.
- Les pastilles sont **non interactives** dans la liste (le clic reste « cocher »). Elles sont grisées avec l'article coché, mais l'avatar de la personne reste lisible (opacité réduite, pas de barré).
- Accessibilité : le libellé de la ligne inclut l'attribution (« Lait, pour Marie »).

### Attribuer et étiqueter
La ligne d'options de l'ajout (spec 12) gagne deux pastilles, comme « Qté » et « Groupe » : **« Pour »** (personnes) et **« Étiquettes »** (libres).
1. **« Pour »** : un clic ouvre la liste des membres (avatar + nom, « moi » en premier, cases à cocher, plusieurs possibles). Pas de saisie libre ni de création.
2. **« Étiquettes »** : champ de recherche comme « Groupe » : suggestions filtrées à la frappe puis « ＋ Créer l'étiquette « x » » si aucune ne correspond exactement ; plusieurs choix possibles.
3. Les deux sélections s'appliquent à l'article ajouté puis sont **réinitialisées** (le groupe, lui, reste la cible).
4. **Édition d'un article** (spec 05) : mêmes deux champs, pré-remplis.
5. **En lot** (mode sélection, spec 15) : la barre d'actions gagne **« 👤 Attribuer »** et **« 🏷 Étiqueter »**. Choisir une personne / étiquette la pose sur tous les articles sélectionnés, ou la retire si **tous** l'ont déjà. Le mode se ferme ensuite. C'est le geste prévu pour « ces 5 articles sont à Marie ».

### Gérer les étiquettes libres
« 🏷 Étiquettes… » dans le menu « ⋯ » du titre : liste des étiquettes libres (pastille, nombre d'articles) avec renommer, couleur, supprimer (confirmation ; retire l'étiquette des articles sans les supprimer). Renommer vers un nom existant est refusé. Les personnes n'y figurent pas (gérées par le partage, spec 08).

### Filtrer (par personne et par étiquette)
Sous les sélecteurs « Tout / À acheter », une zone de filtres à **deux rangées distinctes** (une rangée n'apparaît que si elle a de quoi filtrer) :
- **Personnes** : une pastille par membre (avatar + prénom), **« Moi » en premier**, puis **« Non attribué »**. C'est le filtre « Mes articles » : un seul appui sur « Moi ».
- **Étiquettes** : une pastille par étiquette libre utilisée, puis « Sans étiquette ».

Règles : dans une rangée, plusieurs pastilles actives = **OU** ; entre les deux rangées = **ET** (« à Marie » ET « Bio »). Le filtre se combine avec « À acheter » et la recherche. Le filtre est stocké **par `user_id`** (jamais par nom), donc insensible aux changements de nom ou de profil. Il n'est pas persisté entre deux visites (choix du moment) ; seule l'option « Moi » peut l'être plus tard si l'usage le demande (voir questions ouvertes).

La recherche textuelle (spec 12) trouve aussi par nom d'étiquette libre **et** par nom de personne (« marie » affiche ses articles). Les compteurs « N à prendre sur M » et la progression des groupes restent **sur l'ensemble** (comme la recherche, spec 07).

## Hors ligne (spec 14)
- Lecture : `tags` et `item_tags` font partie de l'instantané (`fetchDetail`).
- Écriture : opérations d'outbox `addTag` (libres uniquement), `updateTag`, `deleteTag`, `setItemTags` (remplace l'ensemble pour un article) et `tagItems(ids, tagId, on)` (lot, valable pour tout genre). UUID générés côté client.
- Compactage : `setItemTags` successifs sur un même article fusionnés (dernière valeur gagnante) ; opération sur un article créé hors ligne fusionnée dans sa création ; opération sur une étiquette supprimée ensuite retirée ; `deleteTag` est une barrière. Un doublon de nom côté serveur est une erreur définitive (l'étiquette locale est remplacée par celle du serveur).
- Gérer les étiquettes (renommer, couleur, supprimer) : désactivé hors ligne (« Disponible en ligne »). Attribuer, créer et poser restent possibles.

## Dépôt (`Repo`) et store
- `Repo` : `addTag(listId, name, color, id?)`, `updateTag(id, patch)`, `deleteTag(id)`, `setItemTags(itemId, tagIds)`, `tagItems(itemIds, tagId, on)` ; `fetchDetail` renvoie aussi `tags` (tous genres) et `itemTags`. Implémentations mémoire, Supabase, hors ligne. Le dépôt mémoire reproduit le trigger (étiquette `person` à l'ajout d'un membre, suppression en cascade à son départ).
- Store `detail` : `tags`, `itemTags` (index par article), `personTags` / `labelTags` dérivés, `filter` étendu (`people: string[]` en `user_id`, `unassigned`, `labels: string[]`, `unlabelled`), pris en compte par `buildSections` (`logic.ts`), purge des ids disparus (comme la sélection, spec 15).

## Critères d'acceptation
- L'attribution d'un article est **visible directement** dans la liste (avatar + prénom avant le nom), sans ouvrir de menu, et reste visible quand les étiquettes libres sont réduites ou masquées par manque de place.
- Chaque membre a automatiquement son étiquette de personne ; ni création ni renommage manuels.
- On attribue un article à une ou plusieurs personnes à l'ajout, à l'édition et en lot ; idem pour les étiquettes libres.
- Filtrer sur « Moi » n'affiche que mes articles ; « Non attribué » n'affiche que ceux sans personne ; plusieurs personnes = OU ; personnes ET étiquettes = ET ; combinable avec « À acheter » et la recherche.
- Supprimer une étiquette libre ne supprime aucun article ; un membre qui quitte la liste laisse ses articles non attribués.
- Deux étiquettes libres de même nom normalisé ne coexistent pas dans une liste.
- Un non-membre ne voit rien (RLS) ; les changements d'un autre membre apparaissent en temps réel.
- Attribuer / étiqueter fonctionne hors ligne et se resynchronise.

## Tests
- Unitaires : `buildSections` avec filtres personnes / étiquettes (OU dans une rangée, ET entre rangées, « Non attribué », « Sans étiquette », avec `todo` et recherche), unicité normalisée, compactage de l'outbox, purge des ids disparus.
- Dépôt mémoire / hors ligne : trigger `person` à l'arrivée et au départ d'un membre, cascades, rejeu d'un doublon.
- e2e : attribuer à l'ajout, éditer, attribuer en lot depuis la sélection, filtre « Moi » / « Non attribué », filtre combiné, recherche par nom de personne, gestion des étiquettes libres, départ d'un membre, hors ligne.

## Questions ouvertes
- **Portée des étiquettes libres** : propres à une liste (retenu : simple, cohérent avec la RLS) ou partagées entre listes ?
- **« Moi » persistant** : mémoriser le filtre « Moi » par liste (comme `filter:` / `grouped:`) ou toujours repartir de « tout voir » ?
- **Vue par personne** : afficher la liste *groupée par personne* (comme « Grouper par recette ») ; à traiter à part car un article à deux personnes apparaîtrait deux fois.
- **Autres genres applicatifs** (priorité, rayon…) : hors périmètre, mais le `kind` est prévu pour les accueillir.
