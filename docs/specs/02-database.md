# 02 — Base de données (Supabase / Postgres)

Fichier : `supabase/schema.sql` (à exécuter dans le SQL Editor).

## Tables
- `lists(id, name, owner_id, invite_code, created_at)` — `invite_code` unique, généré aléatoirement, régénérable.
- `list_members(list_id, user_id, created_at)` — PK `(list_id, user_id)`.
- `groups(id, list_id, name, position, created_at)` — un groupe = une recette / rayon.
- `items(id, list_id, group_id null, name, quantity, checked, checked_at, position, created_at)` — `group_id` passe à `null` si le groupe est supprimé (`on delete set null`).
- `profiles(id, display_name, avatar_url)` — alimentée par trigger à l'inscription.

## Sécurité (RLS activée partout)
- Fonction `is_list_member(list_id)` (`security definer`) pour éviter la récursion de policies.
- Lecture/écriture de `groups` et `items` : membres de la liste.
- `lists` : select pour membres ; insert pour authentifié (`owner_id = auth.uid()`) ; update/delete pour le propriétaire.
- `list_members` : select pour membres de la liste ; delete pour soi-même (quitter) ou propriétaire (exclure).
- Trigger : à la création d'une liste, le propriétaire est ajouté aux membres.

## RPC
- `join_list(code text) returns uuid` : ajoute `auth.uid()` aux membres de la liste ayant ce code, renvoie l'id.
- `regenerate_invite_code(list_id uuid) returns text` : propriétaire uniquement.

## Realtime
Tables `lists`, `groups`, `items`, `list_members` ajoutées à la publication `supabase_realtime`.
