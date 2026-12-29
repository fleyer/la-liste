# 15 — Sélection multiple d'articles

## Objectif
Agir sur **plusieurs articles à la fois** (cocher, décocher, supprimer) sans passer par le menu « ⋯ » de chacun. Un **appui prolongé** sur un article démarre la sélection ; une **barre d'actions en bas de l'écran** apparaît (usage à une main, en magasin).

## Entrée dans le mode sélection
- **Appui prolongé** sur la ligne d'un article (≈ 500 ms, constante `LONG_PRESS_MS`) : l'article est sélectionné et le mode sélection démarre. Fonctionne au doigt et à la souris (événements `pointerdown` / `pointerup` / `pointercancel`).
- Le geste est annulé si le pointeur bouge de plus de ~10 px (c'est un défilement) ou est relevé avant le délai (c'est un clic normal : coche l'article comme aujourd'hui).
- Un retour haptique léger (`navigator.vibrate(10)`) est émis quand le mode démarre, si l'appareil le permet.
- L'appui prolongé ne doit déclencher ni la sélection de texte du navigateur ni le menu contextuel natif sur les lignes d'articles (`user-select: none`, `-webkit-touch-callout: none`, `contextmenu` neutralisé sur la ligne), sans bloquer le défilement vertical (`touch-action: pan-y`).
- **Alternative accessible** (clavier, lecteur d'écran, pas d'appui prolongé possible) : entrée « ☑ Sélectionner » dans le menu « ⋯ » de l'article (spec 05).

## Pendant la sélection
- Les lignes affichent un **indicateur de sélection** (case ronde cochée ou vide, mise en surbrillance de la ligne) à la place de la case « pris / pas pris » ; la coche normale est suspendue.
- **Un appui bref** sur une ligne la sélectionne / désélectionne. Ses menus « ⋯ », l'édition en place et les en-têtes de groupe restent utilisables mais ne touchent pas à la sélection.
- Un en-tête de groupe propose « tout sélectionner » (remplace « tout cocher » tant que le mode est actif) : sélectionne ou désélectionne les articles **visibles** du groupe.
- **Sortie du mode** : bouton ✕ de la barre, touche Échap, bouton « retour » du navigateur / de l'appareil (le mode occupe une entrée d'historique, `?sel=1` : « retour » le ferme sans quitter la page), désélection du dernier article, changement de filtre Tout / À acheter, changement de liste, ou fin d'une action.
- Les articles supprimés par un autre membre (temps réel, spec 09) sortent de la sélection ; si elle devient vide, le mode se ferme.
- Pendant la sélection, le champ « Rechercher ou ajouter » reste utilisable ; la sélection ne dépend pas de la recherche (un article sélectionné puis masqué par la recherche reste sélectionné et compté).

## Barre d'actions
Barre fixée en bas de l'écran (`position: sticky/fixed`, respecte `env(safe-area-inset-bottom)` pour l'encoche iOS), au-dessus du contenu qui reçoit un espacement bas pour que la dernière ligne ne soit jamais masquée. Contenu, de gauche à droite :
1. **✕ Annuler** (quitte le mode).
2. Compteur : « 3 sélectionnés ».
3. **Cocher** (☑) : marque tous les articles sélectionnés comme pris. Devient **Décocher** (☐) si tous les articles sélectionnés sont déjà cochés.
4. **Supprimer** (🗑, couleur danger) : supprime les articles sélectionnés, après confirmation (« Supprimer 3 articles ? »). Pas de confirmation pour 1 seul article, comme le menu « ⋯ ».

Après « Cocher / Décocher » ou « Supprimer », le mode se ferme.

## Données et synchronisation
- Deux actions groupées dans le store `detail` : `setCheckedMany(ids, checked)` et `removeMany(ids)`. Mise à jour **optimiste** unique (une seule passe sur l'état local), avec rollback et message d'erreur en cas d'échec, comme les actions unitaires.
- Côté dépôt : on réutilise `updateItem` / `deleteItem` par article ; **pas de nouvelle RPC**. Hors ligne, chaque opération est empilée dans l'outbox (spec 14) et compactée comme n'importe quelle écriture ; l'envoi différé regroupe naturellement le lot.
- Fonctionne **hors ligne** (les actions sur articles y sont déjà permises).
- L'état de sélection est **local à l'écran** (non persisté, jamais synchronisé).

## Accessibilité
- La barre est un `role="toolbar"` avec `aria-label="Actions sur la sélection"` ; le compteur est une région `aria-live="polite"`.
- Chaque ligne en mode sélection expose `aria-selected` (liste en `role="listbox"` `aria-multiselectable` pendant le mode) ; le focus se place sur la barre ou reste sur la ligne d'origine, jamais perdu.
- Cibles tactiles ≥ 44 px dans la barre.

## Critères d'acceptation
- Appui prolongé (≥ 500 ms) sur un article : le mode démarre, l'article est sélectionné, la barre apparaît ; un clic bref continue de cocher l'article.
- Un défilement (mouvement > 10 px) pendant l'appui n'active pas le mode.
- En mode sélection, des appuis brefs ajoutent / retirent des articles et le compteur suit.
- « Cocher » coche tous les articles sélectionnés (puis « Décocher » si tous le sont déjà) ; « Supprimer » les supprime après confirmation ; dans les deux cas le mode se ferme.
- Échap, ✕, la désélection du dernier article et le changement de filtre ferment le mode sans rien modifier.
- Fonctionne hors ligne et se resynchronise (spec 14) ; pas de sélection de texte ni de menu contextuel parasite pendant l'appui prolongé.

## Tests
- Unitaires : logique de sélection (bascule, « tout cocher / décocher » selon l'état, purge des ids disparus) isolée dans `src/lib/logic.ts`.
- e2e : appui prolongé (`page.mouse.down()` + attente + `up()`), sélection de plusieurs articles, cocher, supprimer (avec `dialog`), sortie par Échap et par ✕, clic bref inchangé, mode hors ligne.
