# 14 — Fonctionnement hors ligne

## Objectif
En magasin, le réseau est souvent absent ou instable (sous-sol, caisses). L'utilisateur doit pouvoir **consulter ses listes, cocher et modifier des articles sans réseau**, puis retrouver tout synchronisé au retour de la connexion.

Complète la spec 11 : la coquille de l'app est déjà disponible hors ligne (service worker) ; cette spec ajoute les **données**. Le service worker continue de ne **jamais** mettre en cache les requêtes Supabase : la persistance des données est faite côté application (voir « Stockage »).

## Périmètre
| Action | Hors ligne |
|--------|-----------|
| Ouvrir l'app, voir ses listes et leurs articles (dernier état connu) | ✅ |
| Cocher / décocher, ajouter, modifier, supprimer un article | ✅ (file d'attente) |
| Créer / renommer / supprimer un groupe | ✅ (file d'attente) |
| Créer, renommer, supprimer une liste | ❌ désactivé avec message « Disponible en ligne » |
| Partage (code, membres, rejoindre une liste), connexion par lien magique | ❌ désactivé avec message |
| Suggestions : historique (dernier état connu) + catalogue embarqué | ✅ |

## Détection du réseau
- État `online` dérivé de `navigator.onLine` et des événements `online` / `offline`, **et** de l'échec d'une requête réseau (`navigator.onLine` n'est pas fiable : « connecté au Wi-Fi sans Internet »). Une requête échouée pour cause réseau (pas pour cause métier/RLS) bascule en mode hors ligne ; la première requête réussie ou l'événement `online` déclenche la resynchronisation.
- Store Pinia dédié `useNetwork` (`online`, `pending`, `syncing`, `lastSyncError`).

## Stockage local
- **Instantané en lecture** : à chaque chargement réussi (liste d'accueil, détail d'une liste, historique de suggestions), les données sont enregistrées dans **IndexedDB** (base `courses`), par utilisateur (clé incluant `user.id`), avec la date de dernière synchro.
- Au démarrage ou en cas d'échec réseau, l'écran est d'abord rempli depuis l'instantané (affichage immédiat), puis rafraîchi si le réseau répond.
- **File d'attente d'écritures** (outbox) persistée aussi dans IndexedDB : chaque mutation = `{ id (uuid), type, payload, createdAt }`. Elle survit à la fermeture de l'app.
- Déconnexion : l'instantané et l'outbox de l'utilisateur sont **supprimés** (appareil partagé). Si l'outbox n'est pas vide, confirmation préalable (« N modifications non synchronisées seront perdues »).
- Les préférences existantes en `localStorage` (filtre, groupé, thème) ne changent pas.

## Écritures hors ligne
- Les actions d'articles et de groupes s'appliquent **immédiatement** dans le store (mise à jour optimiste, comme aujourd'hui) puis sont empilées dans l'outbox si le réseau est indisponible.
- **Identifiants générés côté client** (UUID v4) pour les articles et groupes créés hors ligne, afin de pouvoir les référencer (ex. article ajouté dans un groupe créé hors ligne) avant toute réponse serveur. La base accepte l'`id` fourni à l'insertion (voir spec 02) : `Repo.addItem` et `Repo.addGroup` prennent un `id` optionnel. Un rejeu après réponse perdue (« duplicate key ») est traité comme un succès.
- Compactage de l'outbox avant envoi (`compact`, `src/lib/outbox.ts`) : plusieurs `updateItem` sur le même article sont fusionnés (dernière valeur gagnante, donc cocher puis décocher = une seule mise à jour idempotente) ; une modification d'un article créé hors ligne est fusionnée dans sa création ; création suivie d'une suppression = aucune opération ; les modifications d'un article supprimé ensuite sont retirées ; `deleteGroup` est une barrière (on ne fusionne jamais au-delà).
- **Envoi différé** : même en ligne, l'envoi ne part qu'après 2,5 s sans nouvelle écriture (`syncDelay`, réglable par `VITE_SYNC_DELAY`, 0 = immédiat), au plus 10 s après la première écriture du lot (`syncMaxWait`). Cela permet de cocher plusieurs articles avant de synchroniser (et de les compacter). L'envoi est aussi immédiat quand l'app passe en arrière-plan. Une erreur définitive d'un envoi différé est signalée par le bandeau d'échec (`failed`), et la vue est rechargée depuis le serveur.
- Les mutations sont rejouées **dans l'ordre**, une par une. Erreur réseau : arrêt et nouvel essai au prochain retour en ligne (backoff exponentiel plafonné à 30 s tant que `online` est vrai). Erreur définitive (RLS, ligne supprimée par un autre membre, validation) : l'opération est abandonnée, comptée dans `lastSyncError`, et l'utilisateur est prévenu (« 1 modification n'a pas pu être appliquée »).

## Resynchronisation
1. Retour en ligne (événement `online`, requête réussie, ou page redevenue visible) → rejouer l'outbox.
2. Une fois l'outbox vide → rechargement complet de la vue courante et de l'accueil (mécanisme existant de la spec 09), puis reprise de l'abonnement Realtime.
3. Les événements Realtime sont intégrés à l'état confirmé ; les écritures en attente restent affichées par-dessus (spec 18).

### Conflits
- Stratégie **dernier écrivain gagne**, par article : un `updateItem` hors ligne remplace la valeur serveur au rejeu.
- Cocher (`checked`) est idempotent ; supprimer un article déjà supprimé ailleurs n'est pas une erreur.
- Modifier un article supprimé ailleurs : opération abandonnée sans alerte bloquante (l'article disparaît au rechargement).

## Interface
- **Bandeau** sous l'en-tête, hors ligne : « Hors ligne — vos modifications seront envoyées au retour du réseau » (`role="status"`, `data-testid="offline-banner"`).
- Indicateur de synchro : icône du menu ☰ remplacée par une icône d'actualisation bleue qui tourne tant que des modifications sont en attente ou en cours d'envoi (`data-testid="syncing"`), puis verte 1,5 s (`sync-done`), puis retour au ☰. Hors ligne, le bandeau affiche « N modification(s) en attente » (`pending-count`).
- Les actions hors périmètre (tableau ci-dessus) sont **désactivées** avec une infobulle/texte « Disponible en ligne ».
- Au premier lancement hors ligne **sans instantané** (jamais connecté ou après déconnexion) : écran de connexion avec message « Connexion impossible hors ligne ».
- Une liste absente de l'instantané : « Cette liste n'a pas été chargée, reconnectez-vous pour la consulter ».

## Mock / tests
- Le dépôt en mémoire (`memoryRepo`) expose un interrupteur `setOffline(boolean)` qui fait échouer les appels avec une erreur réseau typée (`NetworkError`), pour tester la logique sans vrai réseau.
- La file d'attente est une couche **au-dessus** de l'interface `Repo` (décorateur `offlineRepo(repo)`), de sorte que les stores ignorent le réseau. L'état affiché est calculé par cette couche (spec 18).

## Critères d'acceptation
- Tests unitaires : compactage de l'outbox ; rejeu dans l'ordre ; arrêt sur erreur réseau puis reprise ; abandon sur erreur définitive ; instantané lu/écrit par utilisateur ; purge à la déconnexion.
- Tests e2e (Playwright `context.setOffline(true)`, le dépôt en mémoire échoue avec `NetworkError` quand `navigator.onLine` est faux) :
  - après un premier chargement, passer hors ligne et naviguer dans l'app (le rechargement de la page elle-même relève du service worker, absent du serveur de dev, donc non couvert en e2e) : la liste s'affiche depuis l'instantané avec le bandeau ;
  - hors ligne : cocher, ajouter et supprimer un article → l'interface réagit, le compteur « en attente » s'incrémente ;
  - retour en ligne : l'outbox se vide et l'état est identique après rechargement ;
  - un article et un groupe créés hors ligne, l'un dans l'autre, arrivent correctement liés ;
  - les actions de création de liste et de partage sont désactivées hors ligne.

## Hors périmètre
- Résolution de conflits champ par champ ou fusion de texte (CRDT).
- Création/partage de listes hors ligne.
- Synchronisation en arrière-plan quand l'app est fermée (Background Sync API non disponible sur iOS).
