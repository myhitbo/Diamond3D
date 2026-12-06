# Chargement du configurateur : ce qui l'a ralenti, ce qui a été repris (5 décembre 2026)

Deux demandes du propriétaire (1/12, « Oui ») : chercher ce qui a coûté « deux secondes » de chargement entre le 15/11 et le 26/11, et faire apparaître l'image fixe de la bague dès l'ouverture de la page.

Repères : [V] vérifié par une mesure ou par la lecture du code ; [I] inféré ; [S] supposé.

## En bref

- **Le ralentissement vient surtout d'une ligne du 20/11** [V] : la texture d'éclairage du métal était passée de 512 à 1024 px de large (commit `9e046de`, « Réalisme de la 3D »). Elle est revenue à 512 px : la première image 3D arrive **0,5 s plus tôt sur ordinateur et 0,35 s plus tôt sur un téléphone ralenti**, et l'image rendue est la même (écart de 22 crans sur 255 au plus, sur 0,2 à 0,45 % des valeurs, invisible à 200 %).
- **Une partie des « deux secondes » venait de la machine de mesure** [V] : le même code du 15/11, remesuré le 5/12, donne 7,6 s sur téléphone ralenti, contre 6,5 s le 15/11. Les chiffres de deux jours différents ne se comparent pas ; ceux d'une même soirée dérivent encore de 10 % en une heure (voir « Méthode »).
- **Le reste est le poids de la page** [I] : 828 Ko le 15/11, 960 Ko le 4/12 (polices, feuille de style, image fixe, code des styles de boutons et de la bibliothèque). Piste non traitée : 150 Ko de polices préchargées sur chaque page, dans les trois écritures.
- **L'image fixe arrive maintenant avec la page** [V] : sur un téléphone ralenti, la bague est visible à **1,3 s en moyenne au lieu de 4,2 s** (serveur local) ; sur ordinateur, avec la première image de la page (0,16 s au lieu de 0,34 s). Elle est toujours dans le métal du lien, et elle n'est demandée qu'une fois.
- Les mesures sont faites sans carte graphique (rendu logiciel) : elles exagèrent le coût du rendu 3D. Sur un vrai téléphone, le gain de la texture se compte en centièmes de seconde [I] ; le gain de l'image fixe, lui, tient au réseau et se retrouve tel quel [I]. **À confirmer sur appareil réel** (`docs/DEVICE_TESTS.md`).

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

- **Un seul palier net, le 20/11 au matin** [V] : + 0,84 s sur ordinateur, + 0,89 s sur téléphone ralenti, + 0,78 s en rendu simplifié, entre deux mesures faites à 90 secondes d'écart. Le montage ne bouge pas (3,04 → 2,94 s) : tout le palier est dans « montage → image », donc dans la scène 3D et non dans le poids de la page. Trois commits séparent ces deux mesures ; un seul touche la scène, `9e046de`. Il ne change qu'une ligne de `Viewer.tsx` : `createStudioEnvironment(512, 'metal')` devient `createStudioEnvironment(1024, 'metal')` ; il réécrit aussi le dessin du studio (`studioEnvironment.ts`) et polit les métaux (`metals.ts`).
- **Avant et après ce palier, les écarts sont de l'ordre de la dérive** [V] : 0,1 à 0,3 s d'un commit au suivant, dans les deux sens. La dernière ligne (4/12) a été mesurée au moment le plus lent de la soirée : la même mesure refaite à 23 h 35 donne 2,83 / 8,76 / 8,32 s. Cette série ne permet donc pas de chiffrer ce que le rendu revu du 30/11 et la bibliothèque du 4/12 ont ajouté ; la mesure du 1/12 (trois builds à la suite) donnait + 0,15 à + 0,55 s pour le rendu revu.
- **Le 15/11 d'alors et le 15/11 d'aujourd'hui** [V] : ce même commit avait donné 2,24 / 6,46 / 6,70 s le 15/11. L'écart de 2,0 s annoncé le 1/12 sur téléphone ralenti (6,5 s le 15/11, 8,5 s pour le code du 26/11 mesuré le 1/12) comparait deux jours de mesure : mesurés ensemble le 5/12, les deux codes sont à 1,5 s l'un de l'autre.
- **Poids** [V] : + 132 Ko du 15/11 au 4/12 sur ordinateur. Par poste : JavaScript 520 → 550 Ko, feuilles de style 8 → 23 Ko, polices 128 → 150 Ko (Bodoni Moda, commit `945f41c` du 20/11), autres 28 → 93 Ko (image fixe, logo, préchargements) ; le modèle 3D n'a pas changé (136 Ko). À 1,6 Mbit/s, 100 Ko coûtent une demi-seconde.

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

