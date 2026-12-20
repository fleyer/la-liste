# 03 — Authentification

Deux modes de connexion, tous deux fournis par **Supabase Auth** (aucun mot de passe géré par l'application) :
1. **Google OAuth**
2. **E-mail sans mot de passe** : **code à 6 chiffres** (méthode principale) + **lien magique** (complément)

## Exigences communes
- Store Pinia `auth` : `user`, `loading`, `signInWithGoogle()`, `requestEmailLogin(email)`, `verifyEmailCode(email, code)`, `signOut()` ; initialisation via `getSession()` + `onAuthStateChange`.
- Route guard : toutes les routes sauf `/login` exigent une session ; retour à la route demandée après login (y compris `/join/:code`), quel que soit le mode de connexion.
- Header : avatar/nom (ou e-mail si pas de nom) + bouton déconnexion.
- Une personne se connectant avec le même e-mail via Google ou par e-mail obtient le **même compte** (liaison automatique par e-mail côté Supabase).

## Mode 1 — Google OAuth
- `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })`.
- `redirectTo` = `origin + pathname` (sans hash), compatible sous-chemin GitHub Pages et hash router.

## Mode 2 — E-mail : code à 6 chiffres + lien magique

### Pourquoi un code en méthode principale
Le flux PKCE impose que le lien soit ouvert dans le **même navigateur** que la demande (le `code_verifier` est stocké localement). Cela échoue notamment : PWA installée (stockage séparé de Safari sur iOS), navigateur intégré d'une app mail, lien demandé sur ordinateur et ouvert sur téléphone. Le **code saisi dans l'app** n'a pas cette contrainte : il fonctionne dans la PWA comme dans n'importe quel navigateur.

### Parcours
1. Écran de login : bouton Google, séparateur « ou », champ e-mail + bouton « Recevoir un code ».
2. Appel : `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser: true } })`, avec `emailRedirectTo = origin + pathname`. Un seul e-mail est envoyé, contenant **le code et le lien**.
3. L'écran passe à l'étape « Saisissez le code reçu à <email> » : champ de 6 chiffres (`inputmode="numeric"`, `autocomplete="one-time-code"` pour l'autofill SMS/mail mobile), bouton « Valider », lien « Changer d'e-mail ».
4. Validation : `supabase.auth.verifyOtp({ email, token, type: 'email' })`. Succès → session créée, redirection vers la destination mémorisée (`post-login`, comme pour Google).
5. En parallèle, le lien de l'e-mail reste valable s'il est ouvert dans le même navigateur : la session est alors créée automatiquement et l'écran de saisie se ferme.

### Règles
- E-mail normalisé (trim, minuscules) et validé côté client avant tout appel ; le code accepte uniquement 6 chiffres (espaces/tirets tolérés et retirés au collage), validation automatique à la 6ᵉ saisie.
- Bouton « Renvoyer » désactivé 60 s après chaque envoi (anti-spam côté client).
- Code erroné → « Code incorrect », saisie vidée, focus conservé ; code expiré ou déjà utilisé → « Code expiré, demandez-en un nouveau » avec bouton de renvoi. Limite d'envoi Supabase atteinte → message dédié.
- Après 5 échecs consécutifs : saisie bloquée 30 s côté client (en plus des limites serveur).
- Aucun e-mail ni code n'est journalisé ni stocké hors du flux Supabase.
- Lien ouvert dans un autre navigateur que la demande (PKCE) → message « Ouvrez le lien dans le navigateur où vous l'avez demandé, ou saisissez le code reçu par e-mail ».

## Configuration Supabase requise
- Authentication → Providers → **Email** : activé, « Confirm email » activé, mot de passe **non utilisé** (seul le code/lien est exposé dans l'UI).
- Authentication → Email Templates → **Magic Link** (celui utilisé pour les connexions et inscriptions par OTP) : texte en français incluant **les deux** variables : `{{ .Token }}` (code) et `{{ .ConfirmationURL }}` (lien). Le code doit être affiché en gros, en premier.
- Vérifier dans le tableau de bord la longueur du code (6 par défaut) et sa durée de validité (1 h par défaut) ; ils doivent rester cohérents avec le champ de saisie et les messages.
- Authentication → URL Configuration : Site URL = URL GitHub Pages ; Redirect URLs = URL GitHub Pages + `http://localhost:5173/`.
- **Limite d'envoi** : le SMTP intégré de Supabase est très limité en volume (réservé au test). Pour un usage réel, configurer un SMTP personnalisé gratuit (Resend, Brevo, Gmail SMTP avec mot de passe d'application…) dans Authentication → SMTP Settings. Les identifiants SMTP se saisissent **uniquement dans le tableau de bord Supabase**, jamais dans le dépôt.

## Mode mock (dev/tests e2e)
- `requestEmailLogin` du dépôt mémoire simule l'envoi : génère un code (fixe `123456` en mock, documenté), expose aussi un lien `#/auth/mock?email=…`.
- `verifyEmailCode` accepte `123456`, refuse tout autre code, et simule expiration (code `000000`) et limite d'envoi.
- Le mock respecte le délai de renvoi et la validation d'e-mail.

## Critères d'acceptation
- Non connecté → redirigé vers `/login` avec Google et e-mail visibles.
- E-mail invalide → erreur, aucun appel réseau.
- E-mail valide → étape de saisie du code ; « Renvoyer » désactivé puis réactivé après 60 s.
- Code correct → connecté et arrivé sur la page initialement demandée (ex. `/join/:code`) ; code incorrect/expiré → message adapté, aucune session.
- Le flux fonctionne **sans** ouvrir de lien (cas PWA / navigateur intégré).
- Tests unitaires : normalisation d'e-mail, nettoyage/validation du code (espaces, tirets, longueur), délai de renvoi, blocage après 5 échecs. Tests e2e : parcours code complet, code incorrect, code expiré, e-mail invalide, retour sur `/join/:code`, lien magique mock.
