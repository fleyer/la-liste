# 11 — PWA (manifest, installable, hors-ligne léger)

## Objectif
L'application doit être installable sur mobile/desktop (« Ajouter à l'écran d'accueil ») et s'ouvrir en plein écran, comme une app native — usage typique en magasin.

## Exigences
- **Web App Manifest** `public/manifest.webmanifest`, lié dans `index.html` (`<link rel="manifest">`) :
  - `name` « Liste de courses », `short_name` « Courses », `lang` `fr`
  - `start_url` et `scope` **relatifs** (`./`) pour fonctionner sous `/<repo>/` sur GitHub Pages
  - `display: standalone`, `background_color`, `theme_color` `#16a34a`
  - `icons` : 192×192, 512×512 (`purpose: any`) et une icône `maskable` 512×512
- Icônes dans `public/icons/` (+ `apple-touch-icon` 180×180 et favicon SVG), balises `apple-mobile-web-app-*` et `theme-color` dans `index.html`.
- **Service worker** généré par **`vite-plugin-pwa`** (Workbox, mode `generateSW`, configuré dans `vite.config.ts`), enregistré dans `main.ts` en production uniquement :
  - le manifest reste `public/manifest.webmanifest` (`manifest: false` côté plugin)
  - **pré-cache de tous les fichiers du build** (`js, css, html, svg, png, webmanifest`), écrans chargés à la demande compris ; navigation servie par `index.html` du pré-cache (`navigateFallback`), l'app s'ouvre donc hors ligne
  - `registerType: 'prompt'` : une nouvelle version est installée en arrière-plan, **sans recharger la page** (pas de saisie perdue). Une bannière « Une nouvelle version de l'application est disponible » (`UpdatePrompt.vue`, `data-testid="update-prompt"`) propose « Mettre à jour » (active la version et recharge) ou « Plus tard ». Recherche d'une nouvelle version toutes les heures (`src/lib/pwaUpdate.ts`). Les anciens caches sont supprimés (`cleanupOutdatedCaches`)
  - **jamais** de cache des requêtes vers Supabase (aucun `runtimeCaching` : autre origine, données et auth toujours fraîches)
  - les données hors ligne sont gérées par l'application (spec 14), pas par le service worker
- Chemins relatifs partout (`base: './'`, `manifest.webmanifest`) pour le sous-chemin GitHub Pages.

## Critères d'acceptation
- Le manifest est valide et servi avec les bonnes icônes (test e2e : récupération du manifest, vérification des champs et que chaque icône répond 200).
- `index.html` référence le manifest et le `theme-color`.
- Test unitaire sur la validité du manifest (champs obligatoires, icônes 192/512/maskable).
- Lighthouse « Installable » OK une fois déployé en HTTPS.
