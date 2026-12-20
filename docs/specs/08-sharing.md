# 08 — Partage

## Exigences
- Chaque liste a un `invite_code`. Bouton « Partager » : copie le lien `<app>/#/join/<code>` (Web Share API si disponible).
- Route `/join/:code` : après login, appelle `join_list(code)` puis redirige vers la liste ; erreur claire si le code est invalide.
- Le panneau de partage se ferme avec une petite croix (✕) en haut à droite ; le bouton 👥 le rouvre.
- Panneau « Membres » : liste des membres (nom/avatar), le propriétaire peut exclure ; un membre peut quitter la liste.
- Le propriétaire peut régénérer le code (invalide l'ancien lien).
- Tous les membres ont les mêmes droits sur articles et groupes ; seul le propriétaire renomme/supprime la liste.
