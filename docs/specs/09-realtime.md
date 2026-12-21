# 09 — Temps réel

## Exigences
- Dans la vue d'une liste, abonnement Supabase Realtime (`postgres_changes`) sur `items` et `groups` filtrés par `list_id`.
- Les INSERT/UPDATE/DELETE sont fusionnés dans le store, ligne par ligne, rapprochés par `id` : aucune requête de relecture (dédoublonnage avec les mises à jour optimistes locales).
- Les suppressions ne sont pas filtrables et ne portent que la clé primaire : elles sont reçues sans filtre et ignorées si l'`id` est inconnu.
- Rechargement complet seulement si la fusion est impossible : changement de membres, chargement en cours, événement en erreur, reconnexion du websocket. La page d'accueil (compteurs) recharge toujours.
- Limite connue : après deux clics très rapides sur la même case, l'écho du premier peut la faire clignoter avant celui du second.
- Sur la page d'accueil, abonnement à `lists` / `list_members` pour rafraîchir.
- Désabonnement propre au changement de route.
- Rechargement complet quand la page redevient visible (`visibilitychange`) : filet de sécurité si le websocket a décroché. Le simple retour de focus ne recharge pas.

## Limiter les requêtes
- Realtime notifie aussi l'auteur d'une modification, et émet un événement par ligne (« Tout cocher » sur 20 articles = 20 événements). Les notifications rapprochées sont **regroupées** : un seul rechargement après 300 ms de calme (vue d'une liste et page d'accueil). Dans la vue d'une liste, le retour de visibilité passe par le même regroupement.
- Le rechargement en attente est abandonné au désabonnement (changement de route).
- Après l'ajout d'un article, l'historique des suggestions est **complété localement**, sans nouvelle requête. Les articles ajoutés par d'autres membres y apparaissent à la prochaine ouverture de la liste.

### Critères d'acceptation
- Une rafale d'événements déclenche un seul rechargement.
- L'ajout d'un article ne relit pas l'historique, et l'article reste suggéré ensuite.
