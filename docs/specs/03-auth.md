# 03 — Authentification

Deux modes de connexion, tous deux fournis par **Supabase Auth** (aucun mot de passe géré par l'application) :
1. **Google OAuth**
2. **E-mail + lien magique** (OTP par e-mail, sans mot de passe)

## Exigences communes
- Store Pinia `auth` : `user`, `loading`, `signInWithGoogle()`, `signInWithEmail(email)`, `signOut()` ; initialisation via `getSession()` + `onAuthStateChange`.
- Route guard : toutes les routes sauf `/login` exigent une session ; retour à la route demandée après login (y compris `/join/:code`), quel que soit le mode de connexion.
- Header : avatar/nom (ou e-mail si pas de nom) + bouton déconnexion.
- Une personne se connectant avec le même e-mail via Google et via lien magique obtient le **même compte** (liaison automatique par e-mail côté Supabase).

## Mode 1 — Google OAuth
- `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })`.
- `redirectTo` = `origin + pathname` (sans hash), compatible sous-chemin GitHub Pages et hash router.

## Mode 2 — E-mail + lien magique
- Écran de login : champ e-mail + bouton « Recevoir un lien de connexion », sous le bouton Google, séparés par « ou ».
- Appel : `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser: true } })` avec `emailRedirectTo = origin + pathname`.
- Après envoi : message de confirmation « Un lien vous a été envoyé à <email> » + bouton « Renvoyer » désactivé 60 s (anti-spam côté client).
- Validation côté client : format d'e-mail ; e-mail normalisé (trim, minuscules). Erreurs Supabase affichées (limite d'envoi atteinte, e-mail invalide).
- Le clic sur le lien ramène sur l'app, connectée ; la destination d'origine est restaurée (`post-login` en `sessionStorage`, comme pour Google).
- **Contrainte PKCE** : le lien doit être ouvert dans le **même navigateur** que celui où la demande a été faite (le `code_verifier` est stocké localement). Si ce n'est pas le cas, afficher un message clair « Ouvrez le lien dans le navigateur où vous l'avez demandé » et proposer de redemander un lien. Cas typique à documenter : lien ouvert depuis une app mail intégrée sur mobile, ou PWA installée vs navigateur.
- Le lien est à usage unique et expire (durée par défaut Supabase : 1 h) ; lien expiré/déjà utilisé → message d'erreur + retour à l'écran de login.

## Configuration Supabase requise
- Authentication → Providers → **Email** : activé, « Confirm email » activé, mot de passe **non utilisé** (seul le lien magique est exposé dans l'UI).
- Authentication → URL Configuration : Site URL = URL GitHub Pages ; Redirect URLs = URL GitHub Pages + `http://localhost:5173/`.
- Authentication → Email Templates → « Magic Link » : personnaliser le sujet/texte en français (garder la variable `{{ .ConfirmationURL }}`).
- **Limite d'envoi** : le SMTP intégré de Supabase est très limité en volume (réservé au test). Pour un usage réel, configurer un SMTP personnalisé gratuit (ex. offre gratuite de Resend, Brevo ou Gmail SMTP avec mot de passe d'application) dans Authentication → SMTP Settings. Les identifiants SMTP se saisissent **uniquement dans le tableau de bord Supabase**, jamais dans le dépôt.

## Mode mock (dev/tests e2e)
- `signInWithEmail` du dépôt mémoire simule l'envoi : mémorise l'e-mail et expose un lien `#/auth/mock?email=…` ; le test e2e « clique » ce lien pour finir la connexion.
- Le mock respecte le délai de renvoi et la validation d'e-mail.

## Critères d'acceptation
- Non connecté → redirigé vers `/login` avec les deux options visibles.
- E-mail invalide → erreur, aucun appel réseau.
- E-mail valide → écran de confirmation, bouton « Renvoyer » désactivé puis réactivé après 60 s.
- Après retour du lien (mock), l'utilisateur arrive sur la page initialement demandée (ex. `/join/:code`).
- Tests unitaires : validation/normalisation d'e-mail, délai de renvoi. Tests e2e : parcours lien magique complet, e-mail invalide, retour sur `/join/:code`.
