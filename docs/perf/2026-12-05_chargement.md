# Chargement du configurateur : ce qui l'a ralenti, ce qui a été repris (5 et 6 décembre 2026)

Deux demandes du propriétaire (1/12, « Oui ») : chercher ce qui a coûté « deux secondes » de chargement entre le 15/11 et le 26/11, et faire apparaître l'image fixe de la bague dès l'ouverture de la page.

Repères : [V] vérifié par une mesure ou par la lecture du code ; [I] inféré ; [S] supposé.

## En bref

- **Mesurés ensemble, le code du 15/11 et celui du 4/12 sont à 0,8 s l'un de l'autre sur ordinateur et à 1,4 s sur un téléphone ralenti, et non à 2 s** [V]. Le reste de l'écart annoncé le 1/12 venait de la machine de mesure : le même code du 15/11 donne 7,6 à 7,8 s sur téléphone ralenti les 5 et 6/12, contre 6,5 s le 15/11. Les chiffres de deux jours ne se comparent pas ; ceux d'une même soirée dérivent encore de 10 % en une heure (voir « Méthode » et § 1 bis).
- **Première cause, une ligne du 20/11** [V] : la texture d'éclairage du métal était passée de 512 à 1024 px de large (commit `9e046de`, « Réalisme de la 3D »). Elle est revenue à 512 px : la première image 3D arrive **0,5 s plus tôt sur ordinateur et 0,35 à 0,55 s plus tôt sur un téléphone ralenti**, et l'image rendue est la même (écart de 22 crans sur 255 au plus, sur 0,2 à 0,45 % des valeurs, invisible à 200 %).
- **Deuxième cause, la fusion du 4/12, et un défaut visible** [V] : la scène 3D s'ouvrait sur une image fausse, la bague en métal blanc sur un grand carré blanc, puis se redessinait. Corrigé le 6/12 (§ 7) : la première image est la bonne, et la scène est prête après une image lourde au lieu de deux ; la première image 3D arrive **0,3 s plus tôt** sur ordinateur et sur un téléphone ralenti (aucun écart en rendu simplifié).
- **Bilan, le code corrigé du 6/12 mesuré avec celui du 15/11** [V] : sur ordinateur, la première image 3D est revenue au niveau du 15/11 (2,10 s contre 2,05 s), avec un rendu plus riche ; sur un téléphone ralenti, il reste 0,3 s (7,99 s contre 7,67 s), et 0,7 s en rendu simplifié.
- **Ce reste est le poids de la page** [V pour les chiffres, I pour la cause] : 828 Ko le 15/11, 943 à 963 Ko aujourd'hui (polices, feuille de style, image fixe, code des styles de boutons et de la bibliothèque) ; sur le téléphone ralenti, l'afficheur 3D se monte 0,6 s plus tard qu'au 15/11, puis va aussi vite ou plus vite jusqu'à son image. Piste non traitée : 150 Ko de polices préchargées sur chaque page, dans les trois écritures.
- **L'image fixe arrive maintenant avec la page** [V] : sur un téléphone ralenti, la bague est visible à **1,3 s en moyenne au lieu de 4,2 s** sur le serveur local, et à **2,4 s au lieu de 4,5 s sur le site en ligne** (mesuré le 6/12 après la mise à jour) ; sur ordinateur, avec la première image de la page. Elle est toujours dans le métal du lien, et elle n'est demandée qu'une fois.
- Les mesures sont faites sans carte graphique (rendu logiciel) : elles exagèrent le coût du rendu 3D. Sur un vrai téléphone, le gain de la texture se compte en centièmes de seconde [I], et l'image fausse du 4/12 ne restait à l'écran que le temps de calculer l'ombre [I] ; le gain de l'image fixe, lui, tient au réseau et se retrouve tel quel [I]. **À confirmer sur appareil réel** (`docs/DEVICE_TESTS.md`).

## Méthode

- Outil : `scripts/perf/measure.mjs` (trois scénarios : ordinateur 1440 × 900 ; téléphone Pixel 7 avec processeur ralenti 4 fois et 4G lente, 1,6 Mbit/s et 150 ms ; le même en rendu simplifié), lancé par `scripts/perf/serve-and-run.sh` sur le build de production, port 3100. Chromium 158 sans carte graphique : WebGL rendu par le processeur (SwiftShader).
- « Première image 3D » : temps entre l'ouverture de la page et la première image de la scène ; « montage » : instant où le composant 3D est monté (le JavaScript est arrivé et exécuté) ; « montage → image » : le reste (modèle, textures d'éclairage, compilation, premier rendu).
- **Anciens commits** : chacun est construit dans un arbre de travail à part, avec ses propres dépendances (`npm ci`), puis mesuré avec le script de mesure du 5/12. Rien n'est modifié dans ces arbres.
- **Dérive de la machine** [V] : le commit `270c8a4` a donné 3,16 / 9,61 / 9,49 s à 22 h 44 et 2,83 / 8,76 / 8,32 s à 23 h 35 (même build, même script). Deux séries faites à une heure d'écart ne se comparent donc pas à moins de 10 % près. Les comparaisons qui portent une décision sont **entrelacées** : les variantes passent à tour de rôle, dans la même minute.
- Limites : rendu logiciel (le coût graphique est exagéré, voir « Trace ») ; serveur local en HTTP/1.1 (pas de priorités entre fichiers comme en HTTP/2) ; aucun appareil réel.

## 1. Commit par commit

Série du 5/12 de 22 h 30 à 22 h 44, les commits l'un après l'autre (médiane de 3 passes). Données : `2026-12-05_par-commit.json`.

