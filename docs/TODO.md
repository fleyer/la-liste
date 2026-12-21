# TODO — actions manuelles (à faire de votre côté)

Détails pas à pas : [`SETUP.md`](SETUP.md). Cochez au fur et à mesure.

## 1. Supabase (gratuit)
- [x] Créer un compte et un projet sur https://supabase.com (offre Free), choisir une région proche (UE)
- [x] SQL Editor → exécuter `supabase/schema.sql` en entier (sans erreur)
- [x] Database → Replication : vérifier que `lists`, `list_members`, `groups`, `items` sont dans la publication `supabase_realtime`
- [x] Project Settings → API : noter l'**URL** et la clé **anon public** (jamais la clé `service_role`)
- [x] Authentication → URL Configuration :
  - [ ] Site URL = `https://<utilisateur>.github.io/<depot>/`
  - [ ] Redirect URLs : cette même URL + `http://localhost:5173/`

## 2. Connexion par e-mail (lien magique)
- [x] Supabase → Providers → Email : activé, « Confirm email » activé
- [ ] Email Templates → **Confirm signup** et **Magic Link** : contiennent `{{ .ConfirmationURL }}`
- [ ] Choisir et créer un **SMTP gratuit** (Resend, Brevo, ou Gmail + mot de passe d'application) puis le saisir dans Authentication → SMTP Settings (**uniquement dans le tableau de bord**, jamais dans le dépôt)
- [ ] Tester : le mail arrive (vérifier les spams), le lien connecte

## 3. GitHub
- [ ] Créer le dépôt GitHub (**public** pour Pages gratuit) et ajouter le remote
- [ ] Settings → Secrets and variables → Actions → **Variables** : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- [ ] Settings → Pages → Source : **GitHub Actions**
- [ ] Pousser `main` (vous m'avez demandé de ne pas le faire pour l'instant) et vérifier que le workflow *Deploy* est vert
- [ ] Reporter l'URL finale de Pages dans Supabase (Site URL / Redirect URLs, voir §1) si elle diffère de celle prévue

## 4. Tests en conditions réelles (non couverts par les tests automatiques, qui utilisent un backend en mémoire)
- [ ] Connexion par e-mail sur l'URL déployée
- [ ] Créer une liste, ajouter/cocher des articles, créer un groupe
- [ ] **Partage** : avec un 2ᵉ compte, ouvrir le lien d'invitation, vérifier la synchro en temps réel dans les deux sens
- [ ] **RLS** : un compte non membre ne voit pas la liste (accès direct à `#/list/<id>` → « introuvable »)
- [ ] Un membre non propriétaire ne peut pas supprimer la liste
- [ ] Installer la PWA (Android : « Installer l'application » ; iOS : Partager → « Sur l'écran d'accueil »), vérifier icône, plein écran, ouverture hors-ligne
- [ ] Lighthouse (Chrome DevTools) : critère « Installable » OK

## 5. À surveiller dans la durée
- [ ] Projet Supabase gratuit **mis en pause après 7 jours d'inactivité** : le réactiver depuis le tableau de bord (ou planifier un ping régulier)
- [ ] Quotas offre gratuite : 2 projets actifs, ~500 Mo de base, 50 000 utilisateurs actifs/mois
- [ ] Ne jamais committer `.env`, la clé `service_role` ni les identifiants SMTP

## Côté développement (pas pour vous)
- Connexion par lien magique : **implémentée** (spec 03). Le comportement réel avec Supabase (envoi, lien, messages d'erreur) reste à valider avec votre projet : voir §2 et §4.
- TypeScript est volontairement resté en 6.0.3 : la 7.x est incompatible avec `vue-tsc` (à reprendre quand vue-tsc le supportera).
