# 06 — Groupes (recettes)

## Exigences
- Dans une liste, créer des groupes nommés (ex. « Lasagnes », « Petit-déj »).
- **Création** : pas de champ permanent. Un bouton **« ＋ » placé en face du sélecteur « Groupe »** (sous le champ « Rechercher ou ajouter », spec 12) fait apparaître un champ de saisie (Entrée/« Créer » valide, Échap/« Annuler » ferme, nom vide refusé). À la création, **le sélecteur passe automatiquement sur le groupe créé**, qui devient la cible des articles ajoutés ensuite. Le sélecteur est toujours visible en vue « Tout » (« Divers » par défaut), pour que le « ＋ » soit accessible même sans groupe.
- Les articles sont affichés sous leur groupe ; les articles sans groupe sont dans « Divers » (en bas).
- Renommer / supprimer un groupe (les articles repassent dans « Divers », pas supprimés ; option « supprimer aussi les articles »).
- Déplacer un article vers un autre groupe (sélecteur dans l'édition).
- Chaque groupe affiche sa progression (« 3/5 ») et peut être replié.
- Cocher/décocher tout un groupe en un geste.

## Critères d'acceptation
- Supprimer un groupe ne perd aucun article par défaut.
