# 12 — Recherche et suggestions

## Recherche d'un article
- Champ de recherche au-dessus des articles d'une liste (`type="search"`, bouton d'effacement).
- Filtre en direct sur le **nom** de l'article, insensible à la casse et aux accents (« creme » trouve « Crème fraîche »).
- Se combine avec le filtre « À acheter » (spec 07) : les deux conditions s'appliquent.
- Les groupes sans article correspondant sont masqués ; si rien ne correspond : « Aucun article ne correspond ».
- Les compteurs (stats de la liste, progression des groupes) restent calculés sur l'ensemble des articles.
- La recherche n'est pas mémorisée (réinitialisée au changement de liste).

## Suggestions à l'ajout
- Le champ « Ajouter un article » propose des suggestions dès la 1ʳᵉ lettre (max 6), classées : préfixe d'abord, puis fréquence d'usage.
- Sources : (1) **historique** de l'utilisateur = articles de toutes ses listes (dédoublonnés, avec la dernière quantité utilisée), (2) **catalogue** d'articles courants en français embarqué (`src/lib/catalog.ts`).
- Les articles déjà présents et non cochés dans la liste courante ne sont pas suggérés.
- Choisir une suggestion renseigne le nom, et la quantité si le champ est vide.
- Accessibilité/clavier : motif ARIA combobox ; ↑/↓ naviguent, Entrée choisit la suggestion active (sinon valide le formulaire), Échap ferme.
- Récupération de l'historique : `repo.fetchSuggestions()` (RLS : seuls les articles de ses listes), chargée une fois à l'ouverture d'une liste.

## Critères d'acceptation
- Tests unitaires : normalisation, filtrage par requête, classement des suggestions.
- Tests e2e : recherche (accents, combinaison avec « À acheter »), suggestions (historique, catalogue, clavier, préremplissage de la quantité).

## Champ unique « Rechercher ou ajouter » (remplace les deux champs séparés)
La recherche et l'ajout partagent **un seul champ** au-dessus de la liste.

### Vue « Tout »
- Taper filtre la liste en direct (recherche) **et** ouvre un menu de propositions :
  1. les suggestions (historique + catalogue, voir plus haut) — **choisir une suggestion ajoute directement l'article** (quantité de l'historique si le champ « Qté » est vide) ;
  2. en dernière ligne, **« ＋ Créer « <saisie> » [dans <groupe>] »** — absente si un article de même nom (insensible casse/accents) existe déjà dans la liste.
- **Entrée** sans proposition active crée l'article saisi ; avec une proposition active, applique celle-ci. Après ajout : champ vidé (donc filtre réinitialisé), focus conservé.
- Champ « Qté » optionnel à côté du champ, et bouton « Ajouter » (désactivé si le champ est vide ou si l'article existe déjà).
- Si le filtre ne trouve rien : « Aucun article ne correspond — Entrée pour créer « <saisie> » ».

### Associer un nouvel article à un groupe
- Sous le champ, un **sélecteur « Groupe »** (toujours affiché en vue « Tout », avec un bouton « ＋ » pour créer un groupe, cf. spec 06) : « Divers » par défaut. Il détermine le groupe de **tout article créé via ce champ** (suggestion ou « Créer »).
- La ligne « Créer » rappelle le groupe cible (« Créer « Pâtes » dans Lasagnes »).
- Créer un groupe via le « ＋ » le sélectionne automatiquement.
- Le groupe sélectionné est conservé entre deux ajouts (on enchaîne les ingrédients d'une recette) ; s'il est supprimé, retour sur « Divers ».
- Autres moyens, inchangés : bouton « ＋ » de l'en-tête d'un groupe (ajout direct dedans) et sélecteur de groupe à l'édition d'un article.

### Vue « À acheter »
- Le champ devient une **recherche seule** (pas de création, pas de suggestions, pas de « Qté », pas de sélecteur de groupe) — cf. spec 07.
