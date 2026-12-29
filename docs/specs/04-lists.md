# 04 — Listes

## Exigences
- Page d'accueil : toutes les listes dont l'utilisateur est membre (propres + partagées), badge « partagée » si > 1 membre.
- Créer une liste (nom), renommer, supprimer (propriétaire, avec confirmation).
- Compteur « restant / total » par liste.
- Bouton « ＋ » : le champ de nom n'apparaît qu'après son clic. Création optimiste : la liste s'affiche aussitôt, puis un badge « Nouveau » une fois créée ; pas de navigation automatique.
- Renommer / supprimer : regroupés dans un menu déroulant « ⋯ ».
- Clic sur une liste → vue détaillée `/list/:id`.

## Critères d'acceptation
- Une liste créée apparaît immédiatement ; la supprimer supprime articles et groupes (cascade).
