# TODO — actions manuelles (à faire de votre côté)

Détails pas à pas : [`SETUP.md`](SETUP.md). Cochez au fur et à mesure.

## 1. Supabase (gratuit)
- [ ] Créer un compte et un projet sur https://supabase.com (offre Free), choisir une région proche (UE)
- [ ] SQL Editor → exécuter `supabase/schema.sql` en entier (sans erreur)
- [ ] Database → Replication : vérifier que `lists`, `list_members`, `groups`, `items` sont dans la publication `supabase_realtime`
- [ ] Project Settings → API : noter l'**URL** et la clé **anon public** (jamais la clé `service_role`)
- [ ] Authentication → URL Configuration :
  - [ ] Site URL = `https://<utilisateur>.github.io/<depot>/`
  - [ ] Redirect URLs : cette même URL + `http://localhost:5173/`

## 2. Google OAuth
- [ ] Google Cloud Console → créer un projet
- [ ] OAuth consent screen : type External, nom de l'app, e-mail de contact
- [ ] Tant que l'app est en mode « Testing » : ajouter chaque utilisateur en *test user* (sinon refusé). Pour ouvrir à tous : « Publish app » (scopes de base uniquement, pas de validation Google nécessaire)
- [ ] Credentials → OAuth client ID (Web application) :
  - [ ] Authorized redirect URI = `https://<ref-projet>.supabase.co/auth/v1/callback`
- [ ] Supabase → Authentication → Providers → Google : activer, coller Client ID et Client Secret

## 3. Connexion par e-mail (code à 6 chiffres + lien)
- [ ] Supabase → Providers → Email : activé, « Confirm email » activé
- [ ] Email Templates → **Magic Link** : texte en français avec `{{ .Token }}` (code, en gros) et `{{ .ConfirmationURL }}` (lien)
- [ ] Vérifier longueur du code (6) et durée de validité (1 h)
- [ ] Choisir et créer un **SMTP gratuit** (Resend, Brevo, ou Gmail + mot de passe d'application) puis le saisir dans Authentication → SMTP Settings (**uniquement dans le tableau de bord**, jamais dans le dépôt)
- [ ] Tester : le mail arrive (vérifier les spams), le code fonctionne

## 4. GitHub
- [ ] Créer le dépôt GitHub (**public** pour Pages gratuit) et ajouter le remote
- [ ] Settings → Secrets and variables → Actions → **Variables** : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- [ ] Settings → Pages → Source : **GitHub Actions**
- [ ] Pousser `main` (vous m'avez demandé de ne pas le faire pour l'instant) et vérifier que le workflow *Deploy* est vert
- [ ] Reporter l'URL finale de Pages dans Supabase (Site URL / Redirect URLs, voir §1) si elle diffère de celle prévue

## 5. Tests en conditions réelles (non couverts par les tests automatiques, qui utilisent un backend en mémoire)
- [ ] Connexion Google sur l'URL déployée
- [ ] Créer une liste, ajouter/cocher des articles, créer un groupe
- [ ] **Partage** : avec un 2ᵉ compte, ouvrir le lien d'invitation, vérifier la synchro en temps réel dans les deux sens
- [ ] **RLS** : un compte non membre ne voit pas la liste (accès direct à `#/list/<id>` → « introuvable »)
- [ ] Un membre non propriétaire ne peut pas supprimer la liste
- [ ] Installer la PWA (Android : « Installer l'application » ; iOS : Partager → « Sur l'écran d'accueil »), vérifier icône, plein écran, ouverture hors-ligne
- [ ] Connexion par code **dans la PWA installée** (iPhone en particulier)
- [ ] Lighthouse (Chrome DevTools) : critère « Installable » OK

## 6. À surveiller dans la durée
- [ ] Projet Supabase gratuit **mis en pause après 7 jours d'inactivité** : le réactiver depuis le tableau de bord (ou planifier un ping régulier)
- [ ] Quotas offre gratuite : 2 projets actifs, ~500 Mo de base, 50 000 utilisateurs actifs/mois
- [ ] Ne jamais committer `.env`, la clé `service_role`, le Client Secret Google ni les identifiants SMTP

## Côté développement (pas pour vous)
- Connexion par code à 6 chiffres / lien : **implémentée** (spec 03). Le comportement réel avec Supabase (envoi, `verifyOtp`, messages d'erreur) reste à valider avec votre projet : voir §3 et §5.
- TypeScript est volontairement resté en 6.0.3 : la 7.x est incompatible avec `vue-tsc` (à reprendre quand vue-tsc le supportera).
