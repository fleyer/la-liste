# 09 — Temps réel

## Exigences
- Dans la vue d'une liste, abonnement Supabase Realtime (`postgres_changes`) sur `items` et `groups` filtrés par `list_id`.
- Les INSERT/UPDATE/DELETE distants sont fusionnés dans le store (dédoublonnage avec les mises à jour optimistes locales).
- Sur la page d'accueil, abonnement à `lists` / `list_members` pour rafraîchir.
- Désabonnement propre au changement de route.
- Rechargement complet au retour de focus de l'onglet (filet de sécurité si le websocket a décroché).
