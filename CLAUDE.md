# Casino Chibouk — consignes pour Claude

Casino en argent fictif (monnaie : les **Brundles**), thème jungle et singes. Tout le site est en **français** : textes, commentaires du code, messages de commit.
Site statique hébergé sur **GitHub Pages** (chibouk.fun), avec Firebase Auth et Firestore. Le projet Firebase est au forfait **Blaze** : le poker tourne dans une Cloud Function.

## Architecture

- Modules ES sans étape de build : pas de bundler, pas de framework, pas de dépendances côté site. On ouvre `index.html` et c'est tout.
- `js/app.js` : routes (`ROUTES`), lobby, démarrage de la session. `js/wallet.js` : solde, statistiques, événements (`wallet.on`, `wallet.touch`, `credit`, `debit`, `freeReward`).
- Jeux : `js/games/*.js`. Chaque jeu exporte `mount(view, { wallet, backend })` et renvoie une fonction de nettoyage.
- Mini-jeux gratuits : ils paient avec `wallet.freeReward(jeu, montant, extra, meta)`. Les clés de `extra` sont **additionnées** dans les stats (`stats[jeu + clé]`).
- Ferme : `js/farm-core.js` contient les règles (sans DOM, testable avec node) et `js/farm.js` l'interface. Caisses : `js/loot.js` (contenu), `js/cases.js` (page).
- Poker : le moteur `js/poker/engine.js` et `js/poker/server.js` est partagé avec la Cloud Function `functions/index.js`. Il est recopié dans `functions/shared` par le hook `predeploy` (`functions/sync-shared.mjs`).
- Mode démo : si `apiKey` contient « REMPLACER » dans `js/firebase-config.js`, tout passe par le stockage du navigateur (aucun Firebase). Pratique pour tester en local.

## Ajouter un mini-jeu gratuit (pense à tout)

Route et carte du lobby (`js/app.js`), icône et illustration (`js/art.js`), records (`js/records.js`), classement (`js/minirank.js`), stats (`js/stats.js` : `FREE_KEYS` et une carte), succès (`js/achievements.js` avec un préfixe déclaré dans `FREE_PREFIX` de `js/goals.js`), défis (`js/challenges.js`), quêtes (`js/progress.js`), `FEAT_GAMES` (`js/social.js`), noms de l'admin (`js/admin.js`), astuces (`js/tips.js`) et CSS. `js/games/tetris.js` est un bon modèle récent.

## À chaque nouvelle version

1. Monter `VERSION` dans `js/changelog.js` et ajouter l'entrée en tête du tableau `CHANGELOG` (texte simple pour les joueurs, sans jargon).
2. `node tools/genlog.mjs` pour régénérer `CHANGELOG.md`.
3. Mettre à jour `README.md` si une mécanique change.
4. Vérifier la syntaxe : `for f in js/*.js js/*/*.js functions/index.js; do node --check "$f" || echo "ERREUR $f"; done`
5. Tester dans le navigateur en mode démo.
6. Dans le résumé final, dire si `firestore.rules` a changé (dernier changement : V35) et s'il faut un `firebase deploy`.

## Tester en local

- `python3 -m http.server 8000`, puis ouvrir http://localhost:8000. Pour le mode démo, mettre temporairement `REMPLACER` dans l'`apiKey` d'une copie de travail, **sans committer** ce changement.
- Équilibrage : `tools/*-rtp.mjs` (RTP des jeux et du rakeback VIP) se lancent avec `node`.

## Déploiement

- Site : push sur la branche publiée par GitHub Pages.
- Si `functions/` ou `js/poker/` ont changé : `firebase deploy --only functions` **avant** de pousser le site.
- Si `firestore.rules` a changé : `firebase deploy --only firestore:rules`.
- Ne jamais committer de clé de compte de service (voir `.gitignore`).

## Points d'attention

- L'économie est fragile : un nouveau gain ou un multiplicateur doit rester cohérent avec les bonus VIP (jusqu'à ×20 sur les gains gratuits), les boosts de caisses et les records (+5 % chacun). Vérifier le RTP avec les scripts de `tools/` quand on touche aux jeux de casino.
- Quotas Firestore : pas d'écriture à chaque partie. La synchro régulière du portefeuille s'en charge (voir la section « Économie des quotas » du README).
- Les records se départagent au centième de seconde puis à la date (`js/records.js`).
