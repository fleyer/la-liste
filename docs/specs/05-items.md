# 05 — Articles

## Exigences
- Champ d'ajout rapide en haut de la liste (nom + quantité optionnelle, ex. « 2 kg »). Entrée = ajout, le champ reste focus.
- Case à cocher : bascule `checked` / `checked_at`. Mise à jour optimiste.
- Un article coché est barré et grisé.
- Éditer (nom, quantité, groupe) et supprimer un article.
- « Décocher tout » et « Supprimer les articles cochés » (avec confirmation).
- Ajout d'un article dans un groupe donné depuis le groupe.

## Critères d'acceptation
- Cocher/décocher est instantané côté UI et persisté ; en cas d'erreur, rollback et message.
