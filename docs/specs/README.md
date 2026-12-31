# Liste de courses — Specs

Application web de liste de courses partagée.

**Stack** : Vue 3 (Composition API, `<script setup>`) + TypeScript + Vite · Pinia · Supabase (Postgres, Auth, Realtime) · hébergement GitHub Pages. Uniquement des offres gratuites.

## Index des specs

| # | Spec | Résumé |
|---|------|--------|
| 01 | [Socle projet](01-project-setup.md) | Vite/Vue/TS, structure, config env |
| 02 | [Base de données](02-database.md) | Schéma SQL, RLS, RPC |
| 03 | [Authentification](03-auth.md) | E-mail (lien magique) via Supabase |
| 04 | [Listes](04-lists.md) | CRUD des listes de courses |
| 05 | [Articles](05-items.md) | Ajout, coche, suppression |
| 06 | [Groupes / recettes](06-groups.md) | Regrouper des articles |
| 07 | [Filtre « à acheter »](07-filter.md) | Masquer ce qui est déjà pris |
| 08 | [Partage](08-sharing.md) | Lien/code d'invitation, membres |
| 09 | [Temps réel](09-realtime.md) | Synchro live entre utilisateurs |
| 10 | [Déploiement](10-deployment.md) | GitHub Pages + guide Supabase |
| 11 | [PWA](11-pwa.md) | Manifest, icônes, service worker, installable |
| 12 | [Recherche et suggestions](12-search-suggestions.md) | Recherche d'article, autocomplétion à l'ajout |
| 13 | [Thème clair / sombre](13-theme.md) | Toggle clair/sombre, valeur du système ou du localStorage |
| 14 | [Hors ligne](14-offline.md) | Instantané IndexedDB, file d'écritures, resynchronisation |
| 15 | [Sélection multiple](15-multi-select.md) | Appui prolongé, barre d'actions en bas (cocher, supprimer) |
| 16 | [Étiquettes](16-tags.md) | Tags libres sur les articles, attribution à des personnes, filtre |
| 17 | [Cocher un groupe depuis la recherche](17-search-check-group.md) | Propositions de groupes dans le champ de recherche, tout cocher / décocher |
| 18 | [Cohérence pendant la synchro](18-state-resolution.md) | État confirmé + opérations en attente, plus de clignotement |

## Principes
- Mobile first (usage en magasin), un seul écran principal par liste.
- Aucune donnée sensible côté client : toute la sécurité repose sur la RLS Postgres ; seule la clé `anon` est exposée.
- Un commit par spec implémentée.