| Commit | Date | Ordinateur | Téléphone ralenti | Rendu simplifié | Montage (téléphone) | Montage → image (téléphone) | Transféré |
|---|---|---|---|---|---|---|---|
| `2c52d05` | 15/11 | 2,11 s | 7,57 s | 6,95 s | 2,82 s | 4,75 s | 828 Ko |
| `936735a` | 16/11 | 2,06 s | 7,85 s | 7,01 s | 3,07 s | 4,79 s | 829 Ko |
| `dff41fb` | 17/11 | 1,98 s | 7,77 s | 7,17 s | 2,94 s | 4,83 s | 832 Ko |
| `754ffab` | 17/11 | 2,07 s | 7,87 s | 7,30 s | 3,04 s | 4,84 s | 832 Ko |
| **`9e046de`** | **20/11** | **2,91 s** | **8,77 s** | **8,08 s** | 2,94 s | **5,82 s** | 874 Ko (847 sur téléphone) |
| `fc29181` | 20/11 | 2,83 s | 9,10 s | 8,41 s | 3,14 s | 5,96 s | 876 Ko (848) |
| `483ee88` | 20/11 | 2,69 s | 9,08 s | 8,41 s | 3,24 s | 5,84 s | 881 Ko (849) |
| `29eaa64` | 24/11 | 2,56 s | 9,18 s | 8,37 s | 3,07 s | 6,10 s | 882 Ko (849) |
| `b8f5db6` | 26/11 | 2,79 s | 9,08 s | 8,44 s | 3,12 s | 5,96 s | 909 Ko (886) |
| `270c8a4` | 4/12 | 3,16 s | 9,61 s | 9,49 s | 3,33 s | 6,28 s | 960 Ko (941) |

Lecture :

- **Un palier net, le 20/11 au matin** [V] (la mesure entrelacée du § 1 bis en montre un second, plus petit, le 4/12) : + 0,84 s sur ordinateur, + 0,89 s sur téléphone ralenti, + 0,78 s en rendu simplifié, entre deux mesures faites à 90 secondes d'écart. Le montage ne bouge pas (3,04 → 2,94 s) : tout le palier est dans « montage → image », donc dans la scène 3D et non dans le poids de la page. Trois commits séparent ces deux mesures ; un seul touche la scène, `9e046de`. Il ne change qu'une ligne de `Viewer.tsx` : `createStudioEnvironment(512, 'metal')` devient `createStudioEnvironment(1024, 'metal')` ; il réécrit aussi le dessin du studio (`studioEnvironment.ts`) et polit les métaux (`metals.ts`).
- **Avant et après ce palier, les écarts sont de l'ordre de la dérive** [V] : 0,1 à 0,3 s d'un commit au suivant, dans les deux sens. La dernière ligne (4/12) a été mesurée au moment le plus lent de la soirée : la même mesure refaite à 23 h 35 donne 2,83 / 8,76 / 8,32 s. Cette série ne permet donc pas de chiffrer ce que le rendu revu du 30/11 et la bibliothèque du 4/12 ont ajouté : c'est l'objet du § 1 bis.
- **Le 15/11 d'alors et le 15/11 d'aujourd'hui** [V] : ce même commit avait donné 2,24 / 6,46 / 6,70 s le 15/11. L'écart de 2,0 s annoncé le 1/12 sur téléphone ralenti (6,5 s le 15/11, 8,5 s pour le code du 26/11 mesuré le 1/12) comparait deux jours de mesure : mesurés ensemble le 5/12, les deux codes sont à 1,5 s l'un de l'autre (0,8 s en mesure entrelacée le 6/12, § 1 bis).
- **Poids** [V] : + 132 Ko du 15/11 au 4/12 sur ordinateur. Par poste : JavaScript 520 → 550 Ko, feuilles de style 8 → 23 Ko, polices 128 → 150 Ko (Bodoni Moda, commit `945f41c` du 20/11), autres 28 → 93 Ko (image fixe, logo, préchargements) ; le modèle 3D n'a pas changé (136 Ko). À 1,6 Mbit/s, 100 Ko coûtent une demi-seconde.

## 1 bis. Les mêmes versions mesurées ensemble (6/12)

La série du § 1 passe les commits l'un après l'autre : la dérive de la machine s'y mêle aux écarts. Elle a été refaite le 6/12 en **mesure entrelacée** : une passe des trois scénarios par version, puis la version suivante, l'ordre inversé un tour sur deux, six tours ; un navigateur neuf à chaque passe. Données : `2026-12-06_entrelace.json`.

**Série 1** (2 h 11 à 2 h 30 ; médiane et étendue des six tours) :

| Version | Ordinateur | Téléphone ralenti | Rendu simplifié | Montage (téléphone) | Montage → image (ordinateur ; téléphone) | Transféré |
|---|---|---|---|---|---|---|
| `2c52d05`, 15/11 | 2,13 s (2,06 à 2,29) | 7,77 s (7,63 à 8,18) | 7,28 s (6,96 à 7,47) | 2,87 s | 1,86 s ; 4,93 s | 828 Ko |
| `754ffab`, 17/11 | 2,13 s (1,98 à 2,33) | 7,79 s (7,61 à 8,23) | 7,32 s (7,02 à 7,33) | 2,91 s | 1,87 s ; 4,86 s | 832 Ko |
| `9e046de`, 20/11 | 2,52 s (2,40 à 2,77) | 8,46 s (8,09 à 9,16) | 8,05 s (7,85 à 8,52) | 2,97 s | 2,28 s ; 5,53 s | 874 Ko (847 sur téléphone) |
| `b8f5db6`, 26/11 | 2,59 s (2,43 à 2,73) | 8,57 s (8,48 à 8,84) | 8,08 s (7,90 à 8,36) | 3,20 s | 2,34 s ; 5,39 s | 909 Ko (886) |
| `270c8a4`, 4/12 | 2,96 s (2,89 à 3,17) | 9,14 s (8,88 à 9,67) | 8,60 s (8,39 à 9,30) | 3,31 s | 2,67 s ; 5,87 s | 961 Ko (941) |
| `ee8a3a0`, 6/12 (texture à 512 px, image fixe avec la page) | 2,48 s (2,37 à 2,74) | 8,59 s (8,39 à 9,02) | 7,94 s (7,69 à 8,25) | 3,51 s | 2,21 s ; 5,03 s | 963 Ko (943) |