**Site en ligne, avant la mise à jour** (https://jr-diamond.vercel.app, HTTP/2, depuis la machine de mesure, 6 passes par adresse, le 5/12) : bague peinte à 0,72 à 0,75 s sur ordinateur (première image de la page à 0,58 s, 3D prête à 3,3 s) ; sur le téléphone ralenti, **bague peinte à 4,5 à 4,6 s**, première image de la page à 1,9 s, 3D prête à 9,0 à 9,2 s. La mesure après la mise à jour est ajoutée plus bas.

**Site en ligne, contrôle des règles d'en-tête** (6/12, premier déploiement, commit `3ec8d0d`) [V]. 114 adresses demandées au site, pour les trois bagues et les trois langues, et comparées à ce que le routeur de Next décide pour les mêmes règles :

- 105 conformes : adresse nue, chaque métal, liens de partage complets, paramètres sans rapport, autre composition (aucun en-tête), demandes d'arrière-plan du routeur (aucun en-tête). L'en-tête suit les paramètres d'une requête à l'autre : il n'est pas gardé en cache avec la page.
- 3 écarts du paramètre répété, déjà connus.
- **6 écarts propres à Vercel**, de deux sortes. (1) Vercel compare les valeurs sans distinguer majuscules et minuscules. La première version des règles recopiait dans l'en-tête le métal lu dans l'adresse : `?metal=ROSE-GOLD-14K` faisait donc annoncer `…-ROSE-GOLD-14K.webp`, **une image qui n'existe pas** (réponse 404 de 16 Ko), alors que le site ignore cette valeur et montre le métal par défaut. (2) Un paramètre vide (`?metal=`) compte comme présent sur Vercel : aucun en-tête, sans conséquence.
- Vu au passage : Vercel compare aussi le chemin sans distinguer la casse ; `/FR/Configurateur/ring-001` répond 404 et porte pourtant l'en-tête. Sans conséquence utile (adresse tapée à la main, image téléchargée pour rien) ; `next.config.ts` ne permet pas de l'empêcher.

**Correction** (le 6/12, avant tout autre travail) : les règles sont réécrites. Chacune porte l'adresse de son image en toutes lettres ; rien n'est recopié depuis l'adresse de la page, donc aucune règle ne peut annoncer un fichier absent (test unitaire : chaque image annoncée existe dans `public/`). Au passage, les règles font maintenant les mêmes comparaisons que le script : un métal inconnu ou vide reçoit l'image du métal par défaut. Leçon : le routeur de Vercel n'est pas celui de Next ; ces règles se contrôlent sur le site en ligne, pas seulement en local.

**Tests** : `tests/e2e/early-poster.spec.ts` (Chromium ordinateur et mobile, WebKit iPhone et iPad, Firefox) : en-tête servi ou non selon l'adresse ; image demandée sans attendre la feuille de style, puis utilisée par la page sans seconde requête ; image du bon métal avant le JavaScript du site (scripts du site bloqués) ; avec le JavaScript, une seule écriture de l'adresse de l'image, une seule requête, aucune erreur ; autre composition : aucune image ; arrivée par un lien interne. Les pages de la bague assemblée (`LibraryConfigurator.tsx`) gardent leur image demandée par le JavaScript : elles peuvent reprendre `earlyPosterScript` quand l'interrupteur sera ouvert.

**Confidentialité** : rien de nouveau n'est recueilli ni transmis. Le script lit l'adresse de la page dans le navigateur ; l'image vient du même hébergement que la page. `tests/e2e/legal.spec.ts` (aucune requête vers un autre domaine, aucun cookie) reste vert.

## 5. Images fixes : gardées telles quelles

La règle du projet demande de refaire les images fixes après un changement d'éclairage. Elles ont été refaites le 5/12 sur le nouveau code (`npm run render:posters`) puis comparées aux 21 images versionnées : **42,2 à 43,0 dB**, comme le 1/12 avant tout changement (42 à 43 dB). L'écart vient de la machine qui a rendu les images du dépôt le 30/11, pas du changement : celui-ci, mesuré à part sur des captures sans compression, est bien plus faible (56 à 60 dB). Les images versionnées sont donc gardées [V] ; celles de la bague assemblée, faites le 4/12, sont dans le même cas et ne sont pas refaites non plus.

## 6. Pistes non traitées

- **Polices** [V] : 150 Ko en cinq fichiers, préchargés sur chaque page : Bodoni Moda (droit et italique), Jost, Frank Ruhl Libre et Assistant. Une page en français précharge les polices de l'hébreu, et l'inverse, parce que les trois langues partagent la même page-cadre (`[locale]/layout.tsx`). Gain possible : 0,3 à 0,4 s sur une connexion lente [I, calcul]. Demande une décision : un cadre par écriture, ou des polices non préchargées (le texte s'affiche d'abord dans une police de remplacement).
- **Versions A et B de l'accueil** : même texture de 1024 px dans `RingStage.tsx` (voir § 2).
- **Dessin du studio en JavaScript** : 0,09 s sur ordinateur, 0,36 s sur téléphone ralenti, avant que la scène ne démarre. Il pourrait être calculé une fois et servi en image [I] ; gain modeste, non chiffré sur appareil réel.
- **Écrire l'image dans la page servie** (sans script) demanderait une page par métal ou un rendu à la demande : écarté, les pages resteraient moins bien mises en cache pour un gain de 0,3 s au plus sur le script et l'en-tête [I].

## Fichiers

- `2026-12-05_par-commit.json` : dix commits, trois scénarios, passes et volumes par poste.
- `2026-12-05_studio.json` : essai des tailles de texture.
- `2026-12-05_alternance.json` : campagnes en alternance, passes une à une.
- `2026-12-05_measure.json` : campagne de référence du 5/12 sur le nouveau code.
- `2026-12-05_image-fixe.json` : instant où l'image fixe est peinte, trois variantes en local, site en ligne.
