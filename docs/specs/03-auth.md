# 03 — Authentification

## Exigences
- Connexion **Google OAuth** via `supabase.auth.signInWithOAuth({ provider: 'google' })`, `redirectTo` = URL de l'app (compatible sous-chemin GitHub Pages et hash router).
- Store Pinia `auth` : `user`, `loading`, `signIn()`, `signOut()`; initialisation via `getSession()` + `onAuthStateChange`.
- Route guard : toutes les routes sauf `/login` exigent une session ; retour à la route demandée après login (y compris `/join/:code`).
- Écran de login simple avec bouton « Continuer avec Google ».
- Header : avatar/nom + bouton déconnexion.

## Critères d'acceptation
- Utilisateur non connecté → redirigé vers `/login`.
- Après OAuth, retour sur la page initialement demandée.
