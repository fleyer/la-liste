# 18 — Cohérence de l'affichage pendant la synchronisation

## Objectif
L'utilisateur peut agir sur une liste pendant sa synchronisation en arrière-plan. **Ce qu'il a fait ne doit jamais disparaître puis réapparaître.** L'interaction pendant la synchro reste permise : on ne bloque rien, on ne masque rien derrière un chargement.

## Constat
Reproduit par un test : une relecture est en cours, l'utilisateur coche un article. La case passe **cochée → décochée → cochée**.

1. `fetchDetail` rend l'instantané et lance `revalidate` (`offlineRepo.ts`).
2. `revalidate` ne regarde la file qu'**avant** la requête. La coche arrive pendant la requête.
3. La réponse, antérieure à la coche, **écrase l'instantané**, puis `notifyReload`.
4. `detail.load` remplace `items` par cet instantané périmé : la case se décoche.
5. Une nouvelle relecture envoie la file (sans attendre `syncDelay`), relit, recharge : la case se recoche.

### Cause de fond
L'état affiché a plusieurs écrivains qui s'écrasent : mise à jour optimiste du store, `patchSnapshot`, `revalidate`, `applyChange` (temps réel) et `detail.load`. L'instantané mélange « confirmé par le serveur » et « modifié localement ».

### Autres chemins vers le même symptôme (lus dans le code, non reproduits)
| Chemin | Effet |
|---|---|
| Le temps réel met à jour le store mais pas l'instantané ; le rechargement suivant lit l'instantané | Une modification d'un autre membre disparaît puis revient |
| `applyOp` date avec l'heure d'application ; `updateItem` / `setChecked` datent à l'heure d'envoi ; `created_at` est client en local, serveur ensuite | Lignes qui changent de place après la synchro (section « Pris » surtout) |
| `patchSnapshot` fait lecture → écriture sans verrou | Deux actions très rapprochées : la première peut manquer à l'instantané |
| `revalidate` compare avec `JSON.stringify` (ordre des lignes et des clés) | Rechargements inutiles |
| Rollback de `optimistic` : restaure les tableaux entiers | Un échec annule aussi les autres changements arrivés entre-temps |

## Principe retenu : état confirmé + opérations en attente

```
affiché = rejouer(file d'attente, état confirmé)
```

- **État confirmé** (`base`) : uniquement ce que le serveur a renvoyé ou accepté. Persisté dans IndexedDB.
- **File** (outbox) : les intentions locales pas encore confirmées. Persistée, comme aujourd'hui.
- **Affiché** : toujours **calculé**, jamais modifié directement. `applyOp` (`outbox.ts`) est déjà la fonction de rejeu.

Une réponse serveur ancienne ne peut donc plus effacer une action : elle remplace la base, et la file est rejouée par-dessus.

## Règles
1. **Un seul écrivain pour l'affichage.** Le dépôt expose `watchDetail(listId, cb)` et émet l'état calculé à chaque changement de la base ou de la file. Le store affecte ce qu'il reçoit : plus de `optimistic`, de `patchLocal` ni de `load` déclenché par la synchro.
2. **`patchSnapshot` disparaît.** Une action ne fait qu'ajouter à la file, puis le dépôt réémet, sans attendre le réseau.
3. **Envoi et relecture ne se chevauchent jamais** (une seule voie de synchro, verrou commun). Toute action absente de la réponse est ainsi encore dans la file au moment du rejeu. Une relecture n'oblige plus à vider la file, `syncDelay` est respecté.
4. **Acquittement atomique** : après un envoi réussi, l'opération est appliquée à la base *et* retirée de la file avant la prochaine émission.
5. **Temps réel** : les événements modifient la base (plus de filtre `touchedIds`). Ceux reçus pendant une relecture sont réappliqués après le remplacement de la base.
6. **Horodatage à l'action** : chaque opération porte `at`, utilisé par le rejeu **et** envoyé au serveur (`checked_at`, `created_at`). Le tri départage les égalités par `id`.
7. **Erreur définitive** : l'opération est retirée de la file, l'état se recalcule seul, le message existant (`failed`) s'affiche. Pas de rollback manuel.
8. **Écritures de la base sérialisées** (relecture, temps réel, acquittement passent par le même verrou).
9. **Accueil** : les compteurs sont calculés de la même façon (listes confirmées + opérations en attente).

