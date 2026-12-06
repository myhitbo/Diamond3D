# Historique


## 2026-12-06 — Dessous de l'ensemble marquise rendu conforme au STL de départ

- Retour de Yonathan (« le dessous pas comme ça », puis « c'est ça, le STL de départ ») : les plaques basses des paniers de l'alliance (les « 8 »), retirées pour le web le 3/11, sont remises. Seule la retouche des griffes reste. `ring-001.glb` régénéré (27 720 triangles, 197 Ko), 7 affiches et 21 images d'aperçu de ring-001 refaites.
## 2026-12-06 — Étude de concurrence : capture de VRAI, cookies refusés

- **VRAI retrouve sa capture dans le PDF de l'étude.** Son refus des cookies (« Only required cookies ») est lié par le site à l'acceptation de ses conditions : il n'avait pas été cliqué le 26/11. Accord du propriétaire le 6/12 (« refuse cookies ») : cookies refusés par « Cookie Settings » puis « Only required cookies », fiche photographiée ce jour-là. Règle : un tel refus ne se clique qu'avec son accord.
- Le PDF reste daté du 26/11 pour tout le reste : ce qu'il dit de notre site (conditions de vente, garantie, délais) précède les CGV et les réponses de l'atelier du 29/11.

## 2026-12-05 et 06 — Chargement du configurateur : les causes du ralentissement, l'image fixe dès l'ouverture de la page, la première image 3D

- **Demande du propriétaire** (« Oui », 1/12) : chercher ce qui a coûté « deux secondes » de chargement depuis le 15/11, et montrer l'image fixe de la bague dès l'ouverture de la page. Dossier : `docs/perf/2026-12-05_chargement.md` ; résumé dans `docs/PROTOTYPE_REPORT.md` ; fichiers bruts `docs/perf/2026-12-05_*.json`.
- **Cause trouvée** (complétée le 6/12 par la mesure entrelacée, plus bas : un second palier, plus petit, le 4/12) : dix commits du 15/11 au 4/12, construits chacun dans un arbre à part et mesurés avec le même script. Un seul palier net, le 20/11 (`9e046de`, « Réalisme de la 3D ») : + 0,8 à 0,9 s dans les trois scénarios, entièrement entre le montage du composant 3D et sa première image. Ce commit avait porté la texture d'éclairage du métal de 512 à 1024 px de large ; three.js en calcule une pyramide floutée au chargement, quatre fois plus lourde.
- **Correction** (`Viewer.tsx`) : texture du métal à 512 px. Campagnes en alternance (ancien code, nouveau code, deux fois, 6 passes) : première image 3D à 2,35 s au lieu de 2,83 s sur ordinateur, 8,41 s au lieu de 8,76 s sur mobile ralenti, 8,05 s au lieu de 8,32 s en rendu simplifié ; étendues sans recouvrement. Image inchangée : 56 à 60 dB sur cinq captures, 22 crans sur 255 au plus, au bord des reflets (le métal, de rugosité 0,08, ne lisait pas le niveau ajouté) ; environ 7,7 Mo de mémoire graphique en moins.
- **Ce que la mesure a appris** : le même code du 15/11 donne 7,6 s sur mobile ralenti le 5/12, contre 6,5 s le 15/11 ; dans une même soirée, la machine dérive de 10 % en une heure. L'écart de « deux secondes » annoncé le 1/12 comparait deux jours de mesure. Seules des mesures entrelacées départagent deux variantes. Près des deux tiers du chargement mesuré sur ordinateur sont le rendu logiciel lui-même (trace) : sur un appareil réel, le gain en temps de la texture sera faible.
- **Image fixe dès l'ouverture de la page** (`src/lib/configurator/earlyPoster.ts`) : la page servie porte la balise de l'image, sans adresse, et un script de moins de 900 caractères qui lit le métal dans l'adresse et donne à la balise l'image de ce métal, avant le JavaScript du site ; un en-tête `Link: …; rel=preload` (72 règles de `next.config.ts` : une par métal et par adresse, l'image écrite en toutes lettres) fait demander l'image dès la réponse du serveur, par les mêmes comparaisons que le script. Jamais un autre métal que celui du lien ; aucune image pour une autre composition ; une seule requête. Serveur local, mobile ralenti : bague peinte à 1,30 s en moyenne au lieu de 4,17 s ; sur ordinateur, avec la première image de la page.
- **Compromis mesuré** : avec l'en-tête, sur le mobile ralenti et le serveur local (HTTP/1.1), la première image de la page recule de 0,2 s en moyenne (l'image concurrence la feuille de style) ; la bague, elle, avance de 2,9 s.
- **Images fixes gardées** : refaites sur le nouveau code puis comparées aux 21 images versionnées, 42,2 à 43,0 dB, comme le 1/12 avant tout changement.
- **Contrôle du site en ligne après le premier déploiement** (`3ec8d0d`, 114 adresses comparées à ce que décide le routeur de Next) : 105 conformes, dont l'adresse nue, chaque métal, les liens de partage, les autres compositions et les demandes d'arrière-plan. Un défaut : la première version recopiait dans l'en-tête le métal lu dans l'adresse, et **Vercel compare ces valeurs sans distinguer majuscules et minuscules** : `?metal=ROSE-GOLD-14K` (adresse tapée à la main) faisait demander une image qui n'existe pas (404), alors que le site montrait, lui, le métal par défaut. Règles réécrites le jour même : l'image de chaque règle est écrite en toutes lettres, rien n'est recopié depuis l'adresse ; un métal inconnu ou vide reçoit maintenant l'image du métal par défaut, comme sur le site. Un test unitaire vérifie qu'aucune règle ne peut annoncer un fichier absent.
- **Site en ligne après la mise à jour** (`ee8a3a0`, le 6/12) : 122 adresses contrôlées, aucune image annoncée n'est absente (114 conformes au routeur de Next, 4 écarts du paramètre répété, 4 écarts de casse propres à Vercel, sans autre effet qu'un téléchargement pour rien) ; dans un navigateur, 28 contrôles sans échec (image du bon métal avant le JavaScript du site, une seule requête, aucune requête vers un autre domaine, aucun cookie). Mesure, même machine, 6 passes : sur le téléphone ralenti la bague est peinte à **2,34 à 2,41 s au lieu de 4,49 à 4,58 s**, la première image de la page ne recule pas (1,85 s) ; sur ordinateur, la bague arrive avec la première image de la page (0,51 à 0,57 s au lieu de 0,72 à 0,75 s). 3D prête 0,4 à 0,45 s plus tôt (séries à 2 h 20 d'écart : ordre de grandeur).
- **Tests** : `tests/unit/early-poster.test.ts` (31 : le choix du script comparé à celui du configurateur sur toutes les combinaisons de paramètres ; les règles d'en-tête jugées par le routeur de Next lui-même, qui doivent annoncer la même image que le configurateur pour toute adresse), `tests/e2e/early-poster.spec.ts` (cinq navigateurs, 26 tests par navigateur). Confidentialité : rien de nouveau n'est recueilli ni transmis.
- **Pièges notés** : `next.config.ts` ne résout pas les alias d'import (`@/…`) des fichiers qu'il charge (d'où `src/lib/configurator/names.ts`, sans import) ; Chromium 158 rend `flow-start` pour la valeur calculée de `flex-start` ; `serve-and-run.sh` lance un script Node, pas un script shell ; avec `page.route`, Playwright n'annonce une requête qu'après l'avoir interceptée : lire la liste des requêtes après le chargement de l'image, pas dès que son attribut apparaît.
- **Déclaration d'accessibilité** : date de contrôle au 6/12 ; recompte à 80 vues (50 pages et 30 états), les conditions de vente s'étant ajoutées le 5/12 sans que le décompte suive (trois langues).
- **Test instable trouvé et corrigé avant le push** : « arrivée par un lien du site » lisait la liste des requêtes dès l'apparition de l'adresse de l'image ; 1 échec dans la suite complète, reproduit 4 fois sur 40, 60 passes sur 60 après correction. Le site n'était pas en cause (la requête partait). Deux contrôles « aucune requête » attendent maintenant le repos du réseau.
- **Intégration continue, tâche « mobile »** : rouge sur `3ec8d0d` (test « l'adresse tient » : deux demandes `…/fr/configurateur/ring-001?_rsc=…` relevées après le choix du métal) ; elle l'était déjà sur `main` les 4 et 5/12 (`270c8a4`, `319cc9d`), sur un autre test (« styles en diamant » : opacité reçue 0,85 puis 0,80 au lieu de 1). Journaux lus, situations provoquées avant de toucher aux tests. Dans les deux cas le site fait ce qu'il doit : c'est le délai du test qui était trop court pour une machine lente.
  - « L'adresse tient » (`configurator.spec.ts`) : après `router.refresh()`, Next attend la réponse du serveur, puis relance le préchargement des liens visibles, dont celui du configurateur. Quand cette réponse tarde, ces demandes partent après l'attente fixe de 1,5 s, et le test les attribuait au choix du visiteur. Réponse retardée de 1,4 s : l'ancien test échoue 6 fois sur 6, et les mêmes demandes partent sans aucun clic. Le test attend maintenant le repos du routeur (aucune demande en cours, aucune nouvelle depuis une seconde) : 6 sur 6 avec le retard, 10 sur 10 sans. Un choix du visiteur ne demande toujours rien au serveur.
  - « Styles en diamant » (`button-styles.spec.ts`) : le test clique pendant la mise en place de la 3D, qui occupe le navigateur par tâches de 0,3 à 1,2 s à la suite (2 s en tout sur la machine de développement, en rendu logiciel, avec ou sans clic ; un clic fait une fois la 3D prête coûte 0,3 s). Pendant ce temps aucun relevé d'opacité ne revient, et le dernier reçu est à mi-fondu. La machine de l'intégration continue est environ trois fois plus lente sur les tests voisins (7,2 à 8,6 s contre 2,5 s). Que le blocage y dépasse les 5 s du test reste une inférence : l'échec n'a pas été reproduit ici au délai d'origine (ni sous charge, ni sur un seul cœur, ni sur le code du 4/12) ; avec un délai ramené à 1,5 s, l'ancien test échoue 6 fois sur 6 avec la même valeur à mi-fondu. Délai de ces relevés porté à 30 s. À retenir pour les essais sur téléphone : pendant la mise en place de la 3D, la page ne répond pas aux gestes.
  - Après ces deux retouches, les neuf tâches de l'intégration continue sont vertes sur `ee8a3a0` (tâche « mobile » : 213 passés, 1 ignoré).
- **Mesure entrelacée du 6/12** (les versions passent à tour de rôle, six tours, un navigateur neuf à chaque passe ; `docs/perf/2026-12-06_entrelace.json`, § 1 bis du dossier) : du 15/11 au 4/12, la première image 3D a reculé de 0,8 s sur ordinateur et de 1,4 s sur mobile ralenti, et non de 2 s ; le reste était la dérive de la machine d'un jour à l'autre. Deux paliers : le 20/11 (texture du métal : + 0,4 s sur ordinateur, + 0,7 s sur mobile ralenti ; corrigé le 5/12) et la fusion du 4/12 (+ 0,3 s sur ordinateur, + 0,1 à + 0,2 s sur mobile) ; le rendu revu du 30/11 pèse + 0,1 à + 0,2 s. Reste par rapport au 15/11 après la correction du 5/12 : + 0,35 s sur ordinateur, + 0,8 s sur mobile ralenti, dont + 0,64 s avant le montage de l'afficheur (poids de la page : 828 → 943 Ko).
- **Première image 3D fausse depuis le 4/12, corrigée le 6/12** (§ 7 du dossier).
  - Constat, sur un enregistrement des images présentées à l'écran : la 3D s'ouvrait sur **la bague en métal blanc, quel que soit le métal choisi, posée sur un grand carré blanc opaque**, pendant une image (une demi-seconde en rendu logiciel), puis se redessinait juste. C'était en ligne : sur `ee8a3a0`, le nouveau test échoue 6 fois sur 6, et 67 à 76 % des pixels du canevas changent après la première image.
  - Cause : la couleur du métal (`Viewer.tsx`) et les ressources de l'ombre (`ContactShadow.tsx`, écrit le 3/12) étaient posées par des effets ordinaires de React ; depuis le 4/12, la bague est montée par un changement d'état et sa première image était dessinée avant ces effets. Le plan de l'ombre portait encore le matériau par défaut de three.js (blanc, opaque). Avant le 4/12, la couleur dépendait déjà d'un effet ordinaire, mais il passait avant le dessin dans les passes ordinaires (bague en métal blanc vue une fois, sous enregistrement d'écran).
  - Correction : effets de mise en page (ils passent toujours avant le dessin) pour la couleur du métal, les ressources de l'ombre et son recalcul ; la scène se déclare prête à l'image d'animation qui suit le premier dessin de la bague, et non plus deux images après ses effets. Une image lourde au lieu de deux avant « prête », 12 programmes de dessin compilés au lieu de 13 ; la libération des ressources de l'ombre (fuite corrigée le 3/12) est inchangée.
  - Mesure image par image (ordinateur, navigateur neuf à chaque passe, médianes) : scène prête à 2,25 s avec la correction ; `ee8a3a0` était à 2,67 s, le code du 4/12 à 2,9 à 3,1 s, celui du 1/12 à 3,0 à 3,1 s (deux séries à quelques minutes d'écart).
  - Test « la première image 3D est déjà la bonne » (`tests/e2e/first-frame.ts` ; trois cas dans `configurator.spec.ts`, un dans `library.spec.ts`) : le canevas est relevé à la fin de la première image d'animation qui dessine à l'écran et comparé à l'image au repos ; il échoue sur le code du 4/12 (5 fois sur 6) et passe sur le code corrigé, sous Chromium et WebKit.
  - Gain mesuré avec le script de la campagne (six tours entrelacés) : première image 3D à 2,26 s au lieu de 2,54 s sur ordinateur, à 8,24 s au lieu de 8,55 s sur mobile ralenti ; aucun écart en rendu simplifié (8,03 et 8,04 s).
  - En ligne (commit `77eea6b`) : les neuf tâches de l'intégration continue sont vertes ; le test, joué contre https://jr-diamond.vercel.app, passe 6 fois sur 6 après le déploiement (6 échecs avant) ; 28 contrôles de page dans un navigateur sans échec (image fixe, aucune requête vers un autre domaine, aucun cookie) ; deux captures regardées (or rose 18 carats sur ordinateur, solitaire cœur sur téléphone).
- **Bilan, le code corrigé mesuré avec celui du 15/11** (six tours entrelacés) : sur ordinateur, 2,10 s contre 2,05 s : la première image 3D est revenue au niveau du 15/11, avec un rendu plus riche. Sur mobile ralenti, 7,99 s contre 7,67 s (+ 0,3 s) ; en rendu simplifié, 7,80 s contre 7,12 s (+ 0,7 s). Ce reste est entièrement avant le montage de l'afficheur 3D (0,63 s plus tard : la page pèse 115 Ko de plus), qui va ensuite aussi vite ou plus vite qu'au 15/11.
- **Vérifications** (après la réécriture des règles) : 304 tests unitaires ; Chromium 428 (425 passés, 3 ignorés) ; WebKit iPhone, iPad et Firefox : 581 (522 passés, 59 ignorés) sur la première version, puis les fichiers concernés rejoués après chaque retouche (168 : 166 passés, 2 ignorés ; audit d'accessibilité : 49 passés) ; build « bagues assemblées » : Chromium 62 (58 passés, 4 ignorés), iPhone 31 (29 passés, 2 ignorés) ; mode « WhatsApp seul » : 14 passés ; préversion claude.ai construite ; aucun échec. Après la retouche des deux tests de l'intégration continue : leurs deux fichiers rejoués en entier sur les cinq navigateurs (Chromium 64 passés ; WebKit et Firefox 62 passés, 2 ignorés).
- **Vérifications après la correction de la première image 3D** (6/12 au soir) : contrôle des types et ESLint sans erreur, 304 tests unitaires ; Chromium 434 (431 passés, 3 ignorés) en 14,9 min ; WebKit iPhone, iPad et Firefox : 593 (534 passés, 59 ignorés) en 19,4 min ; build « bagues assemblées » : Chromium 64 (60 passés, 4 ignorés), audit d'accessibilité de ses pages 22 passés, iPhone 32 (30 passés, 2 ignorés), dont le test « rien ne fuit » ; mode « WhatsApp seul » non rejoué en local (laissé à l'intégration continue) ; aucun échec.
- **Non traité** : 150 Ko de polices préchargées sur chaque page dans les trois écritures (décision à prendre) ; textures de 1024 px des versions A et B de l'accueil ; mesure sur appareil réel ; deux feuilles de style d'autres pages préchargées par Next sur le configurateur et signalées « non utilisées » par Chromium (déjà le cas avant ce travail).

## 2026-12-03 et 04 — Configurateur à éléments, lots 1 à 6 (branche `ishay/1-bibliotheque`, interrupteur fermé en production)

- **Cahier du configurateur v1.0** (https://claude.ai/artifact/TxLHggenbDfxm5QZWM42P2), travail d'Ishay fait par Claude. Tout est servi seulement avec `NEXT_PUBLIC_LIBRARY_MODELS=1` (SEC-07) ; sans la variable, le site public est inchangé (tests « interrupteur fermé » dans `legal.spec.ts`).
- **Bibliothèque et moteur** (lot 1) : sept éléments d'Avraham préparés par `npm run library:build`, modèle `lib-solitaire`, assemblage pur, `models:validate` étendu (ET-06, pénétration des griffes 0,000 mm).
- **Page de la bague assemblée** (lot 2) : groupes forme, taille, serti, anneau, métal, origine (règles T-1 à T-5), adresse, partage vers la fiche, devis (DVS-01 à DVS-07, ligne TXT-04), échec de chargement d'un élément (EF-06), mention TXT-02.
- **Images d'aperçu** (lot 3) : 161 JPEG 1080 × 1080 (`public/images/apercus/v1/`, manifeste incrémental), 7 affiches de `lib-solitaire`, planche `/fr/versions/apercus`. Gabarit validé par Avraham le 3/12. Sa réserve (facettes sur l'anneau pavé) venait de la simplification : `metal_shank` n'est plus simplifié.
- **Fiche d'aperçu** (lot 4) : `/fr/apercu/<modèle>/<clé>`, `/en|he/preview/…` (ligne `apercu` de `TRANSLATED_SEGMENTS`), balises d'aperçu de lien, noindex, redirection d'une clé courte, avis d'option retirée.
- **Bot** (lot 5) : `/catalogue/v1.json`, `/api/apercu` ; notices `docs/BOT_INTERFACE.md`, `docs/LIBRARY_PIPELINE.md`, `docs/PREVIEWS.md`.
- **Défauts corrigés en route** : « Réessayer » après l'échec d'un élément ne relançait rien (cache de chargement indexé par la liste des fichiers) ; fuite de mémoire du moteur à chaque changement d'option (ombre de contact de drei et structure de lancer de rayons des pierres jamais libérées : 1 géométrie et jusqu'à 6 textures par changement ; `ContactShadow.tsx`, `GemMesh`). Ombre identique à l'ancienne (comparaison d'images). Ces deux corrections touchent aussi les bagues d'atelier.
- **Réponse de Yonathan du 04/12** (« ok » aux cinq questions) : `workshopValidated: true` pour `lib-solitaire` (toujours en brouillon), poids des six tailles donnés par l'atelier (ovales 0,75 / 1,25 / 2,00 ct, maintenant affichés), mentions « à confirmer » retirées ; au changement de forme, la taille suit le poids le plus proche.
- **Fiche rendue à chaque demande** (4/12) : en rendu statique à la demande, Next 16.4 envoyait l'en-tête `Location` en double au premier passage d'une clé courte et gardait la redirection un an en cache ; WebKit lisait les deux adresses jointes et tombait sur une 404 (échec iPhone en intégration continue). `dynamic = 'force-dynamic'` sur la fiche ; écart à IMG-13 (cache), sans effet mesurable : image à 84 ms sur ordinateur, 1,7 s sur mobile ralenti. Test « un seul en-tête Location ». Le test du partage (EF-14) n'attend plus le presse-papiers, que WebKit refuse aux tests.
- **Mesures PRF** (4/12, `docs/PROTOTYPE_REPORT.md`) : fiche 384 Ko jusqu'au chargement (642 Ko sur ordinateur avec le préchargement des liens du menu, compté à part) ; `lib-solitaire` première image 3D à 7,2 s sur mobile ralenti, 844 Ko.
- **Intégration continue** : septième tâche « Bagues assemblées » (build avec l'interrupteur ouvert ; ordinateur, mobile, iPhone).
- Textes du site à réaligner avant toute mise en ligne : `docs/configurateur/TEXTES_A_REALIGNER.md` (à Avraham et Alex).

## 2026-12-01 (fin) — Revérification des commits de l'autre compte et de l'autre session

- **Commits contrôlés** (demande du propriétaire) : `fe93fc4` et `ca019e1` (autre compte Claude, 30/11 : rendu 3D revu, images fixes) et `eb18836` (autre session : réponses de l'atelier du 29/11, documents seulement). Rien à corriger ; un commentaire rectifié.
- **Mesuré** : studio d'éclairage réécrit identique à l'ancien pour les tons existants (au plus 19 valeurs sur 2 millions, d'un cran) et 2 à 6 fois plus rapide ; 21 images fixes à jour (refaites : 42 à 43 dB d'écart avec celles du dépôt) ; la 3D recouvre l'image fixe à un pixel près ; lecture des réponses du 29/11 fidèle aux messages bruts ; rue HaRakon bien dans le quartier de la Bourse (trois sources).
- **Performance** : trois builds mesurés à la suite (avant le rendu revu, après, `main`), résultats dans `docs/PROTOTYPE_REPORT.md` et `docs/perf/2026-12-01_measure*.json`. Le rendu revu coûte 0,15 à 0,55 s sur la première image 3D et 34 Ko, et gagne 9 à 10 % d'images par seconde. Le ralentissement par rapport au 15/11 (6,5 → 8,5 s sur mobile ralenti) date d'avant ce commit : à chercher.
- Les deux échecs « mobile » de l'intégration continue (`eb18836`, `2c65789`) étaient le même défaut d'adresse, corrigé dans `69a9020` : aucun des deux commits n'était en cause.

## 2026-12-01 (nuit) — L'adresse du configurateur tient quand le routeur de Next se met à jour

- **Défaut trouvé par l'intégration continue** (tâche « mobile » rouge sur `2c65789`, test « version A : le lien ouvre le configurateur dans le métal choisi » ; journal lu : l'adresse était restée « ?metal=white-gold-18k », sans le reste de la configuration). Ce n'était pas un délai : le configurateur écrivait l'adresse en repassant à `history.replaceState` l'état d'historique de Next, que son routeur prend pour une écriture à lui et ignore. À sa mise à jour suivante (fin tardive d'une navigation interne, par exemple), le routeur rétablissait son adresse : la configuration disparaissait de la barre d'adresse, qui pouvait même montrer un autre métal que celui affiché. Recharger ou copier la barre d'adresse donnait alors une autre bague. Le bouton « Partager » et le message de devis, eux, lisent l'état et n'étaient pas touchés.
- **Démonstration** : arrivée par le lien de la version A, puis `router.refresh()` : l'adresse revenait à « ?metal=white-gold-18k » ; après le choix « Or rose » et une nouvelle mise à jour, elle revenait encore à l'or blanc. Relevé de chaque écriture de l'adresse : à l'arrivée par un lien partagé, le configurateur écrivait aussi, pendant une dizaine de millisecondes, le métal par défaut.
- **Correction** (`replaceUrl`, `Configurator.tsx`) : l'état passé est `null`, comme le prévoit Next, qui y recopie le sien et prend note de l'adresse ; plus d'écriture avant que la configuration de l'adresse soit appliquée. Aucune demande au serveur pour un choix (vérifié). Même correction pour le paramètre `boutons`.
- **Test** « l'adresse tient » (`configurator.spec.ts`) : il relève toutes les écritures de l'adresse et provoque la mise à jour du routeur ; il échoue sur l'ancien code, passe sur le nouveau.
- **Suites complètes après la correction** : 158 tests unitaires ; Chromium 362 (359 passés, 3 ignorés) ; WebKit iPhone, iPad et Firefox : 491 (434 passés, 57 ignorés) ; aucun échec.

## 2026-12-01 (soir) — Gabarit de taille de bague à imprimer : épreuve pour l'atelier

- **Choix des boutons** : le propriétaire choisit avec l'atelier ; les dix styles restent en ligne, le message du 1/12 est prêt.
- **Gabarit de taille de bague** (idée de l'atelier, 27/11 : « des PDF où le client pose une bague qu'il a déjà » ; « Go » du propriétaire) : une page A4 par langue (français, hébreu, anglais), un disque par taille européenne de 44 à 70 au diamètre intérieur exact (taille ÷ π), la taille écrite dans le disque, le diamètre et l'équivalent américain dessous ; contrôle de l'impression par un trait de 50 mm et le cadre d'une carte bancaire (85,60 × 53,98 mm) ; en hébreu, page en miroir et tailles lues de droite à gauche. Fabriqué par `scripts/guides/ring-gauge.ts` (`npm run guides:gauge`), polices du site téléchargées une fois hors du dépôt.
- **Cotes contrôlées deux fois** : dans les tracés du PDF (`scripts/guides/verify_ring_gauge.py` : écart maximal 0,6 µm sur les 27 disques, trait de 49,997 mm, cadre de 85,595 × 53,977 mm, rien à moins de 13,8 mm du bord) et sur une image à 600 points par pouce (écart d'un point d'impression au plus). Ce qui n'a pas pu être essayé : l'impression elle-même.
- **Pas en ligne** : épreuves dans `docs/atelier/gabarit/` avec la mention « à valider par l'atelier » ; questions 118 et 119, point 4 du message du 1/12. 158 tests unitaires (12 nouveaux sur les cotes du gabarit).

## 2026-12-01 (suite) — Réponses de l'atelier du 29/11 consignées (documents seulement)

- **Points 23 à 46 du message du 24/11** (questions 85 à 108) : archive des messages WhatsApp tels quels, avec leurs dates (`docs/atelier/2026-11-27_reponses.txt` ; le message du 27/11 qu'elle contient est celui déjà lu le 1/12) ; lecture point par point dans `docs/REPONSES_ATELIER.md` (section « 29 novembre ») ; 36 questions marquées « → 29/11 » dans `docs/QUESTIONS_ATELIER.md`.
- **Deux réponses contredisent le site** : l'atelier n'est pas dans les immeubles de la Bourse du diamant (11, rue HaRakon, dans le quartier de la Bourse ; le site publie cette adresse et écrit encore « à la Bourse ») ; il ne veut pas de message au client à chaque étape. Décisions du propriétaire attendues ; le site n'est pas modifié.
- **Complément au message du 1/12** pour l'atelier : `docs/atelier/2026-12-01_relance.md` (7 points, sans reprendre ceux de `2026-12-01_message.md`).
- Aucun fichier de code touché, tests non relancés.

## 2026-12-01 — Cinq styles de boutons « en diamant » ; réponses de l'atelier ; devis par WhatsApp seul

- **Cinq styles de boutons « en diamant »** (demande du propriétaire : « rajoute une version où les boutons sont en diamant », puis « proposer 5 styles de bouton »), à côté des cinq du 26/11 : 6 diamant émeraude (pierres à gradins et pans coupés), 7 diamant brillant (coussins à couronne de losanges), 8 pavé de diamants (plaque d'ivoire bordée d'un rang de petits diamants sur platine), 9 diamant noir, 10 serti rail (un groupe de choix est un rail d'or où les baguettes se touchent). Langage commun : une pierre au repos est libre ; la pierre choisie est sertie d'or (chaton et griffes, styles 6, 7 et 9), devient noire dans son pavé d'or (8) ou devient une baguette d'onyx (10). Le choix ne tient jamais à une seule nuance.
- **Technique** : chaque pierre est un cadre SVG découpé en neuf par `border-image` (coins fixes, côtés étirés ou répétés), dessiné par `scripts/buttons/gem-frames.ts` (`npm run buttons:frames` le réécrit dans la feuille de style ; un test unitaire échoue si la feuille ne porte pas ce que le script produit) : 9 dessins, 28,6 Ko bruts, 5,3 Ko de plus une fois compressés (feuille du configurateur : 8,4 → 13,7 Ko gzip). Le bouton n'est jamais découpé (un `clip-path` rognerait l'indicateur de focus) ; la table de la pierre est son fond (texte à 7:1 au moins) ; un reflet la traverse au survol et au choix, jamais sans geste, jamais avec « réduire les animations ». Dans le rail d'or du style 10, l'indicateur de focus est un double anneau blanc et noir (le brun du site s'y perdrait).
- **Barre de comparaison** : dix boutons sur un rang, avec le nom du style en cours (dix numéros ne disent pas lequel on regarde) ; deux rangs sur téléphone (72 px), boutons de 26 px sur un écran de 320 px. **Page de comparaison** `/fr|en|he/versions/boutons` : dix blocs, sous un sommaire.
- **Contrôles** : axe-core sans défaut sur la page des dix styles (trois langues, ordinateur et téléphone), parcours au clavier, sens droite-à-gauche ; sous WebKit (iPhone simulé), la page de comparaison défile à 60 images/s dans chaque style et le configurateur n'est pas plus lent dans un style en diamant que dans le style d'origine (intervalle médian de 41 à 44 ms, celui de la 3D en rendu logiciel).
- **Réponses de l'atelier transmises le 1/12** (`docs/atelier/2026-12-01_reponses.md`, section « 1er décembre » de `docs/REPONSES_ATELIER.md`) : titulaire Yonathan Cohen (« Diamdor » gardé comme nom commercial, à confirmer par l'avocat) ; adresse 11, rue HaRakon, Ramat Gan ; contact d'accessibilité Yonathan, 055-255-0455 ; l'atelier reçoit sur appel ; marquise de `ring-001` : 0,18 à 0,20 ct (le site affichait « ≈ 0,25 ct, à confirmer ») ; paiement en plusieurs fois possible au cas par cas ; « le 14 carats est plus dur que le 18 » (ajouté au guide de l'or comme l'expérience de l'atelier) ; terme hébreu « יהלומי מעבדה » (déjà celui du site) ; toute taille, pas de baguier, gabarit à imprimer suggéré ; France « compliqué ».
- **Devis par WhatsApp seul** (décision du propriétaire, 1/12) : tant qu'aucune boîte e-mail n'est branchée et que le numéro WhatsApp est connu (l'état de la production), les deux formulaires n'ont qu'un bouton, « Envoyer sur WhatsApp », et seulement les champs repris dans le message (plus d'e-mail, de téléphone, de photos ni de cases d'accord ; rien d'obligatoire). Plus aucun bouton ne répond « indisponible ». L'envoi par e-mail revient de lui-même quand les variables SMTP sont saisies dans Vercel (puis redéploiement : les pages lisent ce réglage à la construction). Politique de confidentialité mise à jour dans les trois langues.
- **Tests** : `tests/e2e/whatsapp-only.spec.ts` (7 tests par navigateur, sur un build fait avec le numéro WhatsApp et sans e-mail ; ignorés dans une passe ordinaire) et sixième tâche de l'intégration continue, « Mode WhatsApp seul ». Déclaration d'accessibilité : contrôle refait le 1/12, vues recomptées (77 : 47 pages et 30 états ; le chiffre précédent, 56, ne comptait ni les versions de l'accueil ni la page des styles), version de Chromium corrigée (158).

## 2026-11-30 — Rendu 3D revu : métal, pierres, sol, image fixe de chargement

- **Critique de la scène 3D** avec les nouveaux kits (anti-IA : Impeccable, en mode dégradé, sans sous-agents ni détecteur automatique ; kit vidéo et animation pour la 3D) : 27/40 (« acceptable »), cinq priorités. Défaut principal : le métal ne reflétait qu'un studio presque noir ; l'or jaune paraissait du bronze, l'or rose du cuivre, l'or blanc de l'acier, et l'or du configurateur n'était pas celui de la version C de l'accueil. Le propriétaire a demandé les cinq corrections et le push sur `main`.
- **Métal** : reflets d'un studio « mi-clair » (`studioEnvironment.ts`, ton `mid` : la tente claire de la version C, plus sombre sous l'horizon, drapeaux plus marqués) ; le fond visible reste celui de la page (canevas transparent). Configurateur et versions A et B de l'accueil ; la version C garde sa tente claire. Planche A (actuel) / B (tente claire) / C (mi-clair) du 30/11.
- **Pierres** : pierre centrale avec un studio resserré (36 petites sources en plus des bandes) et 4 rebonds au lieu de 3 : la marquise de 16,5 mm ne montre plus de grandes facettes grises ; pavé à 2 rebonds, identique à l'œil même en gros plan ; dispersion 0,005 au lieu de 0,012 (blocs rouges et bleus sur les grandes facettes). Coût d'une image en rendu logiciel pour ring-003 : 854 ms contre 876 ms. Écarté : le pavé en miroir à facettes (−34 % de coût, mais de près les petites pierres deviennent des clous d'acier).
- **Sol** : disque de lumière douce sous la bague, dans la scène (il suit la caméra), et ombre de contact noire à 60 % ; l'ancienne (#4a3b26 à 32 %) était plus claire que le fond, donc invisible, et la bague flottait.
- **Image fixe de chargement** : capture de la scène en vue 3/4, même cadrage, placée sous le canevas dès que la configuration de l'adresse est lue ; la première image 3D la recouvre exactement, puis elle est retirée (pas de téléchargement aux changements suivants). L'indicateur de chargement passe en haut de la scène. Sans WebGL, elle remplace la 3D et suit le métal choisi (texte alternatif : modèle et métal) ; les vues et l'aide aux gestes, qui ne commandaient rien, ne s'affichent plus, et le message devient un cartouche lisible sur l'image. 21 images (3 modèles × 7 métaux, composition et pierres par défaut ; 800 px, 654 Ko en tout, 34 Ko au plus) dans `public/images/affiches/`, fabriquées par `npm run render:posters` (`scripts/render/posters.ts`, après `npm run build`) ; `?affiche=1` retire la lumière au sol et l'ombre, dont le dégradé faisait des bandes dans l'image. Aucune image pour une autre composition.
- **Studio procédural** : le calcul ne parcourt plus que la boîte de chaque source (3 à 6 fois plus rapide au montage de la scène ; résultat identique, à un demi-flottant près sur 2 à 19 valeurs sur 2 millions).
- **Déclaration d'accessibilité** : contrôle refait le 30/11 (date de mise à jour et de contrôle). Tests : 140 tests unitaires (dont une image fixe par modèle et par métal) ; Chromium 358 (355 passés, 3 ignorés), dont l'audit d'accessibilité et trois nouveaux tests de l'image fixe ; WebKit et Firefox par l'intégration continue ; pipeline CAO inchangé, non relancé.

## 2026-11-26 — Deux modèles de l'atelier (solitaire marquise, solitaire cœur) ; cinq styles de boutons ; logo de l'atelier ; fichiers du Drive

- **Solitaire marquise pavé (`ring-002`) en ligne** : fichier de fabrication reçu de l'atelier le 17/11 (`cad/originals/Solitaire-marquise.3dm`, versionné sur accord du propriétaire, comme `Ring.3dm`). Marquise de 16,5 × 8,5 mm tenue par six griffes, 16 diamants ronds de 1,9 mm sur l'anneau, 19 de 1,1 mm en galerie sous la pierre ; 39 962 triangles, 285 Ko, écart maximal 0,03 mm. Affiché tel que dessiné, sans retouche web, badge « Brouillon ».
- **Choix du modèle** en tête du configurateur ; le choix de composition disparaît pour un modèle qui n'en a qu'une.
- **Griffes du solitaire raccourcies pour le web** (demande du propriétaire, photo de référence) : les six griffes, qui dépassent la table dans le fichier de fabrication, s'arrêtent à 60 % de la hauteur de la couronne (`pipeline/web_retouch.py`, retouche `claws`). Le fichier de fabrication n'est pas modifié ; le propriétaire attend la réponse de l'atelier sur cette longueur.
- **Solitaire cœur pavé (`ring-003`)** : fichier de fabrication reçu de l'atelier le 17/11 (`cad/originals/Bague-coeur.3dm`, versionné). Cœur de 7,3 × 7,3 mm tenu par cinq griffes, épaules en quatre branches serties, 38 diamants ronds de 0,8 à 1,8 mm (18 en dégradé sur l'anneau, 12 sur les branches, 8 en galerie) ; 47 536 triangles, 340 Ko, écart maximal 0,02 mm. Forme « cœur » ajoutée au schéma et aux trois langues. Mêmes griffes raccourcies pour le web que le solitaire marquise, embout arrondi conservé.
- **Pipeline** (bague cœur) : fissures d'arête des maillages de rendu refermées pour la mesure du volume seulement (huit grains ; aucun sommet créé, modèle affiché inchangé) ; volume des pierres mesuré sur un maillage nettoyé ; retouche des griffes en fil rond (`weldMm`, `tipMm`). Les `geometry.json` de ring-001 et de ring-002 restent identiques à l'octet près.
- **Cinq styles de boutons à comparer avec l'atelier** (le propriétaire trouvait les boutons « trop simples ») : 1 original, 2 noir et or, 3 plaques d'or, 4 haute joaillerie épurée, 5 verre et lumière ; pictogrammes des formes de pierre, pastilles de couleur des pierres « sur demande », poinçon sous le titre (585, 750), noms des métaux. `?boutons=1…5` change le style du configurateur et affiche une barre de comparaison ; page `/fr/versions/boutons`. L'aspect d'origine reste celui par défaut tant qu'une version n'est pas retenue.
- **Pipeline** : objets choisis par nom et par identifiant ; volume de métal par union des solides quand le fichier n'a pas de STL ; taille de doigt mesurée sur l'anneau (sur ring-001, la mesure redonne la courbe du fichier : France 51 ½, 16,393 mm) ; forme d'une pierre lue malgré le suffixe du bloc.
- **Corrections** : dimensions d'une pierre non ronde écrites « 16,5 × 8.5 mm » en français (un seul point était remplacé) ; tailles des pierres rondes dans l'ordre croissant ; mêmes virgules dans l'e-mail de devis.
- **Drive** : 8 fichiers du 17/11 au soir identifiés (logo JR ; deux fichiers d'alliances lisses venus de CGTrader, non versionnés, licence à relever). Les trois vidéos sont des rendus 360° de trois bagues, compressés en 1080 × 1080 (2 à 3 Mo au lieu de 37 à 49 Mo).
- **Logo de l'atelier** détouré (`scripts/logo/detourer.py`) à la place du losange dessiné (en-tête, pied de page, versions de l'accueil, icône) ; « un petit peu plus grand » à la demande du propriétaire (40 px dans l'en-tête, 32 px sur téléphone, 72 px au pied de page), hauteur de l'en-tête inchangée.
- **Atelier** : relance du 16/11 et message du 24/11 envoyés le 26/11 selon le propriétaire ; questions 110 à 113 sur le solitaire.
- Accords du propriétaire du 26/11 : pousser sur `main` dès que les tests sont verts ; fichiers de fabrication de l'atelier versionnés ; logo montré en captures d'abord.
- **Test instable corrigé** (`versions.spec.ts`, lien de la version A vers le configurateur) : il exigeait une adresse que le configurateur complète dès l'arrivée, et ne passait que si le contrôle tombait avant ; échec sur iPhone en intégration continue le 26/11. Le site n'était pas en cause.
- **Relecture de l'hébreu** : le propriétaire la fait lui-même. Relevé des 523 textes hébreux du site avec leur français (`scripts/i18n/hebrew-review.ts`, 4 932 mots, 13 pages) et page de relecture privée pour téléphone (un texte à la fois, « Correct » ou correction saisie, réponses enregistrées ; source `scripts/i18n/hebrew-review-page.html`).
- **Corrections trouvées par les tests** : sur la page de comparaison, le lien « Voir dans le configurateur » faisait 19 px de haut sur téléphone (24 px exigés) ; le style 5 n'a plus de flou d'arrière-plan (`backdrop-filter`), qui figeait le rendu du moteur de Safari (moins de 10 images en 40 s, 60 images/s sans) sans rien changer à l'œil ; la barre de comparaison ne masque plus l'élément amené en bas de l'écran.
- Tests (commit `939a3f0`) : 126 tests unitaires ; 23 pipeline CAO ; Chromium 338 (335 passés, 3 ignorés) ; WebKit iPhone, iPad et Firefox : 463 (406 passés, 57 ignorés) ; aucun échec.
- Fusion avec les changements du devis arrivés sur `main` le même jour (commit `7e7109b`), retestée en entier : 128 tests unitaires ; Chromium 340 (337 passés, 3 ignorés) ; WebKit iPhone, iPad et Firefox : 465 (408 passés, 57 ignorés) ; aucun échec. Questions du solitaire renumérotées 110 à 113.
- Avec le solitaire cœur (commit `c969763`) : 135 tests unitaires ; 34 pipeline CAO ; Chromium 352 (349 passés, 3 ignorés) ; WebKit iPhone, iPad et Firefox : 480 (423 passés, 57 ignorés) ; aucun échec. Déclaration d'accessibilité : 56 vues contrôlées (32 pages et 24 états). Questions 114 à 117 pour l'atelier.

## 2026-11-26 — Devis : date souhaitée, budget, « c'est une surprise » ; note de prix ; étude de concurrence terminée

- **Configurateur** : la note sous « Sur devis » dit que chaque prix est fixé par l'atelier dans un devis envoyé sous 24 à 48 h ouvrées (elle annonçait des « règles de tarification », abandonnées le 16/11) ; « La première mise à taille est offerte » sous la taille ; sur écran étroit, lien « Demander un devis » dans la scène collée en haut (une barre collée en bas recouvrait des boutons de choix, critère 2.5.8).
- **Devis** : champs facultatifs « Pour quelle date ? » et « Budget indicatif » ; case « C'est une surprise : contactez-moi uniquement par les coordonnées indiquées ici ». Les trois sont repris dans l'e-mail à l'atelier et dans le message WhatsApp ; politique de confidentialité mise à jour dans les trois langues. La case transmet une demande : l'atelier n'a encore rien promis (question 109 de `docs/QUESTIONS_ATELIER.md`).
- **Pied de page** : WhatsApp, téléphone et e-mail de l'atelier dès que les variables `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_EMAIL` sont saisies (les deux premières le sont).
- **Étude de concurrence** : 371 sites audités sur quatre marchés, comparaison finale vérifiée et synthèse (`docs/concurrence/SYNTHESE.md`) ; étude de l'alliance de kiddouchin (`docs/concurrence/kiddouchin/`) ; questions de l'étude renumérotées 85 à 108 dans `docs/QUESTIONS_ATELIER.md` (les numéros 67 à 84 étaient pris).
- **PDF de présentation de l'étude** (45 pages A5), à partager avec des collègues, recentré à la demande du propriétaire sur trois marchés : États-Unis, France, Israël face à JR Diamond. Tableau de bord, huit constats avec captures, puis chaque site décrit (Israël 21, France 8, 12 vendeurs nationaux américains ; annexe des 204 joailliers des États), même sans capture. Sources et données dans `docs/concurrence/presentation/` ; les captures de sites tiers et le PDF restent hors du dépôt public.
- **PDF mis en page « haute joaillerie »** (demande du propriétaire) : couverture et quatre pages d'ouverture noires avec les rendus 3D de la bague, double filet or, titres en Bodoni Moda avec le mot important en italique doré, cartouches « Chez JR Diamond », losanges pour les états, ornement de fin de chapitre. Les faits ne changent pas ; les corrections de la relecture y sont reportées. Logo de l'atelier sur la couverture et la dernière page ; captures de notre site refaites avec ce logo et le choix des trois modèles. Mention de droits du propriétaire sur chaque page (son nom reste hors du dépôt public) ; la dernière page précise que les captures d'écran restent la propriété des sites cités. **Cookies refusés sur les sites** (décision du propriétaire) : 11 captures refaites le 26/11 en refusant (Gemmyo, Lavi, DAZZ, Diamony, Alpha Gold) ou sans clic (Louisa, Clean Origin), deux recadrées hors d'un bandeau (Blue Nile, Olive Ave), celle de VRAI retirée (son refus vaut acceptation de ses conditions) ; DAZZ écrit désormais « montré pour illustration » sous son image.
- **Synthèse rectifiée** après la relecture du PDF : date de livraison française chez 4 sites sur 8 (7 avec un délai chiffré), photos d'avancement par e-mail chez deux joailliers du Minnesota, trois langues chez L'Émeraude et IDC, prix australien visible 14/16, état du site au 26/11. Seconde relecture (France, États-Unis, conclusions) : en France, mise à taille offerte chez 6 sites sur 8, rendez-vous ou rappel chez 7 dont 5 à distance, or 14 carats chez L'Alliancier pour les alliances, « prénom » exigé par Bonnot ; aux États-Unis, 10 vendeurs nationaux sur 12 pour « rendez-vous, visio ou rappel » ; synthèse française corrigée.
- **Fichiers destinés aux agents** : 148 des 380 domaines audités demandent aux agents de s'identifier dans `agents.md` ou `llms.txt` ; les audits ne lisaient pas ces fichiers (`docs/concurrence/audit/AGENTS_MD_2026-11-26.md`, décision du propriétaire attendue).
- Tests du 26/11 : 123 unitaires ; Chromium (ordinateur et téléphone) 301 passés, 3 ignorés ; WebKit iPhone et iPad et Firefox 367 passés, 55 ignorés ; audit d'accessibilité rejoué dans les trois moteurs, déclaration datée du 26/11.

## 2026-11-24 — Réponses de l'atelier du 16/11 : aucun prix automatique, osek patour, textes validés

- **Réponses de l'atelier du 16/11** archivées (`docs/atelier/2026-11-16_reponses.txt` : messages WhatsApp ; le fichier joint reste à coller tel quel, il n'a pas été reçu par la session) et rapprochées des 22 points du message du 14/11 (`docs/REPONSES_ATELIER.md`).
- **Aucun prix automatique** : chaque prix est fixé à la main par Yonathan dans un devis ; le site reste « Sur devis ». Le moteur de prix est abandonné, ni branché ni supprimé. Repères internes, jamais affichés : platine 280 + 100 ₪/g, polissage ≈ 10 $, rhodiage ≈ 10 $ de plus, supplément pour une pièce complexe (`docs/PRICING_RULES.md`).
- **Osek patour, sans TVA** : plus de « TTC » ni de « TVA 18 % ». Un seul réglage, `vatStatus` (`src/config/business.ts`), décide de la mention de TVA de la FAQ « prix » et de la politique de confidentialité ; testé pour ses deux valeurs. FAQ « prix » réécrite : chaque prix est fixé par l'atelier pour la pièce.
- **Informations de l'entreprise** : « Diamdor » (à confirmer : nom du titulaire), numéro d'osek patour 345837116, téléphone +972 55-255-0455, paiement par carte en ligne et Bit, livraison en Israël par coursier ou retrait à la Bourse.
- **Configurateur et formulaires** : or jaune 14 k par défaut ; réponse aux devis « sous 24 à 48 h ouvrées » ; taille européenne de référence, avec l'équivalent américain.
- **Textes** (FR, EN, HE) : FAQ validée par l'atelier (sur mesure, paiement, livraison, entretien ; l'annulation reste « À confirmer » jusqu'à l'avis de l'avocat ; la livraison à l'étranger est retirée) ; pas de certificat systématique sous 0,50 ct ; or blanc sans nickel ; poinçon 585 ou 750 ; guide de la taille sans « taille israélienne » comme norme ; bijou de famille confirmé, avec l'apport à l'atelier et l'assurance de l'envoi. Nouveaux textes hébreux à faire relire.
- Dossier de l'avocat : questions 44 à 47 (non-reprise du sur-mesure, clause de casse au dessertissage non publiée, osek patour, transport). Relance de l'atelier prête (`docs/atelier/2026-11-16_relance.md`, 11 questions).
- Fusion avec la refonte et les versions de l'accueil (24/11). Tests : 121 tests unitaires ; Chromium 300 (297 passés, 3 ignorés), dont l'audit d'accessibilité ; le 25/11, WebKit iPhone, iPad et Firefox 362 passés et 55 ignorés, pipeline CAO 9 sur 9 ; plafond de l'osek patour vérifié (122 833 ₪ en 2026) ; deux tests d'autres sessions alignés sur l'or 14 k par défaut.

## 2026-11-20 — Trois versions de l'accueil, bague pilotée par le défilement

- Demande du propriétaire : reprendre le système de quatre sites primés (Ciao Energy, Unique Jewelry, Maserati Trident Stars, Seed Jewelry) avec la bague, en trois versions.
- Moteur commun : le modèle 3D réel suit le défilement (place, taille, rotation, métal, séparation du solitaire et de l'alliance), en gardant le défilement du navigateur.
- Version A « Écrin », version B « Constellation », version C « Lumière » : `/fr/versions`.
- Reflets adoucis (choix « doux » du propriétaire) dans le configurateur et dans les sept rendus Cycles.
- Étude des sites de référence : `docs/versions/ETUDE_REFERENCES.md`.
- Critique des trois versions par trois directeurs artistiques, chaque correction contrôlée par un second agent, puis corrections : scènes tenues à l'écran (le texte se pose pendant que la bague finit son mouvement), appels finaux avec la bague, téléphone revu (bandeau de la bague, textes qui se suivent), aucun texte sur la bague.
- Contrôle sur captures à huit tailles d'écran (ordinateur, portable, tablette couchée et debout, deux téléphones, téléphone à l'horizontale, zoom à 200 %) et en hébreu ; défauts corrigés : bague sur un titre, rangs de bagues sur les noms des métaux, texte sur la bague sur tablette.
- Moteur : plafond de taille par rapport à la hauteur (`maxH`), valeurs d'écran en hauteur (`upright`), mise en page étroite pour tout écran plus haut que large, taille plafonnée par la largeur sur écran 4:3, `?quality=low|high` ; studio clair sans noir ; pierres simplifiées contrastées sur fond clair.
- Tests unitaires réparés (plan du site, identifiant du contenu principal) : les pages des versions les avaient cassés.

## 2026-11-20 — Réalisme de la 3D et images photoréalistes

- Demande du propriétaire : « la 3D fait trop fausse, trop cylindrique, trop carrée, pas de rondeur ni de reflets ».
- Configurateur : nouveau studio d'éclairage (fond presque noir, boîtes à lumière dégradées, bandes et points vifs) et métaux polis (rugosité 0,05). L'or reflète enfin des lumières et des ombres au lieu d'un fond clair uniforme.
- Images de l'accueil : rendus photoréalistes Blender Cycles du modèle de fabrication (arêtes adoucies au rendu, diamants avec dispersion), `scripts/render/`. Remplacent les captures du configurateur.
- En-tête : bandeau de signature, monogramme centré, menu complet ; bouton « Menu » sur tablette et téléphone.
- Accueil : « Métaux et pierres » avec le solitaire, citation en or sur noir ; le bandeau émeraude est retiré.

## 2026-11-20 — Refonte visuelle, seconde version

- Demande du propriétaire : la première refonte était « simple et fade, aucun sentiment de luxe ».
- Titres en Bodoni Moda, or « feuille » en dégradé, vert émeraude, grain sur les fonds sombres.
- Accueil reconstruit : premier écran plein cadre, gros plan de la marquise, galerie des quatre métaux, bandeau émeraude, citation, appel final. Textes existants conservés ; ajouts : trois repères, titre et texte de la galerie, appel final.
- Six rendus 3D réels de ring-001 sur fond transparent (`public/images/rendus/`, `scripts/perf/gallery-render.mjs`).
- Configurateur, FAQ, guides et pages légales : titres plus grands, filet or.

## 2026-11-17 — Refonte visuelle « maison de joaillerie »

- Palette noir, ivoire et champagne ; en-tête et pied de page noirs avec monogramme JR et filets dorés.
- Accueil : premier écran noir en pleine largeur avec le rendu 3D sur fond noir, sections numérotées, bandeau « Métaux et pierres », liens fléchés. Textes inchangés.
- Configurateur : scène 3D sur fond noir, vues et choix en cours restylés, bouton principal or au survol.
- WhatsApp des devis actif en production ; inventaire des fichiers de l'atelier reçus par le Drive (`docs/atelier/2026-11-17_fichiers_drive.md`).
- Tests : tout vert (Chromium 247 passés ; WebKit et Firefox 295 passés). Déclaration d'accessibilité datée du 17/11.
- Sécurité : Next.js 16.4.2 → 16.4.6 (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8) ; 0 faille dans les dépendances de production ; suites complètes repassées, toutes vertes.

## 2026-11-16 — Lien de partage de la configuration

- La configuration (composition, métal, origine, pierre) est dans l'adresse de la page : recharger, mettre en favori ou envoyer le lien rouvre la même bague. Valeurs inconnues ignorées une à une ; aucune nouvelle entrée d'historique.
- Bouton « Partager cette configuration » (FR, EN, HE) : partage du système, sinon copie du lien, sinon lien affiché et sélectionné.
- Le lien complet part dans l'e-mail du devis et dans le message WhatsApp (avant : page sans configuration).
- Concurrence, périmètre réduit voulu par le propriétaire : 10 sites israéliens et 5 français audités de plus (16 et 8 en tout), synthèses `SYNTHESE_il.md` et `SYNTHESE_fr.md`. Écart noté chez Laveran (`agents.md`).
- Tests : 4 unitaires et 4 navigateur ajoutés. Suites complètes : 116 unitaires ; Chromium 247 passés, 3 ignorés ; iPhone et iPad 104 passés, 21 ignorés chacun ; Firefox 87 passés, 5 ignorés ; aucun échec. Déclaration d'accessibilité datée du 16/11.

## 2026-11-16 — Étude de concurrence terminée, dépôt public

- Fin de l'étude de concurrence fusionnée dans `main` : rapports de forums vérifiés, audits de sites (États-Unis, Israël, Europe, Australie), deux comparaisons avec le prototype et `docs/concurrence/SYNTHESE.md` (35 avantages de la concurrence classés, nos avantages, ce qu'il ne faut pas copier, décisions attendues).
- Contrôle complet local sur `d85cc16` : tout vert ; CI GitHub bloquée par la facturation du compte.

## 2026-11-15 — Dépôt public, étude de concurrence (sans changement de code)

- Le dépôt GitHub est public (décision du propriétaire). Les fichiers CAO, les règles de prix et les dossiers de `docs/` sont lisibles par tous. Contrôle : aucun secret dans les fichiers suivis ni dans l'historique.
- Étude de concurrence dans `docs/concurrence/` : exploration de quatre marchés, dix rapports de forums vérifiés, audits de sites en cours.

## 0.5.0 — 2026-11-15 — Accueil, pages légales, accessibilité, pierres de couleur, lancement préparé

- **Page d'accueil** `/fr`, `/en`, `/he` (« l'atelier en direct ») limitée aux faits acquis, image du vrai rendu 3D légendée « rendu 3D, pas une photo ». « / » redirige vers `/fr`. Badge « Brouillon ».
- **Pierres de couleur « sur demande »** : diamant de couleur ; émeraude, saphir et rubis naturels. Le bouton ouvre le devis avec un message pré-rempli ; forme et pierre se cumulent ; aucun prix, la 3D reste la marquise. Le formulaire ne défile plus quand le message change (WCAG 3.2.2). Préversion claude.ai réparée (elle plantait depuis l'ajout du bouton WhatsApp).
- **404 traduite** (FR, EN, HE), **aperçus de liens partagés** (image 1200 × 630), `robots.txt` et plan du site. **Interrupteur de lancement** `SITE_INDEXABLE` (`src/config/site.ts`) : balise robots, plan du site et redirections permanentes en un seul réglage.
- **Déclaration d'accessibilité** et **politique de confidentialité** (FR, EN, HE), brouillons à valider par un avocat. La politique décrit ce que fait le code (formulaires, e-mail, adresse IP, WhatsApp, Vercel aux États-Unis et son journal des requêtes, Speed Insights, aucun cookie). Informations manquantes réunies dans `src/config/business.ts` (18, affichées « [à compléter] »). Adresses traduites généralisées (`TRANSLATED_SEGMENTS`).
- **Accessibilité** : audit axe-core (WCAG 2.0 à 2.2, A et AA, plus le critère israélien 2.4.10) de 44 vues en Chromium, WebKit et Firefox, plus clavier, 320 px, zoom 200 %, animations réduites, cibles de 24 px. Corrigés : contraste du doré (`--gold-text`), petites cibles, focus caché sous la 3D sur mobile, erreurs des formulaires annoncées, vue 3D au clavier avec description. Conformité déclarée « partielle » (aucun lecteur d'écran testé).
- **Revues** : un diamant synthétique n'est plus dit « vrai diamant » (décret 2002-65, article 4) ; plus de « sur place » ni de « chaque pièce » ; mise à taille « offerte pendant la première année » ; suivi de la fabrication et pierre filmée passés « À confirmer » (7 réponses de la FAQ) ; hébreu אזמרגד, ספיר, אודם pour les pierres ; SMTP chiffré imposé (`requireTLS`).
- **Mesure de performance** menée à bout (3 scénarios × 3 passes) : première image 3D 2,2 s sur ordinateur, 6,5 s sur mobile ralenti en 4G lente, 828 Ko transférés. Lanceur `serve-and-run.sh` fiabilisé (port occupé, attente bornée, arrêt propre), JSON écrit après chaque passe.
- Dossier de l'avocat corrigé : un défaut d'accessibilité n'expose à une action qu'après une notification restée 60 jours sans correction (règle 35א(ד)) ; seuil d'exemption de 100 000 ₪ dans le texte. Questions 25 à 43 ajoutées (sections H et I).
- Questions 67 à 84 pour l'atelier.
- Concurrence : inventaires des sites en Israël, aux États-Unis, en Europe et en Australie (`docs/concurrence/`).
- Fusionné dans `main` le 15/11 (production redéployée).
- Tests : 112 unitaires ; Chromium 242 (3 ignorés) ; WebKit iPhone et iPad 121 chacun (20 ignorés chacun) ; Firefox 92 (5 ignorés) ; aucun échec.
- Après la fusion, campagne Chromium relancée sur `main` : 238 passés, 3 ignorés, 1 échec intermittent (parcours au clavier, devis ouvert, mobile). Cause : le test appuyait sur Tab pendant le défilement animé vers le formulaire. Le test attend désormais la fin du défilement (24 passages sur 24 sous charge) ; le site ne change pas.

## 0.4.0 — 2026-11-15 — Guides en anglais

- Les six guides existent en anglais, sous `/en/guides` : mêmes faits, mêmes sources, même date de vérification, badge « Draft ». Adresses traduites (`/en/guides/ring-size`, `/en/guides/14k-or-18k-gold`…). En anglais, « lab-grown » comme le configurateur ; la loi française et le mot « synthétique » sont expliqués dans le guide concerné.
- Contenu réorganisé dans `src/content/guides/` (un fichier par langue). Un test vérifie que l'anglais suit le français : mêmes rubriques, même nombre de paragraphes, mêmes sources.
- Sélecteur de langue des guides : il mène au même guide dans l'autre langue. Pied de page : lien « Guides » en anglais. Configurateur anglais : liens vers les guides de l'or et de la taille.
- Le tableau des tailles écrit le diamètre avec un point en anglais (16.6), une virgule en français (16,6).
- Correction : un test de la FAQ cherchait l'ancien libellé de la source GIA renommée en 0.3.2 ; la CI de ce commit avait échoué pour cette seule raison.
- Tests : 64 unitaires, 82 Chromium, 82 WebKit (iPhone et iPad, 2 ignorés chacun), 21 Firefox.

## 0.3.2 — 2026-11-15 — Sources contrôlées, tests iPad et Firefox

- Les 40 liens de sources (guides et FAQ) répondent tous. Sept liens qui passaient par une redirection pointent maintenant vers l'adresse finale. Deux paires de sources GIA menaient à la même page : elles sont fusionnées. Le GIA, Sefaria et Total Materia ont changé d'adresse.
- FAQ « L'or blanc jaunit-il ? » corrigée dans les trois langues : la source citée (The Knot) ne disait pas « tous les un à deux ans ». Les joailliers donnent d'un à cinq ans selon le port ; source ajoutée (With Clarity).
- Tests : 80 WebKit (iPhone et iPad, 2 ignorés chacun) et 20 Firefox, tous verts.

## 0.3.1 — 2026-11-14 — Guides : les 4 C, l'or, la taille de doigt

- Trois guides en français, faits vérifiés le 14/11, sources en bas de page, badge « Brouillon » :
  - « Les 4 C du diamant » (`/fr/guides/les-4-c-du-diamant`) : échelles du GIA, carat de poids, et nouveau certificat GIA des diamants synthétiques (« Premium » ou « Standard » depuis fin 2025) face à l'IGI, qui garde l'échelle D à Z ;
  - « Or 14 ou 18 carats » (`/fr/guides/or-14-ou-18-carats`) : titres légaux français (le 14 carats peut s'appeler « or »), densité, dureté selon l'alliage, or blanc au nickel ou au palladium ;
  - « Taille de doigt » (`/fr/guides/taille-de-doigt`) : norme ISO 8653, méthode, pièges, tableau calculé des tailles françaises, israéliennes (française − 40) et américaines.
- Les guides acceptent un tableau (`table`), lisible sur mobile. Liens croisés entre guides.
- Configurateur français : liens vers les guides de l'or et de la taille (absents en anglais, en hébreu et dans la préversion).
- Corrections : le 14 carats n'est plus dit « en général plus dur » (FAQ et configurateur, trois langues) ; la note sur l'origine ne dit plus « créé en laboratoire » mais « fabriqué par l'homme ».
- Six questions pour l'atelier (61 à 66 de `docs/QUESTIONS_ATELIER.md`).
- Points « sans attendre » restants passés en revue : envoi réel des devis (aucune variable saisie dans Vercel), page de l'alliance de kiddouchin (modèle attendu), redirections permanentes (au lancement). Rien d'autre n'est faisable sans action extérieure.
- Tests : 61 unitaires, 80 navigateur (Chromium), 40 WebKit iPhone en CI (2 ignorés).

## 0.3.0 — 2026-11-14 — Bijou de famille, guides, adresses traduites

- Page « Transformer un bijou de famille » (`/fr|en|he/transformation`) : déroulé en quatre étapes, ce que l'atelier dit franchement, formulaire avec photos (route `POST /api/transformation`, même envoi que le devis) et bouton WhatsApp si le numéro est renseigné. Badge « Brouillon ».
- Guides en français (`/fr/guides`) : synthétique ou naturel, formes de diamant, alliance de kiddouchin. Faits vérifiés le 14/11, sources en bas de page, données structurées Article. Badge « Brouillon ».
- Adresses traduites : `/en/configurator/…` et `/he/configurator/…` ; les anciennes adresses y redirigent (307, à passer en permanent au lancement). Balises de langue et lien canonique à jour. Module `src/lib/routes.ts`.
- Pied de page commun avec les liens du site.
- Limitation des envois partagée entre les deux routes (`src/lib/quote/rateLimit.ts`).
- Tests : 57 unitaires, 9 pipeline, navigateur 76 (Chromium), 76 (WebKit iPhone et iPad, dont 4 ignorés), 18 (Firefox).

## 0.2.2 — 2026-11-14 — Formes sur demande, WhatsApp, modèle régénéré, études

- Formes de pierre non modélisées : boutons « sur demande » qui ouvrent le devis avec le message pré-rempli.
- En-tête mobile : libellé court de la FAQ, plus aucun lien sur deux lignes.
- Devis par WhatsApp : bouton « Envoyer sur WhatsApp » (lien wa.me, message pré-rempli), affiché seulement si `NEXT_PUBLIC_WHATSAPP_NUMBER` est renseigné.
- ring-001 régénéré depuis `Ring.3dm` ; la retouche web s'applique après la simplification (équivalent au modèle publié, écart maximal 0,001 mm).
- Intégration continue : actions GitHub en v7 (Node 24).
- Études : `docs/PAIEMENT.md` (encaisser en Israël) et `docs/juridique/DOSSIER_AVOCAT_IL.md` (24 questions pour l'avocat).
- Production Vercel : branche `main` (réglée par la CLI).
- Tests : 46 unitaires, 9 pipeline, navigateur 64 (Chromium), 60 (WebKit iPhone et iPad), 12 (Firefox).

## 0.2.1 — 2026-11-13 — Outillage des tests sur appareils réels

- Page cachée `/fr|en|he/diagnostic` : mesure la 3D sur l'appareil (processeur graphique, téléchargement du modèle, première image, images par seconde en rotation, niveau de rendu) et produit un rapport JSON à copier ou partager. Jamais indexée.
- Speed Insights de Vercel (Web Vitals réels), chargé seulement sur Vercel.
- Tests WebKit (iPhone 15, iPad Pro 11) et Firefox : `npm run test:e2e:browsers`. Test « sans WebGL » rendu indépendant du navigateur ; gestes tactiles (simulés par CDP) limités à Chromium ; Firefox limité aux parcours sans 3D (pas de WebGL dans l'environnement de test).
- Intégration continue GitHub Actions : typecheck, lint, unitaires, modèles, build, pipeline CAO, navigateur Chromium et WebKit.
- Protocole `docs/DEVICE_TESTS.md` (FR, résumé en hébreu pour l'atelier).
- Correction : la rotation commandée par la sonde de test ne redessinait pas la scène (rendu à la demande).
- Tests : 43 unitaires ; navigateur 62 (Chromium), 58 (WebKit), 12 (Firefox).

## 0.2.0 — 2026-11-13 — Devis par e-mail (phase 4, version légère)

- Formulaire « Demander un devis » sous le récapitulatif (FR/EN/HE) : nom, e-mail, téléphone, taille, message, jusqu'à 3 photos, consentement, accord facultatif de publication des photos et vidéos de fabrication.
- Route `POST /api/devis` : configuration revalidée sur la définition du modèle, récapitulatif recalculé côté serveur, envoi SMTP (nodemailer) avec photos jointes et réponse directe au client. Aucune base de données.
- Champ piège anti-robots, limitation par IP, limites de taille des photos partagées entre navigateur et serveur. Mode `QUOTE_DRY_RUN` pour le développement et les tests.
- Champ piège masqué sans décalage hors écran : en hébreu (droite-à-gauche), le décalage élargissait la page et rendait la case d'accord inatteignable sur mobile.
- Tests : 13 tests unitaires et 16 tests navigateur supplémentaires (dont l'hébreu) ; suites complètes 43/43 et 58/58.
- Préversion claude.ai : bouton de devis désactivé (pas de serveur).

## 0.1.3 — 2026-11-13 — Branche `main` et déploiement continu

- Fusion des deux branches de travail du 4/11 dans `main`, désormais branche par défaut du dépôt.
- Fichiers CAO de ring-001 versionnés dans le dépôt privé (`cad/originals/`), modifiables. Une empreinte différente de la recette ne bloque plus la conversion : elle est signalée et enregistrée.
- `npm run preview:build` : préversion autonome publiable sur claude.ai (page unique, modèle intégré).
- Projet Vercel `jr-diamond` relié au dépôt GitHub : déploiement automatique à chaque push, accès protégé par la connexion Vercel.

## 0.1.2 — 2026-11-04 — Or 14 carats, libellés, moteur de prix

- Or 14 carats jaune, blanc et rose. Le métal se choisit en deux temps : couleur, puis titre (14 ou 18 carats ; aucun pour le platine).
- Disponibilité des métaux confirmée par l'atelier : la mention « à confirmer » disparaît.
- Diamant « Synthétique » (et non « Laboratoire ») en français, avec la précision qu'il ne s'agit pas d'une imitation.
- Poids du métal affiché « ≈ … g (± 5 %) » ; délai de fabrication « 14 jours ouvrés ».
- Tailles des pierres avec une virgule décimale en français.
- Moteur de prix indicatif en ₪ TTC (non branché).
- Page FAQ (`/fr/faq`, `/en/faq`) : 24 questions en 6 thèmes, réponses sourcées, 5 marquées « À confirmer ». Données structurées FAQPage (réponses validées seulement). Lien dans l'en-tête, en-tête commun aux pages.
- Version hébreu (`/he/…`) : sens de droite à gauche, polices hébraïques, configurateur et FAQ traduits (relecture native à faire).
- Prix : réponses de l'atelier du 4/11 ; la majoration sur les postes en USD est remplacée par une règle de bénéfice (fixe + part des matières, bornée), proposée et non validée.

## 0.1.1 — 2026-11-03 — Retouche web de ring-001

- Demande de l'atelier : griffes rabattues et « 8 » supprimés, pour le web uniquement.
- `pipeline/web_retouch.py` + `scripts/models/apply-web-edits.mjs` : 48 griffes ajustées, 452 triangles de plaques supprimés, 88 triangles de bouchons ajoutés. Étape intégrée à `models:extract` ; `models:retouch` pour le modèle publié.
- GLB : 194 272 octets, 27 356 triangles. Test de non-régression `pipeline/tests/test_web_retouch.py`. Suite navigateur complète : 28/28.
- Correction du rapport de phase 2 : les griffes dépassaient de 0,25 à 0,5 mm, pas de 4 mm.

## 0.1.0 — 2026-10-20 — Prototype technique (phase 2)

- Pipeline CAO → web : extraction du `.3dm` sans Rhino (maillages de rendu enregistrés), séparation des deux bagues par recette, recoupement avec le STL, métadonnées des pierres, simplification mesurée du métal, compression meshopt.
- Modèle pilote `ring-001` : GLB de 191 Ko, 27 720 triangles, écart max 0,021 mm.
- Configurateur piloté par des données : compositions, métaux, emplacements de pierre avec variantes et formes indisponibles déclarées, origine du diamant, prix « sur devis » imposé par le schéma.
- Scène 3D : React Three Fiber, rendu à la demande, studio procédural, diamants par réfraction en lancer de rayons (scène en mm), repli qualité réduite, vues prédéfinies, gestes tactiles.
- Interface FR/EN, ivoire, mobile d'abord (scène fixe en haut, options dessous).
- Validateur de modèles, tests unitaires, tests du pipeline, tests navigateur ordinateur et mobile.
