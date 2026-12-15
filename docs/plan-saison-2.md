# Plan — Saison 2 : l'Hiver de la jungle

Document de travail (non publié sur le site). Rédigé le 15 décembre 2026.

## 1. Le principe des saisons

- **Calées sur les vraies saisons**, environ 13 semaines chacune, du lundi au dimanche (comme le classement de la semaine) :
  - Saison 1 — Automne : du 13 octobre au 20 décembre 2026 (tout ce qui s'est passé jusqu'ici, nommé après coup).
  - **Saison 2 — Hiver : du lundi 21 décembre 2026 au dimanche 21 mars 2027.**
  - Saison 3 — Printemps : à partir du lundi 22 mars 2027.
- **Tout le contenu d'une saison est codé à l'avance et se débloque tout seul à la date prévue** (événements, bâtiments, jeux). Une grosse mise à jour avant la saison, éventuellement une petite à mi-saison, et le site vit sans toi le reste du temps.
- **Ce qui repart à zéro** : solde, coffre, rang VIP de la saison (total misé de la saison), cagnotte de rakeback, boosts et bonus permanents des caisses, **ferme entière** (bâtiments, singes, prestiges, graines, merveilles, mythiques), jackpot commun.
- **Ce qui reste pour toujours** : cosmétiques achetés, succès débloqués, records des mini-jeux, tags, avatar et bio, statistiques à vie, Jetons Poker et boutique poker.
- **Pourquoi c'est bien pour la ferme** : ce que les joueurs ont aimé, c'est la montée lente puis l'emballement. La remise à zéro leur fait revivre exactement ça, avec du contenu neuf au bout.

## 2. Fin de la Saison 1 : le Panthéon

- Au premier chargement en Saison 2, le profil du joueur est **archivé** (`p.seasons[1]`) : fortune finale (solde + coffre), total misé de la saison, rang VIP, prestige et bananes vendues à la ferme, nombre de succès.
- **Page Panthéon** (onglet du classement) : podium de chaque saison (fortune, ferme, VIP), calculé à partir des archives déjà présentes dans la liste des joueurs (aucune lecture en plus).
- **Récompenses de fin de saison, uniquement cosmétiques et permanentes** :
  - pour tout joueur de la S1 : titre « Pionnier de l'Automne » et cadre feuille d'automne ;
  - top 3 de chaque podium : titre unique (« Roi de l'Automne », « Grand Fermier S1 », « Baleine d'or S1 ») et tag dans le chat.
- **Héritage (à décider)** : soit rien (égalité parfaite), soit un petit bonus de départ plafonné, par exemple +2 % de production de la ferme par prestige atteint en S1, au plus +10 %. Recommandation : le petit héritage, ça récompense les fidèles sans casser l'égalité.
- Fenêtre « Bienvenue dans l'Hiver » au premier chargement : résumé de sa S1 (fortune, rang, médailles obtenues) puis présentation de la S2.

## 3. L'économie de la Saison 2 (pour que l'emballement dure 13 semaines, pas 10 jours)

Constat S1 : la ferme est sortie le 15 octobre et il fallait des bâtiments à 400 milliards dix jours plus tard ; les nouveautés devaient toujours monter plus haut.

