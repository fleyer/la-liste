# 🛒 La liste

Application web de liste de courses partagée : on crée une liste, on invite ses proches, et les articles cochés se synchronisent en temps réel.

## Fonctionnalités

- Connexion sans mot de passe, par lien envoyé par e-mail
- Plusieurs listes, partageables par lien d'invitation
- Articles regroupables (par recette, par exemple)
- Vue « À acheter », recherche et suggestions à la saisie
- Synchronisation en temps réel entre les membres
- Installable sur l'écran d'accueil (PWA)

## Technique

Vue 3, TypeScript, Vite et Pinia côté client ; Supabase (Postgres, Auth, Realtime) côté serveur ; hébergement sur GitHub Pages. La sécurité repose sur les règles RLS de `supabase/schema.sql`.

## Démarrage

Nécessite Node 24 (voir `.nvmrc`).

```bash
npm install
npm run dev:mock   # backend en mémoire, sans compte Supabase
```

Avec `dev:mock`, ouvrez `#/auth/mock` pour simuler le clic sur le lien de connexion.

Pour utiliser un vrai projet Supabase, suivez [le guide de mise en place](docs/SETUP.md), puis :

```bash
cp .env.example .env   # renseigner l'URL et la clé publique du projet
npm run dev
```

## Conventions

La logique réutilisable des composants va dans des composables (`src/composables/`) quand le cas s'y prête : voir [les consignes](CLAUDE.md#composables).

## Commandes

| Commande | Rôle |
|---|---|
| `npm run build` | Vérifie les types et génère `dist/` |
| `npm run preview` | Sert le build en local |
| `npm run typecheck` | Vérifie les types |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:e2e` | Tests de bout en bout (Playwright, backend en mémoire) |

Avant le premier `test:e2e` : `npx playwright install chromium`.

## Déploiement

Un push sur `main` lance les tests unitaires, le build et la publication sur GitHub Pages. Les variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` se définissent dans les réglages du dépôt.

## Documentation

- [Mise en place](docs/SETUP.md)
- [Spécifications](docs/specs/README.md)
- [Actions manuelles restantes](docs/TODO.md)