## Conflits entre membres
Inchangé (spec 14) : le dernier arrivé sur le serveur gagne. Conséquences :
- pendant qu'une opération est en attente, l'écran montre **mon** intention, même si un autre membre a changé la ligne ; après envoi, c'est la valeur du serveur ;
- ligne supprimée ailleurs : elle disparaît, l'opération en attente sur elle est ignorée par `applyOp` ;
- formulaire d'édition : n'envoyer que les champs réellement modifiés (`ItemRow` envoie aujourd'hui les trois, et peut annuler le changement d'un autre membre).

**Limite restante** : l'écho tardif d'une de mes propres écritures, après une plus récente déjà acquittée, peut encore faire clignoter (limite de la spec 09). La corriger demande une colonne `updated_at` (trigger) et des écritures qui renvoient la ligne. À faire seulement si observé.

## Technologies et solutions envisagées
| Solution | Ce qu'elle apporte | Coût / réserve | Avis |
|---|---|---|---|
| **A. Base + rejeu, maison** | Règle le chevauchement ; réutilise `outbox.ts` ; aucune dépendance, schéma inchangé | Réécriture d'`offlineRepo` et d'une partie de `detail.ts` | **Retenue** |
| B. [TanStack DB](https://tanstack.com/db/latest/docs/guides/mutations) + [offline transactions](https://tanstack.com/db/latest/docs/guides/offline-transactions) | Même principe fourni (couche optimiste sur données synchronisées), outbox persistante, paquet Vue | Bibliothèque jeune ; remplace stores et outbox ; idempotence à garantir côté serveur | Meilleure option si on veut une bibliothèque |
| C. TanStack Query (Vue) ou Pinia Colada | Annulation des relectures lors d'une mutation, cache | La file hors ligne et le rejeu restent en grande partie à notre charge | Gain faible ici |
| D. [RxDB + Supabase](https://rxdb.info/replication-supabase.html) | Base locale réactive, seule source de l'écran ; réplication et conflits gérés | Schéma à adapter (suppression logique, date de modification) ; par défaut un conflit écarte l'écriture locale ; certains stockages sont payants | Refonte trop large |
| E. [PowerSync](https://powersync.com/pricing) | SQLite côté client, synchro et file intégrées, paquet Vue | Service tiers en plus ; plan gratuit plafonné (50 connexions simultanées selon leur FAQ) | Disproportionné |
| F. [ElectricSQL](https://electric-sql.com/) | Synchro Postgres → client | Lecture seule : les écritures et leur résolution restent à faire ; statut de l'offre hébergée à vérifier | Ne règle pas le problème |
| G. CRDT (Yjs, Automerge) | Fusion sans conflit | Autre modèle de données et de synchro ; inutile pour des cases à cocher | Écarté |

À écarter aussi, comme pansements : allonger `syncDelay` ou le `debounce`, geler l'écran pendant la synchro, ignorer les rechargements après un clic. La course reste, seule sa fréquence change.

## Découpage
1. **Correctif** (fait) : la relecture rejoue les écritures faites pendant la requête. Remplacé ensuite par le lot 2.
2. **Refonte** (fait) : règles 1 à 5 et 7 à 9. La règle 5 en fait partie : l'écran étant calculé depuis la base, un événement temps réel appliqué au seul store serait effacé.
3. **Stabilité** (à faire) : règle 6, champs modifiés seulement.

Précisions d'implémentation :
- le premier chargement d'une liste (sans instantané) ne prend pas le verrou de synchro : rien n'est affiché qui puisse être contredit ;
- le renommage de liste, réservé au mode connecté, s'affiche tout de suite sans passer par la file ;
- une file laissée par la session précédente est envoyée dès l'identification (la relecture ne s'en charge plus).

## Critères d'acceptation
Tests unitaires avec un serveur dont on contrôle la latence :
- action pendant une relecture : l'état affiché ne revient **jamais** en arrière (vérifié sur toutes les émissions, pas seulement la dernière) ;
- action pendant un envoi, et envoi acquitté pendant qu'une relecture attend : idem ;
- événement temps réel reçu pendant une relecture : conservé ;
- après synchro, l'ordre des lignes est le même qu'avant ;
- deux actions dans la même milliseconde : les deux présentes ;
- erreur définitive : seule l'opération refusée est annulée.

E2E : le dépôt en mémoire accepte une latence réglable ; cocher pendant la synchro, la case ne change plus d'état.

## Hors périmètre
- Résolution champ par champ côté serveur, historique des modifications.
- Plusieurs onglets sur le même appareil (chacun garde sa file en mémoire et peut écraser celle de l'autre) : à traiter dans une spec à part.
