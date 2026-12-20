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
