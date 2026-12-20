# 01 — Socle projet

## Objectif
Projet Vue 3 + TypeScript + Vite prêt pour GitHub Pages.

## Exigences
- Vite, Vue 3, Pinia, Vue Router (mode **hash** : GitHub Pages n'a pas de fallback SPA).
- `base: './'` dans Vite pour fonctionner sous `/<repo>/`.
- Variables : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (voir `.env.example`).
- Client Supabase unique dans `src/lib/supabase.ts`.
- Si les variables sont absentes, l'app affiche un écran de configuration explicite plutôt que de planter.
- Structure : `src/{lib,stores,views,components,router}`.

## Critères d'acceptation
- `npm run build` et `npm run typecheck` passent.