- **Coffre** : de 5 % par jour composés (×4 par mois) à **1 % par jour**, bonus des cosmétiques et caisses plafonné à +1 %.
- **Chibouk Slot** : RTP ramené de 100,1 % à environ 98,5 % (table `PAYTABLE`, à vérifier avec `node tools/simulate-rtp.mjs`). Plus aucun jeu au-dessus de 100 %.
- **Rangs VIP par saison** : calculés sur le total misé de la saison. Les bonus de passage se regagnent à chaque saison (c'est un objectif de plus). Le plus haut rang jamais atteint reste affiché comme badge.
- **Paliers de la ferme par semaine** : le prestige maximum autorisé monte avec le calendrier (par exemple prestige 1 la semaine 1, puis +1 par semaine). Les plus rapides ne peuvent pas « finir » la saison en dix jours, et tout le monde reste dans la même course.
- **Calibrage** : `js/farm-core.js` tourne avec node. Écrire `tools/farm-sim.mjs` qui simule un joueur actif (connexions 2 à 3 fois par jour) semaine par semaine, et régler les coûts pour arriver au contenu de fin vers la semaine 10–11.
- **Nouvelles dépenses qui retirent des Brundles** : décorations de ferme (voir plus bas), objets d'hiver en édition limitée.

## 4. Le thème hivernal

- **Habillage** : palette froide (bleus glacier, blanc, touches d'or), neige qui tombe en fond (désactivable, et coupée si `prefers-reduced-motion`), logo enneigé, singes avec bonnet et écharpe dans `js/art.js`. Tout est piloté par la saison en cours : au printemps on changera juste le thème.
- **Ferme d'hiver** (le cœur de la saison) :
  - **Brasero** : réchauffe les 8 cases autour, comme le puits (+production aux bananeraies voisines). Débloqué semaine 1.
  - **Serre chauffée** : bâtiment qui multiplie la production des bananeraies adjacentes. Débloquée semaine 3.
  - **Source chaude** (merveille de saison, hors grille) : gros bonus permanent pour la saison. Débloquée semaine 6.
  - **Décorations** (nouvelle catégorie, purement visuelles, plus un tout petit bonus) : bonhomme de neige, sapin, igloo, lanternes. Elles se voient quand les autres visitent ta ferme.
  - Les mythiques de la S1 (Grenier céleste, Comptoir…) reviennent en fin de saison, à partir de la semaine 9.
- **Boutique d'hiver** : cadre givré, titre « Yéti », dos de cartes flocons, thème de slot « Banquise », effet de victoire « Tempête de neige ». En vente seulement pendant la S2 : ça devient une collection.
- **Succès de l'Hiver 2027** (catégorie à part, une vingtaine) : jouer le jour de Noël, ouvrir la fève, finir la ferme d'hiver, etc.

## 5. Calendrier des événements (tout automatique)

| Dates | Événement |
|---|---|
| 21 déc. – 1er janv. | **Les 12 jours de la jungle** : un cadeau par jour dans un petit calendrier sur l'accueil (tours de roue, boosts de ferme, Brundles) |
| 21 déc. – 6 janv. | **Marché de Noël** : vente des bananes +50 % |
| 31 déc., 20 h – 1er janv., 2 h | **Réveillon** : feux d'artifice, jackpot ×2, gains des mini-jeux ×2 |
| 6 – 12 janv. | **Galette des rois** : une fève cachée au hasard dans les mini-jeux ; qui la trouve devient « Roi du jour » (tag 24 h + bonus) |
| 2 févr. | **Chandeleur** : gains gratuits ×2 toute la journée |
| Week-ends de février | **Vacances d'hiver** : happy hour le samedi et le dimanche de 18 h à 20 h (mini-jeux ×2) |
| 15 – 21 mars | **Dernière semaine** : compte à rebours sur l'accueil, défis de la jungle doublés |

## 6. Social « hors ligne » (montrer que la jungle vit)

- **Journal de la jungle** (carte de l'accueil, chaque matin) : « Hier : 6 joueurs actifs, 2,1 M misés, Bob est passé prestige 3, Alice a battu le record du Sudoku. » Calculé à partir de la liste des joueurs déjà en cache : aucune lecture en plus.
- **Actifs aujourd'hui** : rangée d'avatars des joueurs connectés depuis minuit (champ `lastLogin`, déjà sauvegardé).
- **Succès du jour** : chaque jour, un succès tiré au sort (le même pour tout le monde, choisi par la date) rapporte ×3 s'il est débloqué aujourd'hui. S'il est déjà débloqué, une version « refaite » donne une petite récompense. Le fil affiche qui l'a réussi.
- **Grille du jour** : un Sudoku, un Queens et un Tango identiques pour tout le monde (générés à partir de la date), avec le classement du jour au chrono. Compétition entre potes sans devoir être connectés en même temps.
- **Ferme de la semaine** : la ferme qui a le plus progressé est mise en avant sur l'accueil, avec un lien pour la visiter.

## 7. L'encart « Nouveautés » sur l'accueil

- Une carte en haut de l'accueil : « Nouveau cette saison », avec les jeux ajoutés depuis moins de 3 semaines (vignette et un clic pour jouer).
- Pastille « Nouveau » sur ces jeux dans le menu et dans la liste du lobby.
- Ligne « Pas encore essayé » : les jeux auxquels le joueur n'a jamais joué (calculé avec ses stats), pour lui faire découvrir le catalogue.
- Techniquement : une date d'ajout par route (`added: '2026-12-21'`) dans `ROUTES` de `js/app.js`. Un jeu prévu pour plus tard peut être livré masqué et apparaître tout seul à sa date (`from: '2027-01-18'`).

## 8. Jeux à ajouter

Ce qui existe déjà : 15 jeux de casino (dont beaucoup « monte puis encaisse » : Crash, Tower, Mines, Hi-Lo, Limbo), des quiz, des puzzles logiques (Sudoku, Queens, Tango, Démineur) et de l'adresse (Snake, Tetris, Casse-briques, Frappe).

**Pour l'Hiver (recommandés)** :
1. **Lac gelé** (casino) : traverser un lac gelé case par case, la glace craque au hasard, encaisse quand tu veux. Même famille que Tower mais avec un rythme et un thème neufs. Rapide à faire (maths comme Mines).
2. **Boule de neige** (mini-jeu gratuit) : jeu de fusion de tuiles (type 2048), bananes puis régimes, caisses, etc. C'est exactement le plaisir du « ça grossit jusqu'à un truc énorme » que les joueurs aiment dans la ferme.
3. **Yéti Slot** (casino, saisonnière) : machine à sous avec un bonus « respins » (on garde les symboles d'argent, les tours se rechargent à chaque nouveau) : mécanique absente du catalogue actuel.
4. **Nonogramme d'hiver** (mini-jeu gratuit) : dessin caché à révéler avec les indices de lignes et colonnes, dessins d'hiver. Complète bien Sudoku, Queens et Tango, et marche en « Grille du jour ».

**Ensuite (réserve pour la S2 ou la S3)** :
- Casino : Baccarat, Vidéo-poker, Sic Bo (dés), Casino Hold'em contre la banque.
- Mini-jeux : Solitaire (Klondike), Mahjong solitaire, Mots mêlés, Le compte juste (atteindre un nombre avec 6 plaques), Mot le plus long, Glissade (course en luge sans fin), Pêche sur glace (jeu de timing), Bataille navale et Puissance 4 contre l'ordinateur.

**Rythme proposé** : Lac gelé et Boule de neige au lancement, Nonogramme le 18 janvier, Yéti Slot le 15 février. Tout livré dès le départ, masqué jusqu'à sa date.

## 9. Côté technique

- **`js/season.js`** : liste des saisons (numéro, nom, dates, thème), `currentSeason()` selon la date de Paris, calendrier des événements et des déblocages.
- **Passage de saison** (au chargement, après les cadeaux) : si `p.season` est plus ancien, archiver dans `p.seasons[n]`, remettre à zéro les champs listés plus haut, mémoriser `p.sw0` (total misé à vie au moment du passage) pour le VIP de saison, puis sauvegarder tout de suite. Ajouter `season`, `seasons` et `sw0` à `SYNC_FIELDS`.
- **Sauvegarde de secours** : `Wallet.open` doit ignorer une sauvegarde locale d'une saison précédente, sinon elle restaurerait l'ancien solde.
- **VIP** : `vipOf(...)` reçoit le total misé de la saison (`totalWagered − sw0`) partout où il est appelé (`js/app.js`, `js/progress.js`, `js/achievements.js`). Remettre `vipLevel` à zéro pour que les bonus de passage se regagnent. Les succès VIP déjà débloqués restent.
- **Classements** : n'afficher que les joueurs de la saison en cours (`p.season`) ; les autres apparaissent dans le Panthéon.
- **Admin** : calculer le « max explicable » sur la saison (différence depuis le passage) pour garder la détection des soldes anormaux.
- **Jackpot** : le remettre à 10 000 à la main dans la console Firestore le jour J (les règles n'autorisent qu'une remise à zéro par un gagnant).
- **Règles Firestore** : a priori pas de changement (un solde qui baisse est autorisé). À revérifier selon ce qu'on ajoute (classement de la grille du jour : rangé dans le profil, donc pas de nouvelle collection).
- **Tests** : `tools/farm-sim.mjs` pour le rythme, mode démo pour le passage de saison (avec un faux profil de S1), `node --check` sur tous les fichiers.

## 10. Découpage et calendrier

1. **Lot 1, pour le 21 décembre (V42)** : saisons et passage de saison, Panthéon et récompenses S1, économie revue, thème d'hiver, ferme d'hiver (au moins Brasero, avec déblocages programmés), encart Nouveautés, succès du jour, événements de décembre et janvier, Lac gelé. C'est beaucoup en 6 jours : si c'est trop serré, démarrer la saison le **1er janvier**.
2. **Lot 2, avant le 18 janvier (V43)** : Boule de neige, Nonogramme et grille du jour, Journal de la jungle, Actifs aujourd'hui, boutique d'hiver complète, succès de l'Hiver.
3. **Lot 3, avant le 15 février (V44)** : Yéti Slot, Serre et Source chaude si pas déjà livrées, réglages selon ce qu'on observe.

## 11. Décisions à prendre

- Date de départ : 21 décembre (solstice, serré) ou 1er janvier (confortable). Recommandation : **21 décembre** si on garde le Lot 1 léger, sinon 1er janvier.
- Héritage S1 : aucun, ou petit bonus de ferme plafonné à +10 %. Recommandation : **petit bonus**.
- Solde de départ de la saison : 1 000 comme à l'inscription, ou plus généreux (par exemple 10 000) pour relancer vite. Recommandation : **10 000**.
- Jetons Poker : on les garde (proposé) ou on les remet à zéro aussi.
