# Mise en place (100 % gratuit)

## 1. Supabase
1. Créez un projet sur https://supabase.com (offre Free).
2. **SQL Editor** → collez et exécutez `supabase/schema.sql`.
3. **Project Settings → API** : notez l'URL du projet et la clé `anon public`.

## 2. Google OAuth
1. https://console.cloud.google.com → nouveau projet → *APIs & Services → OAuth consent screen* (type External, ajoutez votre e-mail en test user ou publiez l'app).
2. *Credentials → Create credentials → OAuth client ID* (Web application).
3. **Authorized redirect URI** : `https://<ref-projet>.supabase.co/auth/v1/callback`.
4. Supabase → **Authentication → Providers → Google** : activez, collez Client ID et Client Secret.
5. Supabase → **Authentication → URL Configuration** :
   - *Site URL* : `https://<utilisateur>.github.io/<depot>/`
   - *Redirect URLs* : ajoutez `https://<utilisateur>.github.io/<depot>/` et `http://localhost:5173/`.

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