**Série 2** (2 h 32 à 2 h 42), pour séparer le rendu revu du 30/11 de la bibliothèque d'éléments du 4/12 :

| Version | Ordinateur | Téléphone ralenti | Rendu simplifié | Montage → image (ordinateur ; téléphone) |
|---|---|---|---|---|
| `b8f5db6`, 26/11 | 2,57 s (2,40 à 2,77) | 8,75 s (8,26 à 8,88) | 8,23 s (7,97 à 8,34) | 2,30 s ; 5,51 s |
| `06598f2`, 1/12 (rendu revu du 30/11) | 2,70 s (2,49 à 2,74) | 8,93 s (8,73 à 9,36) | 8,35 s (8,02 à 8,79) | 2,40 s ; 5,71 s |
| `270c8a4`, 4/12 (bibliothèque d'éléments) | 3,02 s (2,81 à 3,11) | 9,06 s (8,73 à 9,51) | 8,55 s (8,30 à 8,63) | 2,73 s ; 5,78 s |

**Série 3** (3 h 55 à 4 h 08), avant et après la correction de la première image 3D (§ 7) :

| Version | Ordinateur | Téléphone ralenti | Rendu simplifié | Montage → image (ordinateur ; téléphone) |
|---|---|---|---|---|
| `06598f2`, 1/12 | 2,78 s (2,53 à 2,88) | 9,17 s (8,63 à 9,75) | 8,50 s (8,30 à 9,01) | 2,48 s ; 5,93 s |
| `270c8a4`, 4/12 | 3,13 s (2,80 à 3,33) | 9,15 s (8,84 à 10,05) | 8,71 s (8,32 à 9,46) | 2,83 s ; 5,82 s |
| `ee8a3a0`, 6/12 au matin | 2,54 s (2,36 à 2,75) | 8,55 s (8,02 à 8,96) | 8,03 s (7,57 à 8,56) | 2,23 s ; 5,04 s |
| `77eea6b`, 6/12 au soir (première image corrigée) | 2,26 s (2,11 à 2,59) | 8,24 s (7,98 à 8,43) | 8,04 s (7,51 à 8,24) | 1,94 s ; 4,79 s |

**Série 4** (4 h 10 à 4 h 16), le code du 15/11 et le code corrigé :

| Version | Ordinateur | Téléphone ralenti | Rendu simplifié | Montage (ordinateur ; téléphone) | Montage → image (ordinateur ; téléphone ; simplifié) | Première peinture de la page (téléphone) | Transféré |
|---|---|---|---|---|---|---|---|
| `2c52d05`, 15/11 | 2,05 s (1,90 à 2,12) | 7,67 s (7,53 à 7,74) | 7,12 s (6,82 à 7,50) | 0,23 s ; 2,84 s | 1,82 s ; 4,83 s ; 4,29 s | 0,71 s | 828 Ko |
| `77eea6b`, 6/12 au soir | 2,10 s (2,07 à 2,25) | 7,99 s (7,85 à 8,05) | 7,80 s (7,46 à 7,89) | 0,28 s ; 3,47 s | 1,82 s ; 4,53 s ; 4,24 s | 1,00 s | 963 Ko (943 sur téléphone) |

Lecture :

- **Du 15/11 au 4/12, mesurés ensemble : + 0,8 s sur ordinateur, + 1,4 s sur téléphone ralenti** [V], et non 2 s : le reste de l'écart annoncé le 1/12 était la dérive de la machine d'un jour à l'autre.
- **Premier palier, le 20/11** [V] : + 0,4 s sur ordinateur, + 0,7 s sur téléphone ralenti, entièrement dans « montage → image » : la texture du métal à 1024 px (§ 2). La série du § 1 le donnait plus haut (+ 0,84 s), dérive comprise.
- **Du 20 au 26/11** : + 0,1 s, avec 35 Ko de plus à télécharger ; dans le bruit [V].
- **Rendu revu du 30/11** : + 0,1 à + 0,2 s [V], comme mesuré le 1/12.
- **Second palier, la fusion du 4/12** [V] : + 0,3 s sur ordinateur (étendues sans recouvrement : 2,49 à 2,74 s contre 2,81 à 3,11 s), + 0,1 à + 0,2 s sur téléphone, dans le bruit. Ce que cette fusion a changé dans le démarrage de la scène est au § 7 : elle dessinait sa première image deux fois, la première fausse.
- **Correction du 5/12 (`270c8a4` → `ee8a3a0`)** [V] : − 0,48 s sur ordinateur, − 0,55 s sur téléphone ralenti, − 0,66 s en rendu simplifié ; la campagne en alternance du § 3 donnait − 0,49, − 0,35 et − 0,27 s. Sur une connexion lente, l'afficheur 3D se monte 0,2 s plus tard (3,31 → 3,51 s : l'image fixe passe maintenant avant une partie du JavaScript) et « montage → image » baisse de 0,84 s.
- **Ce qui reste par rapport au 15/11, avant la correction du § 7** : + 0,35 s sur ordinateur, + 0,8 s sur téléphone ralenti, dont + 0,64 s de montage : le poids de la page (828 → 943 Ko à 1,6 Mbit/s) [V pour les chiffres, I pour l'attribution].
- **Correction de la première image 3D (`ee8a3a0` → `77eea6b`, série 3)** [V] : − 0,29 s sur ordinateur, − 0,30 s sur téléphone ralenti, entièrement dans « montage → image » (2,23 → 1,94 s ; 5,04 → 4,79 s) ; aucun écart en rendu simplifié (8,03 → 8,04 s), où l'image redessinée coûtait peu [I].
- **Bilan par rapport au 15/11 (série 4)** [V] : sur ordinateur, + 0,04 s (2,05 → 2,10 s, étendues qui se recouvrent) : la première image 3D est revenue au niveau du 15/11, et « montage → image » est le même (1,82 s) alors que le rendu s'est enrichi (studio, pierre centrale à quatre rebonds, lumière au sol, ombre). Sur téléphone ralenti, + 0,32 s en rendu complet et + 0,68 s en rendu simplifié. L'afficheur s'y monte 0,63 s plus tard (2,84 → 3,47 s), puis il va 0,30 s plus vite qu'au 15/11 jusqu'à son image en rendu complet (4,83 → 4,53 s) et aussi vite en rendu simplifié : **tout ce qui reste est avant le montage**, c'est-à-dire le poids de la page (115 Ko de plus à 1,6 Mbit/s, soit 0,6 s [I]). La première peinture de la page y recule de 0,3 s (0,71 → 1,00 s) pour la même raison [I].
- Précision : la médiane de six tours se lit à ± 0,15 s sur ordinateur et ± 0,25 s sur téléphone ralenti.

## 2. La texture d'éclairage du métal

Le métal reflète un « studio » dessiné par le code (`studioEnvironment.ts`). three.js en tire une pyramide de textures floutées (PMREM), une fois, au chargement : c'est ce calcul que la taille de la texture commande.

**Essai entrelacé sur le code du 4/12** (tailles « métal, pavé, pierre centrale » ; médianes ; données : `2026-12-05_studio.json`) :

| Tailles | Ordinateur (5 passes) | Téléphone ralenti (4 passes) |
|---|---|---|
| 1024, 512, 1024 (code du 4/12) | 3,03 s | 9,35 s |
| **512, 512, 1024 (retenu)** | **2,54 s** | **8,98 s** |
| 512, 512, 512 | 2,49 s | non mesuré |
| 256 partout | 2,40 s | 8,34 s (256, 512, 1024) |
| 1024, 512, 512 | 3,09 s | non mesuré |

- Le métal à 512 px rend 0,49 s sur ordinateur et 0,38 s sur téléphone ralenti [V]. La phase touchée est celle où la scène prépare ses textures : 2,12 → 1,61 s sur ordinateur.
- La texture de la pierre centrale ne compte pas (3,03 et 3,09 s) [V] : le matériau des pierres la lit telle quelle, sans calcul de flou (lecture du code).
- 256 px rendrait encore 0,15 s sur ordinateur et 0,64 s sur téléphone ralenti, mais l'image change (voir ci-dessous) : non retenu.

**L'image ne change pas** [V]. Cinq captures de la scène (ordinateur, 2040 × 1526 px ; les trois bagues, cinq métaux), comparées valeur par valeur à la capture en 1024 px :

| Comparaison | Rapport signal sur bruit | Écart maximal | Valeurs qui diffèrent de plus de 2 crans |
|---|---|---|---|
| Deux rendus de la même taille | identiques | 0 | 0 |
| 1024 px contre 512 px | 55,7 à 59,6 dB | 19 à 22 sur 255 | 0,2 à 0,45 %, au bord des reflets |
| 1024 px contre 256 px (non retenu) | 49,5 à 52,7 dB | 35 à 37 sur 255 | 0,7 à 1,1 % |

Raison [V, calcul] : avec une rugosité de 0,08, le métal lit la pyramide entre ses niveaux de 128 et de 64 px par face. La texture de 1024 px ajoutait un niveau de 256 px par face que le métal ne lit pas ; celle de 512 px donne les mêmes niveaux utiles. Mémoire graphique : environ 7,7 Mo de moins (texture de départ 4 → 1 Mo, pyramide 6,3 → 1,6 Mo) [calcul].

**Trace du navigateur** (ordinateur, code du 4/12, chargement de 2,89 s) [V] : le fil principal de la page attend le processus graphique pendant 1,80 s (`CommandBufferProxyImpl::WaitForGetOffset`), et ce processus est occupé 1,77 s à exécuter les commandes de dessin. Près des deux tiers du chargement mesuré sont donc le rendu logiciel lui-même. Conséquence [I] : sur un appareil qui a une carte graphique, ce calcul prend quelques centièmes de seconde, et le gain en temps y sera faible ; restent le gain de mémoire et une texture quatre fois plus petite à dessiner en JavaScript (125 → 91 ms sur ordinateur, environ 0,36 s sur téléphone ralenti dans les deux cas).

**Portée** : `Viewer.tsx` seulement (les trois bagues et la bague assemblée, qui partagent ce composant). Les versions A et B de l'accueil (`RingStage.tsx`) gardent 1024 px : non mesurées, à reprendre si l'une d'elles est retenue.

## 3. Avant et après, campagnes en alternance

Quatre campagnes à la suite le 5/12 de 23 h 35 à 23 h 41 : ancien code (`270c8a4`), nouveau code, ancien, nouveau ; 6 passes par scénario et par code. Données : `2026-12-05_alternance.json` ; campagne de référence du jour : `2026-12-05_measure.json`.

| Première image 3D (médiane, étendue) | Ancien code | Nouveau code | Écart |
|---|---|---|---|
| Ordinateur | 2,83 s (2,72 à 2,88) | **2,35 s** (2,32 à 2,46) | − 0,49 s |
| Téléphone ralenti | 8,76 s (8,65 à 8,99) | **8,41 s** (8,28 à 8,58) | − 0,35 s |
| Téléphone ralenti, rendu simplifié | 8,32 s (8,28 à 8,52) | **8,05 s** (7,69 à 8,13) | − 0,27 s |

- Les étendues ne se recouvrent pas : l'écart n'est pas du bruit [V].
- « Montage → image » : − 0,48 s, − 0,57 s, − 0,57 s. Sur téléphone, le montage arrive 0,2 à 0,3 s plus tard qu'avant : l'image fixe (33 Ko) est maintenant téléchargée avant le JavaScript du site, et non plus en même temps que le modèle 3D [I]. Le gain net reste de 0,35 s.
- Volume transféré : + 1 Ko (961 → 962 Ko sur ordinateur, 941 → 942 Ko sur téléphone) : le script de la page.
- Images par seconde, sans changement notable : 4,8 → 5,0 sur ordinateur, 3,9 → 3,9 sur téléphone, 23,8 → 22,1 en rendu simplifié (rendu logiciel).

## 4. L'image fixe dès l'ouverture de la page

**Le problème** [V]. Les pages du configurateur sont écrites à la construction du site : le serveur ne voit pas les paramètres de l'adresse (`?metal=…`), donc pas le métal à montrer. L'image fixe attendait pour cela le JavaScript du site : 0,35 s sur ordinateur, 4,2 s sur un téléphone ralenti.

**Deux mécanismes** (`src/lib/configurator/earlyPoster.ts`), qui choisissent la même image que le configurateur (`posterPath`) :

1. **Un script dans la page.** La page servie contient la balise de l'image, sans adresse, suivie de quelques lignes de script (moins de 900 caractères) qui lisent les paramètres de l'adresse et donnent à la balise l'image du métal demandé. Il s'exécute pendant la lecture du HTML, avant le JavaScript du site ; le navigateur le fait attendre la feuille de style. Il ne lit que l'adresse, n'écrit rien (ni cookie ni stockage) et n'appelle aucun autre domaine.
2. **Un en-tête de préchargement.** La réponse du serveur porte `Link: <image>; rel=preload; as=image; fetchpriority=high` : le navigateur demande l'image en même temps que la feuille de style, sans attendre le script. Ce sont 72 règles de `next.config.ts` (pour chaque adresse du configurateur, une par métal et une pour le métal par défaut), que le routeur applique d'après les paramètres, sans exécuter de code, par les mêmes comparaisons que le script : un métal absent, vide ou inconnu donne l'image du métal par défaut ; une autre composition, aucun en-tête. L'adresse de l'image est écrite en toutes lettres dans chaque règle : rien n'est recopié depuis l'adresse de la page (voir « Site en ligne »).

Aucune image pour une autre composition ou une autre pierre que celles par défaut : il n'en existe pas, la balise reste sans adresse et cachée. Les demandes d'arrière-plan du routeur de Next (liens préparés, navigation interne) ne reçoivent pas l'en-tête : aucun navigateur ne précharge l'image d'une page que le visiteur n'a pas ouverte.

**Mesure, serveur local** (5 passes par adresse, adresse nue et `?metal=rose-gold-18k` ; données : `2026-12-05_image-fixe.json`) :

| Instant où la bague est peinte | Avant | Script seul | Script et en-tête (retenu) |
|---|---|---|---|
| Ordinateur | 0,29 à 0,40 s | 0,12 à 0,18 s | 0,13 à 0,29 s, avec la première image de la page |
| Téléphone ralenti : étendue | 4,07 à 4,31 s | 1,75 à 2,31 s | 1,03 à 1,60 s |
| Téléphone ralenti : moyenne | **4,17 s** | 1,85 s | **1,30 s** |
| Téléphone ralenti : première image de la page (moyenne) | 1,06 s | 1,02 s | 1,24 s |
| Image demandée | 1 fois | 1 fois | 1 fois |

- **Compromis de l'en-tête** [V] : une fois sur deux, sur le téléphone ralenti, la première image de la page arrive plus tard (vers 1,3 à 1,6 s au lieu de 0,95 s) et montre alors la bague d'emblée ; en moyenne, la première image recule de 0,2 s et la bague avance de 0,55 s par rapport au script seul. Ici le serveur parle HTTP/1.1 et le ralentissement partage le débit à parts égales entre les fichiers en cours : l'image concurrence la feuille de style. En production (HTTP/2), le navigateur classe la feuille de style avant l'image [I] ; mesure sur le site en ligne ci-dessous.
- **Jamais un autre métal que celui du lien** [V] : le choix du script est comparé à celui du configurateur sur toutes les combinaisons de paramètres des trois bagues, valeurs inconnues, vides et répétées comprises (`tests/unit/early-poster.test.ts`, 31 tests) ; les règles d'en-tête sont jugées par le routeur de Next lui-même (`matchHas`), sur les mêmes combinaisons et dans les trois langues : pour toute adresse, elles annoncent l'image du configurateur, ou rien quand il n'y en a pas.
- **Écarts connus** [V], pour des adresses que le site n'écrit jamais ; le métal affiché reste toujours celui du site, l'image de l'en-tête est seulement téléchargée pour rien : (1) un paramètre répété (`?metal=a&metal=b`) : le routeur lit le dernier, le site le premier ; (2) sur Vercel seulement, un métal écrit dans une autre casse (`?metal=ROSE-GOLD-14K`) : le routeur de Vercel le reconnaît, le site non (il montre le métal par défaut).

**Site en ligne, avant la mise à jour** (https://jr-diamond.vercel.app, HTTP/2, depuis la machine de mesure, 6 passes par adresse, le 5/12) : bague peinte à 0,72 à 0,75 s sur ordinateur (première image de la page à 0,58 s, 3D prête à 3,3 s) ; sur le téléphone ralenti, **bague peinte à 4,5 à 4,6 s**, première image de la page à 1,9 s, 3D prête à 9,0 à 9,2 s. La mesure refaite après la mise à jour est plus bas (« Site en ligne, après la mise à jour »).

**Site en ligne, contrôle des règles d'en-tête** (6/12, premier déploiement, commit `3ec8d0d`) [V]. 114 adresses demandées au site, pour les trois bagues et les trois langues, et comparées à ce que le routeur de Next décide pour les mêmes règles :

- 105 conformes : adresse nue, chaque métal, liens de partage complets, paramètres sans rapport, autre composition (aucun en-tête), demandes d'arrière-plan du routeur (aucun en-tête). L'en-tête suit les paramètres d'une requête à l'autre : il n'est pas gardé en cache avec la page.
- 3 écarts du paramètre répété, déjà connus.
- **6 écarts propres à Vercel**, de deux sortes. (1) Vercel compare les valeurs sans distinguer majuscules et minuscules. La première version des règles recopiait dans l'en-tête le métal lu dans l'adresse : `?metal=ROSE-GOLD-14K` faisait donc annoncer `…-ROSE-GOLD-14K.webp`, **une image qui n'existe pas** (réponse 404 de 16 Ko), alors que le site ignore cette valeur et montre le métal par défaut. (2) Un paramètre vide (`?metal=`) compte comme présent sur Vercel : aucun en-tête, sans conséquence.
- Vu au passage : Vercel compare aussi le chemin sans distinguer la casse ; `/FR/Configurateur/ring-001` répond 404 et porte pourtant l'en-tête. Sans conséquence utile (adresse tapée à la main, image téléchargée pour rien) ; `next.config.ts` ne permet pas de l'empêcher.

**Correction** (le 6/12, avant tout autre travail) : les règles sont réécrites. Chacune porte l'adresse de son image en toutes lettres ; rien n'est recopié depuis l'adresse de la page, donc aucune règle ne peut annoncer un fichier absent (test unitaire : chaque image annoncée existe dans `public/`). Au passage, les règles font maintenant les mêmes comparaisons que le script : un métal inconnu ou vide reçoit l'image du métal par défaut. Leçon : le routeur de Vercel n'est pas celui de Next ; ces règles se contrôlent sur le site en ligne, pas seulement en local.

**Site en ligne, après la mise à jour** (6/12, commit `ee8a3a0` : règles corrigées ; mêmes adresses, même machine de mesure, 6 passes par adresse, médianes ; données : `2026-12-05_image-fixe.json`) [V] :

| Site en ligne | Avant (5/12) | Après (6/12) |
|---|---|---|
| Ordinateur : première image de la page | 0,58 s | 0,51 à 0,57 s |
| Ordinateur : bague peinte | 0,72 à 0,75 s | 0,51 à 0,57 s, avec la première image de la page |
| Téléphone ralenti : première image de la page | 1,86 à 1,88 s | 1,84 à 1,86 s |
| Téléphone ralenti : bague peinte | **4,49 à 4,58 s** | **2,34 à 2,41 s** |
| Image de la bague : demandée à (téléphone ralenti) | 3,7 à 3,8 s, par le JavaScript | 0,48 s, par l'en-tête |
| Image demandée | 1 fois | 1 fois |
| 3D prête : ordinateur | 3,34 à 3,35 s | 2,88 à 2,90 s |
| 3D prête : téléphone ralenti | 9,04 à 9,17 s | 8,64 à 8,73 s |

- **La bague est visible 2,1 à 2,2 s plus tôt sur le téléphone ralenti**, et la première image de la page ne recule pas : en HTTP/2 la feuille de style arrive au même instant qu'avant (1,15 s). Le compromis mesuré sur le serveur local (première image retardée de 0,2 s) ne se retrouve pas en ligne.
- L'image est demandée dès 0,48 s mais n'est complète qu'à 2,4 s : à 1,6 Mbit/s, elle partage la ligne avec la feuille de style, les polices préchargées (150 Ko) et le JavaScript [I]. Alléger les polices avancerait encore la bague (§ 6).
- 3D prête : 0,45 s plus tôt sur ordinateur, 0,4 s sur le téléphone ralenti. Les deux séries sont à 2 h 20 d'écart sur une machine qui dérive : ordre de grandeur seulement, cohérent avec la mesure en alternance du § 3.
- **Règles d'en-tête** (122 adresses) : 114 conformes à ce que décide le routeur de Next ; 4 écarts du paramètre répété, connus ; 4 écarts de casse propres à Vercel (`?metal=ROSE-GOLD-14K` annonce l'image de l'or rose, qui existe, alors que le site montre le métal par défaut : un téléchargement pour rien ; `?composition=SOLITAIRE` ne reçoit pas d'en-tête, l'image vient alors du script). **Aucune image annoncée n'est absente.**
- **Dans un navigateur** (ordinateur et téléphone, sept adresses, sans puis avec le JavaScript du site : 28 contrôles, aucun échec) : image du bon métal avant le JavaScript du site ; une seule requête d'image ; aucune image pour une autre composition ; aucune erreur ; aucune requête vers un autre domaine ; aucun cookie.

**Tests** : `tests/e2e/early-poster.spec.ts` (Chromium ordinateur et mobile, WebKit iPhone et iPad, Firefox) : en-tête servi ou non selon l'adresse ; image demandée sans attendre la feuille de style, puis utilisée par la page sans seconde requête ; image du bon métal avant le JavaScript du site (scripts du site bloqués) ; avec le JavaScript, une seule écriture de l'adresse de l'image, une seule requête, aucune erreur ; autre composition : aucune image ; arrivée par un lien interne. Les pages de la bague assemblée (`LibraryConfigurator.tsx`) gardent leur image demandée par le JavaScript : elles peuvent reprendre `earlyPosterScript` quand l'interrupteur sera ouvert.

**Confidentialité** : rien de nouveau n'est recueilli ni transmis. Le script lit l'adresse de la page dans le navigateur ; l'image vient du même hébergement que la page. `tests/e2e/legal.spec.ts` (aucune requête vers un autre domaine, aucun cookie) reste vert.

## 5. Images fixes : gardées telles quelles

La règle du projet demande de refaire les images fixes après un changement d'éclairage. Elles ont été refaites le 5/12 sur le nouveau code (`npm run render:posters`) puis comparées aux 21 images versionnées : **42,2 à 43,0 dB**, comme le 1/12 avant tout changement (42 à 43 dB). L'écart vient de la machine qui a rendu les images du dépôt le 30/11, pas du changement : celui-ci, mesuré à part sur des captures sans compression, est bien plus faible (56 à 60 dB). Les images versionnées sont donc gardées [V] ; celles de la bague assemblée, faites le 4/12, sont dans le même cas et ne sont pas refaites non plus.

## 6. Pistes non traitées

- **Polices** [V] : 153 Ko en cinq fichiers, préchargés sur chaque page : Bodoni Moda italique 54 Ko, Bodoni Moda droit 46 Ko, Jost 27 Ko, Frank Ruhl Libre 19 Ko, Assistant 7 Ko. Les trois langues partagent la même page-cadre (`[locale]/layout.tsx`) : chaque page précharge les polices de toutes les écritures. Relevé du 6/12 sur le site en ligne (polices téléchargées, puis faces réellement utilisées d'après `document.fonts`) :
  - page en français (configurateur, accueil) : les deux polices de l'hébreu sont téléchargées et ne servent pas (26 Ko) ;
  - page en hébreu (configurateur) : Jost et Bodoni Moda italique sont téléchargées et ne servent pas (80 Ko), et deux fichiers nécessaires arrivent tard parce qu'ils ne sont pas préchargés (les lettres latines de Frank Ruhl Libre et d'Assistant, 66 Ko) : 219 Ko de polices en tout.
  - Gain possible en préchargeant sur chaque page les seules polices de sa langue : 26 Ko en français et en anglais, 80 Ko en hébreu (0,1 et 0,4 s à 1,6 Mbit/s [I, calcul]), et en hébreu un texte qui prend sa police plus tôt. Demande une décision, parce que le travail touche la structure des pages : un cadre par écriture, ou des polices servies par le site avec un préchargement choisi selon la langue.
- **Versions A et B de l'accueil** : même texture de 1024 px dans `RingStage.tsx` (voir § 2).
- **Dessin du studio en JavaScript** : 0,09 s sur ordinateur, 0,36 s sur téléphone ralenti, avant que la scène ne démarre. Il pourrait être calculé une fois et servi en image [I] ; gain modeste, non chiffré sur appareil réel.
- **Écrire l'image dans la page servie** (sans script) demanderait une page par métal ou un rendu à la demande : écarté, les pages resteraient moins bien mises en cache pour un gain de 0,3 s au plus sur le script et l'en-tête [I].

## 7. La première image 3D : fausse depuis le 4/12, corrigée le 6/12

**Constat** [V]. En cherchant le second palier du § 1 bis, le démarrage de la scène a été relevé image par image (dessins vers l'écran et vers les textures, programmes compilés), puis l'écran a été enregistré (`Page.startScreencast` : les images réellement présentées).

- **Depuis la fusion du 4/12 (`270c8a4`), et sur le site en ligne jusqu'au 6/12**, la 3D s'ouvrait sur une image fausse : **la bague en métal blanc, quel que soit le métal choisi, posée sur un grand carré blanc opaque** ; l'image juste (métal dans sa couleur, ombre au sol) venait à l'image suivante. En rendu logiciel, l'image fausse restait une demi-seconde à l'écran (de 2,11 à 2,63 s après l'ouverture de la page).
- **Sur le site en ligne** (`ee8a3a0`, avant la correction) : le test décrit plus bas échoue 6 fois sur 6 (trois cas, ordinateur et téléphone) ; 67 à 76 % des pixels du canevas changent après la première image.
- **Cause** (lecture du code, confirmée par le relevé) : la couleur du métal (`Viewer.tsx`) et les ressources de l'ombre de contact (`ContactShadow.tsx`, écrit le 3/12 à la place du composant de drei, qui laissait fuir la mémoire) étaient posées par des effets ordinaires de React, qui passent après le dessin quand le fil principal est occupé. Depuis le 4/12, la bague est montée par un changement d'état (la liste des pièces chargées) : la première image était dessinée avant ces effets. Le plan de l'ombre portait alors le matériau par défaut de three.js, blanc et opaque (un programme de dessin compilé pour cette seule image), et le métal n'avait pas sa couleur ; l'ombre n'était calculée qu'à l'image suivante.
- **Avant le 4/12** (code du 1/12) : la couleur du métal dépendait déjà d'un effet ordinaire, mais il passait avant la première image dans les passes ordinaires (test : 6 sur 6) ; la bague en métal blanc n'a été vue qu'une fois, pendant un enregistrement d'écran, et sans carré blanc (l'ombre de drei était prête dès la première image).

**Ce que cela coûtait** [V] (ordinateur, navigateur neuf à chaque passe, médianes ; les deux séries sont à quelques minutes d'écart) :

| Démarrage de la scène | Code du 1/12 | Code du 4/12 | `ee8a3a0` (en ligne le 6/12) | Corrigé |
|---|---|---|---|---|
| Première image lourde | 1,63 s : image juste, ombre comprise (12 programmes) | 1,52 s : image fausse (9 programmes) | 1,04 s : image fausse (9 programmes) | 1,17 s : image juste, ombre comprise (12 programmes) |
| Deuxième image, avant que la scène se dise prête | 0,23 s : la même image, redessinée | 0,44 s : ombre calculée (4 programmes), image juste | 0,43 s : de même | aucune |
| Scène prête (série du 1/12, du 4/12 et de `ee8a3a0`, 6 passes) | 2,96 s | 3,06 s | 2,67 s | |
| Scène prête (série du 1/12, du 4/12 et du code corrigé, 4 passes) | 3,06 s | 2,88 s | | **2,25 s** |

- Dans ces relevés, le code du 4/12 n'est pas plus lent que celui du 1/12 de plus de 0,1 s : l'image fausse est plus courte à dessiner, la seconde plus longue. Le second palier du § 1 bis (+ 0,3 s avec le script de mesure, qui n'observe pas la scène image par image) n'est donc pas expliqué en entier par ce défaut [I].
- La scène se disait prête deux images d'animation après ses effets : dans le code du 1/12, après un second dessin de la même image (0,23 s en rendu logiciel) ; depuis le 4/12, après l'image juste.

**Correction** (6/12) [V] :

- `Viewer.tsx` et `ContactShadow.tsx` : la couleur du métal, les ressources de l'ombre et la demande de recalcul de l'ombre sont posées par des effets de mise en page, qui passent toujours avant le dessin. La première image dessinée est la bonne ; le programme de dessin du matériau par défaut n'est plus compilé (12 programmes au lieu de 13).
- La scène se déclare prête à l'image d'animation qui suit le premier dessin de la bague, compté depuis le dessin lui-même et non depuis un effet : l'instant ne dépend plus de l'ordre des effets, et aucun second dessin ne le précède.
- La libération des ressources de l'ombre au démontage (fuite de mémoire corrigée le 3/12) est inchangée : le test « rien ne fuit » de la bague assemblée reste vert.

**Gain mesuré avec le script de la campagne** [V] (série 3 du § 1 bis, six tours entrelacés) : première image 3D à 2,26 s au lieu de 2,54 s sur ordinateur, à 8,24 s au lieu de 8,55 s sur téléphone ralenti ; aucun écart en rendu simplifié. Par rapport au code du 4/12 (3,13 s et 9,15 s dans la même série), les deux corrections des 5 et 6/12 font gagner 0,9 s.

**Site en ligne, après le déploiement de `77eea6b`** [V] : le test décrit plus bas, joué contre https://jr-diamond.vercel.app, passe 6 fois sur 6 (il échouait 6 fois sur 6 avant). Les neuf tâches de l'intégration continue sont vertes sur ce commit.

**Écran, après correction** [V] : l'image fixe cède la place à la bague dans son métal, avec son ombre (à 2,23 s dans l'enregistrement), sans image intermédiaire.

**Test** : « la première image 3D est déjà la bonne » (`tests/e2e/configurator.spec.ts` : or rose 18 carats, solitaire cœur, rendu simplifié ; `tests/e2e/library.spec.ts` : bague assemblée ; outil commun `tests/e2e/first-frame.ts`). Le canevas est relevé à la fin de la première image d'animation qui dessine à l'écran, puis comparé à l'image au repos : moins de 0,2 % des pixels peuvent changer. Sur le code du 4/12, le test échoue 5 fois sur 6 (67 à 76 % des pixels changent) ; sur le code corrigé, il passe sous Chromium (ordinateur, mobile) et WebKit (iPhone, iPad).

**Règle** : dans la scène 3D, tout ce que la première image doit montrer (couleur, matériau, ombre) se pose dans le rendu ou dans un effet de mise en page, jamais dans un effet ordinaire.

## Fichiers

- `2026-12-05_par-commit.json` : dix commits, trois scénarios, passes et volumes par poste.
- `2026-12-06_entrelace.json` : les quatre mesures entrelacées du 6/12 (§ 1 bis), passes une à une.
- `2026-12-05_studio.json` : essai des tailles de texture.
- `2026-12-05_alternance.json` : campagnes en alternance, passes une à une.
- `2026-12-05_measure.json` : campagne de référence du 5/12 sur le nouveau code.
- `2026-12-05_image-fixe.json` : instant où l'image fixe est peinte, trois variantes en local, site en ligne avant (5/12) et après la mise à jour (6/12).
