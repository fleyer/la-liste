# 05 — Articles

## Exigences
- Ajout rapide via le **champ unique « Rechercher ou ajouter »** en haut de la liste (voir spec 12) : nom + quantité optionnelle (ex. « 2 kg »), groupe cible au choix. Entrée = ajout, le champ reste focus.
- Case à cocher : bascule `checked` / `checked_at`. Mise à jour optimiste.
- Un article coché est barré et grisé.
- Éditer (nom, quantité, groupe) et supprimer un article.
- Modifier et supprimer un article : menu déroulant « ⋯ » sur chaque ligne (entrées « Modifier » et « Supprimer »). Même principe pour un groupe (« Renommer », « Supprimer »). Actions groupées : voir spec 15.
- « Décocher tout » pour repartir de zéro. Pas de « Supprimer les cochés » : jugé inutile (le filtre « À acheter » masque déjà ce qui est pris ; un article se supprime individuellement).
- Ajout d'un article dans un groupe donné depuis le groupe.

## Critères d'acceptation
- Cocher/décocher est instantané côté UI et persisté ; en cas d'erreur, rollback et message.

## Compteur d'articles
Le statut « N à prendre sur M » s'affiche sur la **même ligne que les sélecteurs « Tout / À acheter »**, aligné à droite.
