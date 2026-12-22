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
- **Service worker** minimal `public/sw.js`, enregistré en production uniquement :
  - pré-cache de la coquille de l'app **et de tous les fichiers du build**, écrans chargés à la demande compris : `vite.config.ts` génère `precache.json` (liste des fichiers) que le service worker lit à l'installation et à chaque navigation réussie ; les fichiers d'anciennes versions sont supprimés
  - navigation : **réseau d'abord**, et chaque réponse réussie remplace le `index.html` en cache (une fois les fichiers de la nouvelle version en cache). Sans cela, le hors-ligne rechargerait indéfiniment la version installée au premier passage, sans les correctifs ultérieurs
  - autres fichiers du même domaine : « stale-while-revalidate ». Les correspondances de cache ignorent `Vary` (le serveur répond `Vary: Origin`, absent des requêtes mises en cache par le service worker)
  - **jamais** de cache des requêtes vers Supabase (données et auth toujours fraîches)
  - l'app s'ouvre hors-ligne ; les données affichent une erreur claire si le réseau est indisponible
- Chemins relatifs partout (`./sw.js`, `./manifest.webmanifest`) pour le sous-chemin GitHub Pages.

## Critères d'acceptation
- Le manifest est valide et servi avec les bonnes icônes (test e2e : récupération du manifest, vérification des champs et que chaque icône répond 200).
- `index.html` référence le manifest et le `theme-color`.
- Test unitaire sur la validité du manifest (champs obligatoires, icônes 192/512/maskable).
- Lighthouse « Installable » OK une fois déployé en HTTPS.
