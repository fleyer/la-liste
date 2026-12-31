# 13 — Thème clair / sombre

## Comportement
- Deux thèmes : **clair** et **sombre**, un seul **toggle** (pas d'option « Auto »).
- La valeur affichée est celle du **choix mémorisé** (`localStorage`, clé `theme`, `light` | `dark`) ; **sans choix, c'est celle du système** (`prefers-color-scheme`), suivie en direct si le système change.
- Cliquer le toggle inverse le thème affiché et le mémorise : le choix prime ensuite sur le système.
- Si le stockage est indisponible, le choix vaut pour la session sans erreur.

## Interface
- Toggle **pill** (même composant visuel que « À acheter », `.toggle-pill`, libellé = thème actif : « ☀️ Clair » / « 🌙 Sombre ») interrupteur à droite du libellé, activé = thème sombre. Connecté : il est dans le **menu déroulant ☰ du header** (cf. spec 03), sous le nom et au-dessus de « Déconnexion ». Non connecté (page de login) : il reste directement dans l'en-tête, pour rester accessible.
- `data-testid="theme-toggle"`, `role="switch"`, `aria-checked` = thème sombre actif.

## Implémentation
- Thème appliqué via l'attribut `data-theme="light|dark"` sur `<html>` ; **absence d'attribut = suivre le système** (tant qu'aucun choix n'est mémorisé).
- Toutes les couleurs passent par des variables CSS (`src/style.css`) : aucune couleur en dur dans les composants ni pour les fonds de champs, suggestions, badges, interrupteurs, ombres. Variables à ajouter : `--input`, `--green-soft`, `--green-ink`, `--switch`, `--shadow`.
- Le sombre est défini deux fois : `:root[data-theme=dark]` et `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }`.
- `color-scheme` déclaré (`light` / `dark`) pour les contrôles natifs.
- Logique de lecture/écriture isolée dans `src/lib/theme.ts` (`storedTheme`, `systemTheme`, `currentTheme`, `applyTheme`).
- Script inline dans `index.html` qui applique le thème mémorisé avant le premier rendu (pas de flash clair).
- `theme-color` de la PWA inchangé (vert).

## Critères d'acceptation
- Tests unitaires : `storedTheme` (absent/invalide → null), `currentTheme` (choix mémorisé prioritaire, sinon système), `applyTheme` (attribut et stockage).
- Tests e2e : sans choix, le thème suit `colorScheme` émulé en direct ; le toggle inverse le thème, le choix prime sur le système et survit au rechargement.
