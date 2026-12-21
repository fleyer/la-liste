# 10 — Déploiement & mise en place

## GitHub Pages
- Workflow `.github/workflows/deploy.yml` : build sur push `main`, déploiement via `actions/deploy-pages`.
- Secrets/variables du dépôt : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Fichier `404.html` non nécessaire (hash router).

## Guide `docs/SETUP.md`
1. Créer un projet Supabase (offre gratuite).
2. Exécuter `supabase/schema.sql`.
3. Activer le provider **Email** (code à 6 chiffres + lien) ; personnaliser le template « Magic Link » (avec `{{ .Token }}` et `{{ .ConfirmationURL }}`) ; configurer un **SMTP personnalisé** gratuit pour un volume d'envoi réel (voir spec 03).
4. Supabase → Auth → URL Configuration : Site URL = URL GitHub Pages ; ajouter `http://localhost:5173` aux Redirect URLs.
5. Renseigner les variables dans GitHub, activer Pages (source : GitHub Actions).

## Coûts
Supabase Free (Auth e-mail incluse), SMTP gratuit pour les e-mails de connexion, GitHub Pages et Actions (gratuits pour dépôt public).
Note : un projet Supabase gratuit est mis en pause après 7 jours d'inactivité.
