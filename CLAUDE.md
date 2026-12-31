# Consignes pour le projet

## Composables

Quand le cas s'y prête, mettre la logique réutilisable des composants dans un composable.

- Avant d'écrire une logique dans un `<script setup>`, regarder si `src/composables/` la fournit déjà.
- Extraire quand la logique est utilisée à deux endroits, ou quand elle forme un tout avec son propre état ou son cycle de vie (écouteurs, minuteurs) qui alourdit le composant.
- Un composable par fichier : `src/composables/useXxx.ts`, avec un test dans `tests/`.
- Ne pas en faire un composable : une fonction pure (`src/lib/`), un état partagé entre écrans (store Pinia, `src/stores/`), un bloc avec son affichage (composant), une ou deux lignes simplement répétées.
- `useEmailLogin`, antérieur à cette règle, est dans `src/lib/emailLogin.ts`.
