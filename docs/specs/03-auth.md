# 03 — Authentification

Connexion par **e-mail sans mot de passe**, fournie par **Supabase Auth** (aucun mot de passe géré par l'application) : **lien magique** uniquement.

## Exigences communes
- Store Pinia `auth` : `user`, `loading`, `requestEmailLogin(email)`, `signOut()` ; initialisation via `getSession()` + `onAuthStateChange`.
- Route guard : toutes les routes sauf `/login` exigent une session ; retour à la route demandée après login (y compris `/join/:code`).
- Header : avatar/nom (ou e-mail si pas de nom) + bouton déconnexion. Sur tous les écrans, nom/avatar et déconnexion sont repliés dans un menu « ☰ » (fermé par Échap, clic à l'extérieur ou changement de page).

## Parcours
1. Écran de login : champ e-mail + bouton « Recevoir un lien ».
2. Appel : `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser: true } })`, avec `emailRedirectTo = origin + pathname`.
3. L'écran indique « Un lien de connexion a été envoyé à <email> », avec « Renvoyer » et « Changer d'e-mail ».
4. Le clic sur le lien crée la session ; retour à la destination mémorisée (`post-login`, en `localStorage` car le lien s'ouvre souvent dans un nouvel onglet).

## Limite connue
Le flux PKCE impose d'ouvrir le lien dans le **même navigateur** que la demande. Une PWA installée sur iOS (stockage séparé de Safari) ou le navigateur intégré d'une app mail ne permettent donc pas de se connecter.

## Règles
- E-mail normalisé (trim, minuscules) et validé côté client avant tout appel.
- « Renvoyer » désactivé 60 s après chaque envoi. Limite d'envoi Supabase atteinte → message dédié.
- Lien ouvert dans un autre navigateur → « Ouvrez le lien dans le navigateur où vous l'avez demandé ». Lien expiré ou déjà utilisé → message invitant à en redemander un.
- Aucun e-mail n'est journalisé ni stocké hors du flux Supabase.

## Configuration Supabase requise
- Providers → **Email** activé, « Confirm email » activé.
- Email Templates → **Confirm signup** et **Magic Link** : doivent contenir `{{ .ConfirmationURL }}` (les modèles par défaut conviennent).
- URL Configuration : Site URL = URL GitHub Pages ; Redirect URLs = URL GitHub Pages + `http://localhost:5173/`.
- SMTP personnalisé pour un usage réel (le SMTP intégré est limité aux tests) ; identifiants saisis uniquement dans le tableau de bord.

## Mode mock (dev/tests e2e)
`requestEmailLogin` simule l'envoi (`ratelimit@…` simule la limite) ; la route `#/auth/mock` simule le clic sur le lien.

## Critères d'acceptation
- Non connecté → redirigé vers `/login`.
- E-mail invalide → erreur, aucun appel réseau.
- Lien suivi → connecté et arrivé sur la page initialement demandée (ex. `/join/:code`), même dans un nouvel onglet.
