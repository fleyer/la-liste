# Mise en place (100 % gratuit)

## 1. Supabase
1. Créez un projet sur https://supabase.com (offre Free).
2. **SQL Editor** → collez et exécutez `supabase/schema.sql`.
3. **Project Settings → API** : notez l'URL du projet et la clé `anon public`.

## 2. URLs de l'application
Supabase → **Authentication → URL Configuration** :
- *Site URL* : `https://<utilisateur>.github.io/<depot>/`
- *Redirect URLs* : ajoutez `https://<utilisateur>.github.io/<depot>/` et `http://localhost:5173/`.

## 2b. Connexion par e-mail (lien magique)
1. Supabase → **Authentication → Providers → Email** : activé, « Confirm email » activé.
2. **Email Templates → Confirm signup** et **Magic Link** : les modèles par défaut conviennent ; si vous les traduisez, conservez **`{{ .ConfirmationURL }}`**.
3. **Authentication → SMTP Settings** : le SMTP par défaut de Supabase est très limité (test uniquement). Pour un vrai usage, renseignez un SMTP gratuit (Resend, Brevo, Gmail avec mot de passe d'application…), **dans le tableau de bord Supabase uniquement**, jamais dans le dépôt.
4. Le lien doit être ouvert dans le même navigateur que celui de la demande (ne fonctionne pas depuis la PWA installée sur iOS).

## 3. GitHub Pages
1. Dépôt → *Settings → Secrets and variables → Actions → Variables* : `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (la clé `anon` est publique par conception ; la sécurité repose sur la RLS).
2. *Settings → Pages → Source : GitHub Actions*.
3. Un push sur `main` déclenche `.github/workflows/deploy.yml`.

## 4. Développement local
```bash
cp .env.example .env     # puis renseigner les valeurs
npm install
npm run dev              # app réelle (Supabase)
npm run dev:mock         # app avec backend en mémoire, sans compte
npm test                 # tests unitaires (Vitest)
npm run test:e2e         # tests end-to-end (Playwright, backend en mémoire)
```

## Limites de l'offre gratuite
- Un projet Supabase Free est mis en pause après 7 jours d'inactivité (réactivable en un clic).
- GitHub Pages gratuit : dépôt public.
