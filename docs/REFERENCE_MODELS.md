# Modèles de référence de tiers dans le configurateur

Ajoutés le 6/12/2026 à la demande du propriétaire (« Ajoute tous ces modèles au site déjà existant », puis « dans le configurateur, le site n'est pas encore ouvert au public »). Source : les 164 téléchargements du dossier Drive « Diamond 3D / ajouts-pc » et leur registre `REGISTRE-AJOUTS-PC.csv`.

## Ce que le site en fait

- Chaque modèle a sa page de configurateur (`/fr/configurateur/<id>`, `/en|he/configurator/<id>`), avec le choix du métal (sept métaux), le récapitulatif, le partage et le devis.
- Ils sont rangés par catégorie dans « Bibliothèque de modèles », repliée sous le choix des bagues de l'atelier, sur toutes les pages du configurateur.
- Sous la 3D : « modèle de référence d'un tiers, pas un fichier de fabrication de l'atelier », puis le titre, l'auteur, la licence (lien), la source (lien) et les modifications faites (attribution CC-BY 4.0, section 3(a)).
- La 3D ne montre que la forme, recolorée dans le métal choisi : textures retirées, taille ramenée à une taille réelle plausible par catégorie (bague 23 mm, broche 45 mm, bracelet 70 mm, collier 160 mm, boucle d'oreille 30 mm, pendentif 35 mm). Pas de pierres modélisées (sauf six modèles dont la source nomme un matériau de pierre, rendus comme des diamants), pas de poids, pas d'image fixe, pas de fiche d'aperçu.
- Pas dans le plan du site ni dans `/catalogue/v1.json` ; le site entier reste `noindex`.

## Refaire les fichiers

Extraire les zips du Drive dans un dossier, puis `node scripts/reference/build-reference.mjs <dossier>/ajouts-pc [id…]`. Liste tenue à la main : `src/models/reference/catalog.json` (source, catégorie, taille, noms, crédit, empreinte SHA-256 du fichier source). Le script écrit `public/models/reference/<id>.glb` et `src/models/reference/facts.json`. Métal soudé, normales recalculées, simplifié à 60 000 triangles au plus, positions sur 14 bits, compression meshopt : 89 fichiers, 15 Mo en tout, 280 Ko au plus.

## Points ouverts

- Une trentaine de modèles sont des scans de pièces archéologiques usées (broches romaines de Polden Hill et « trompette », bagues archéologiques, bague en os) : formes cassées ou corrodées, peu flatteuses en or poli. Gardés à la demande « tous ces modèles » ; à retirer d'une ligne du catalogue si le propriétaire le souhaite.
- Les « séries de formes » (Free Game 3D Assets) montrent plusieurs pièces dans un même modèle, parfois sur un présentoir.
- Orientation des scans non retouchée : la vue de départ peut montrer un bijou de profil.
- L'atelier n'a validé aucun de ces modèles (badge « Brouillon »).

## Retenus (89)

| Page | Catégorie | Titre source | Auteur | Licence |
|---|---|---|---|---|
| `ref-cluster-earrings` | Boucles d’oreilles | [boucles-oreilles-grappe](https://zenodo.org/records/21488384) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-ruby-and-pearl-ring` | Bagues | [bague-rubis-et-perles](https://zenodo.org/records/21530877) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-krakow-mayors-ring` | Bagues | [bague-des-maires-de-Cracovie](https://zenodo.org/records/21370193) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-chased-antique-ring` | Bagues | [bague-MT-E-3684](https://zenodo.org/records/21375758) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-temple-ring` | Boucles d’oreilles | [anneau-temporal-cuivre](https://zenodo.org/records/10271717) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-cluster-earring-no-1` | Boucles d’oreilles | [boucle-oreille-grappe-n1](https://zenodo.org/records/10385455) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-uzyce-fibula` | Broches et fibules | [fibule-de-Luzyce](https://zenodo.org/records/21645694) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-victorian-jewellery-set-1895` | Parures | [bijoux-victoriens-1895](https://zenodo.org/records/10264765) | tijerin_art | CC-BY-4.0 |
| `ref-engagement-ring` | Bagues | [bague-fiancailles-diamant](https://mint.gg) | Mint | CC0-1.0 |
| `ref-signet-ring` | Bagues | [chevaliere-or](https://mint.gg) | Mint | CC0-1.0 |
| `ref-hoop-earring` | Boucles d’oreilles | [creole-or](https://mint.gg) | Mint | CC0-1.0 |
| `ref-bangle` | Bracelets | [bracelet-or](https://mint.gg) | Mint | CC0-1.0 |
| `ref-pearl-necklace` | Colliers | [collier-perles](https://mint.gg) | Mint | CC0-1.0 |
| `ref-ring-shapes-set` | Bagues | [accessory-ring-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-pendant-shapes-set` | Pendentifs | [accessory-necklace-pendant-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-ear-clips-and-cuffs` | Boucles d’oreilles | [accessory-ear-clip-cuff-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-choker-shapes-set` | Colliers | [accessory-choker-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-bracelet-shapes-set` | Bracelets | [accessory-bracelet-bangle-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-armlets` | Bracelets | [accessory-armlet-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-anklets` | Bracelets | [accessory-anklet-kit](https://freegameui.net) | Free-Game-3D-Assets | CC0-1.0 |
| `ref-shikilia-milele-ring` | Bagues | [bague-Shikilia-Milele-taille-19](https://commons.wikimedia.org/wiki/File:Shikilia_Milele_ring_size_19.stl) | AdamYawe | CC0-1.0 |
| `ref-roman-dolphin-brooch` | Broches et fibules | [Roman 1st Century Dolphin Style Brooch-z10291868](https://zenodo.org/records/10291868) | chrisbibb | CC-BY-4.0 |
| `ref-roman-fibula-from-castile` | Broches et fibules | [Roman Fibula Castilla-La Mancha Spain-z21529117](https://zenodo.org/records/21529117) | GlobalDigitalHeritage | CC-BY-4.0 |
| `ref-rhynie-brooch` | Broches et fibules | [Rhynie Brooch-z10227623](https://zenodo.org/records/10227623) | rsh537 | CC-BY-4.0 |
| `ref-roman-trumpet-brooch` | Broches et fibules | [Wmid-f6e72d - Roman trumpet brooch-z10262097](https://zenodo.org/records/10262097) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-trumpet-brooch-2` | Broches et fibules | [Wmid-094712 - Roman trumpet brooch-z10422400](https://zenodo.org/records/10422400) | StaffsFLO | CC-BY-4.0 |
| `ref-roman-trumpet-brooch-3` | Broches et fibules | [Wmid-f79ec4 - Roman trumpet brooch-z10362979](https://zenodo.org/records/10362979) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch` | Broches et fibules | [Wmid-4c162a - Polden Hill brooch-z10222334](https://zenodo.org/records/10222334) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-2` | Broches et fibules | [Wmid-09d43b - Polden Hill brooch-z10345640](https://zenodo.org/records/10345640) | StaffsFLO | CC-BY-4.0 |
| `ref-roman-trumpet-brooch-4` | Broches et fibules | [Wmid-0987e1 - Roman trumpet brooch-z10282317](https://zenodo.org/records/10282317) | StaffsFLO | CC-BY-4.0 |
| `ref-roman-headstud-brooch` | Broches et fibules | [Wmid-87fb8a - Headstud style Roman Brooch-z10295427](https://zenodo.org/records/10295427) | PotteriesMuseum | CC-BY-4.0 |
| `ref-aland-brooch` | Broches et fibules | [Brooch - Spänne-z10268977](https://zenodo.org/records/10268977) | alandsmuseum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-3` | Broches et fibules | [Wmid-523c84 - Polden Hill brooch-z10297478](https://zenodo.org/records/10297478) | PotteriesMuseum | CC-BY-4.0 |
| `ref-cruciform-brooch-reconstruction` | Broches et fibules | [Cruciform brooch reconstruction-z10298072](https://zenodo.org/records/10298072) | Andywoodhead | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-4` | Broches et fibules | [Wmid-2be54e - Roman Polden hill brooch-z10347830](https://zenodo.org/records/10347830) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-trumpet-brooch-5` | Broches et fibules | [Wmid-3f9295 - Roman Trumpet brooch-z10385871](https://zenodo.org/records/10385871) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-5` | Broches et fibules | [Wmid-016e43 - Polden Hill brooch-z10242275](https://zenodo.org/records/10242275) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-6` | Broches et fibules | [Wmid-362870 - Polden Hill brooch-z10344056](https://zenodo.org/records/10344056) | StaffsFLO | CC-BY-4.0 |
| `ref-ancient-fibula` | Broches et fibules | [fibula-z10333305](https://zenodo.org/records/10333305) | carolien | CC-BY-4.0 |
| `ref-bird-brooch` | Broches et fibules | [Bird Brooch-z10364273](https://zenodo.org/records/10364273) | edwardcaswell | CC-BY-4.0 |
| `ref-spectacle-brooch` | Broches et fibules | [Spectacle brooch-z18946766](https://zenodo.org/records/18946766) | The Hunt Museum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-7` | Broches et fibules | [Wmid-35b60f - Polden Hill Brooch-z10300141](https://zenodo.org/records/10300141) | StaffsFLO | CC-BY-4.0 |
| `ref-anglo-saxon-brooch` | Broches et fibules | [Anglo-saxon brooch Item_1993-1507-z10336992](https://zenodo.org/records/10336992) | McKie_Foundation | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-8` | Broches et fibules | [Wmid-2c278a - Roman Polden Hill brooch-z10271109](https://zenodo.org/records/10271109) | PotteriesMuseum | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-9` | Broches et fibules | [Wmid-35c8c2 - Polden Hill brooch-z10221922](https://zenodo.org/records/10221922) | StaffsFLO | CC-BY-4.0 |
| `ref-roman-polden-hill-brooch-10` | Broches et fibules | [Wmid-910308 - Polden Hill type Roman brooch-z10238879](https://zenodo.org/records/10238879) | PotteriesMuseum | CC-BY-4.0 |
| `ref-bronze-fibula` | Broches et fibules | [Bronze fibula-z21355090](https://zenodo.org/records/21355090) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-patriotic-brooch` | Broches et fibules | [Patriotic jewelry - brooch-z21492127](https://zenodo.org/records/21492127) | Virtual Museums of Malopolska | CC-BY-4.0 |
| `ref-anglo-saxon-brooch-2` | Broches et fibules | [Anglo-saxon brooch Item_1993-1517-z10323084](https://zenodo.org/records/10323084) | McKie_Foundation | CC-BY-4.0 |
| `ref-ruby-and-emerald-brooch` | Broches et fibules | [Brooch - large ruby emeralds gold-z10225266](https://zenodo.org/records/10225266) | Magicmix | CC-BY-4.0 |
| `ref-antique-ring` | Bagues | [Ring-z21647432](https://zenodo.org/records/21647432) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-ornamental-ring` | Bagues | [Ring 3d-inktober2019-z10387186](https://zenodo.org/records/10387186) | rocco_caprio | CC-BY-4.0 |
| `ref-bone-ring` | Bagues | [Shark Bone Ring - 3D Model-z4559664](https://zenodo.org/records/4559664) | Catherine Anne Cassidy | CC-BY-4.0 |
| `ref-four-lips-ring` | Bagues | [Ring 4 lips for 3d print-z10336781](https://zenodo.org/records/10336781) | dam1997 | CC-BY-4.0 |
| `ref-diamond-wedding-ring` | Bagues | [Diamond Wedding Ring-z10262625](https://zenodo.org/records/10262625) | astroarts | CC-BY-4.0 |
| `ref-mossi-ring` | Bagues | [Mossi Copper Ring-z10343435](https://zenodo.org/records/10343435) | connectionsxr | CC-BY-4.0 |
| `ref-four-bead-earring` | Boucles d’oreilles | [Earring with four beads-z21354736](https://zenodo.org/records/21354736) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-anglo-saxon-cruciform-brooch` | Broches et fibules | [Anglo-saxon cruciform brooch item_1993-1454-z10289114](https://zenodo.org/records/10289114) | McKie_Foundation | CC-BY-4.0 |
| `ref-antique-bracelet` | Bracelets | [Bracelet-z21370385](https://zenodo.org/records/21370385) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-glass-bracelet` | Bracelets | [Glass bracelet-z21488515](https://zenodo.org/records/21488515) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-bronze-bracelet` | Bracelets | [Bronze bracelet grave no 149-z18962184](https://zenodo.org/records/18962184) | Institute of Archaeology and Ethnology of the Polish Academy of Sciences | CC-BY-4.0 |
| `ref-bracelet-no-2` | Bracelets | [Bracelet No 2-z21490763](https://zenodo.org/records/21490763) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-carved-bracelet` | Bracelets | [Bracelet en grès-z10229082](https://zenodo.org/records/10229082) | aikio_corp | CC-BY-4.0 |
| `ref-twisted-bracelet` | Bracelets | [Bracelet en cuivre-z10217810](https://zenodo.org/records/10217810) | aikio_corp | CC-BY-4.0 |
| `ref-bracelet-no-1` | Bracelets | [Bracelet No 1-z21377715](https://zenodo.org/records/21377715) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-swirl-bracelet` | Bracelets | [Bracelet tornadé en cuivre-z10227575](https://zenodo.org/records/10227575) | aikio_corp | CC-BY-4.0 |
| `ref-oval-bracelet` | Bracelets | [Bracelet en Cuivre OV-z10387048](https://zenodo.org/records/10387048) | aikio_corp | CC-BY-4.0 |
| `ref-roman-numeral-bracelet` | Bracelets | [Roman Numeral Clock Bracelet-z10347976](https://zenodo.org/records/10347976) | protosynthethos | CC-BY-4.0 |
| `ref-rannerengas-arm-ring` | Bracelets | [Rannerengas Armring Bracelet KM418471-z10363329](https://zenodo.org/records/10363329) | Museovirasto | CC-BY-4.0 |
| `ref-engraved-bracelet` | Bracelets | [Metal Bracelet with Incised Design-z10318261](https://zenodo.org/records/10318261) | connectionsxr | CC-BY-4.0 |
| `ref-contemporary-necklace-no-4` | Colliers | [maNecklace04-z10354894](https://zenodo.org/records/10354894) | odivalq | CC-BY-4.0 |
| `ref-contemporary-necklace-no-1` | Colliers | [ma_Necklace01-z10356316](https://zenodo.org/records/10356316) | odivalq | CC-BY-4.0 |
| `ref-contemporary-necklace-no-5` | Colliers | [maNecklace05-z10296604](https://zenodo.org/records/10296604) | odivalq | CC-BY-4.0 |
| `ref-contemporary-necklace-no-2` | Colliers | [maNecklace02-z10355219](https://zenodo.org/records/10355219) | odivalq | CC-BY-4.0 |
| `ref-millennium-ring` | Bagues | [Millennium Ring-z10292949](https://zenodo.org/records/10292949) | glitch_0314 | CC-BY-4.0 |
| `ref-collar-necklace` | Colliers | [Necklace-z10243605](https://zenodo.org/records/10243605) | Victucomacento | CC-BY-4.0 |
| `ref-scarab-necklace` | Colliers | [Scarab necklace-z10352163](https://zenodo.org/records/10352163) | hmane | CC-BY-4.0 |
| `ref-contemporary-necklace-no-6` | Colliers | [maNecklace06-z10335130](https://zenodo.org/records/10335130) | odivalq | CC-BY-4.0 |
| `ref-beadwork-medallion` | Pendentifs | [Medallion for a beadwork necklace-z21529679](https://zenodo.org/records/21529679) | Virtual Museums of Malopolska | CC0-1.0 |
| `ref-contemporary-necklace-no-3` | Colliers | [maNecklace03-z10236812](https://zenodo.org/records/10236812) | odivalq | CC-BY-4.0 |
| `ref-bronze-age-necklace` | Colliers | [Bronze age necklace S1272-z10224620](https://zenodo.org/records/10224620) | arkeologiskmuseum | CC-BY-4.0 |
| `ref-effigy-pendant` | Pendentifs | [Effigy Pendant-z10219661](https://zenodo.org/records/10219661) | hutchings-museum-institute | CC-BY-4.0 |
| `ref-taurus-pendant` | Pendentifs | [Taurus Pendant-z10234953](https://zenodo.org/records/10234953) | paritasoni | CC-BY-4.0 |
| `ref-ancient-pendant` | Pendentifs | [Ancient Pendant-z10354251](https://zenodo.org/records/10354251) | abhishekcgi | CC-BY-4.0 |
| `ref-figure-pendant` | Pendentifs | [Figure Pendant-z18948204](https://zenodo.org/records/18948204) | The Hunt Museum | CC-BY-4.0 |
| `ref-patriotic-ring` | Bagues | [Patriotic jewelry - ring-z21353574](https://zenodo.org/records/21353574) | Virtual Museums of Malopolska | CC-BY-4.0 |
| `ref-kluger-cufflinks` | Boutons de manchette | [Cufflinks from the house of Szymon Kluger-z21529778](https://zenodo.org/records/21529778) | Virtual Museums of Malopolska | CC-BY-4.0 |
| `ref-archaeological-ring` | Bagues | [Ring-z18960298](https://zenodo.org/records/18960298) | Baranowski, Tadeusz | CC-BY-4.0 |
| `ref-archaeological-ring-2` | Bagues | [Ring-z18966818](https://zenodo.org/records/18966818) | Dąbrowski, Krzysztof | CC-BY-4.0 |

## Écartés (22)

Hors de ce décompte : les 29 HDRI de studio et les 24 textures de métal (CC0), qui ne sont pas des bijoux ; ils pourront servir au rendu.

| Titre source | Licence | Raison |
|---|---|---|
| tailles-de-pierres-diverses-STEP | CC-BY-SA-4.0 | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| tailles-de-pierres-diverses-3DM | CC-BY-SA-4.0 | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentifs-pour-colliers-OBJ | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentifs-pour-colliers-STEP | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentif-maori-koru-3DM | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentif-maori-koru-STEP | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentif-maori-koru-IGES | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentif-design-1-3DM | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentif-design-1-STEP | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| pendentif-design-1-IGES | CC-BY-SA | CC-BY-SA (partage à l’identique) et formats CAO (STEP, IGES, 3DM, OBJ) : non convertis ; la version web devrait rester sous la même licence |
| Roman Phallic Brooch-z10383052 | cc-by-4.0 | motif inadapté au site |
| Penannular Ring-Brooch Mould-z21374943 | cc-zero | moule, pas un bijou |
| Penannular Ring-Brooch Mould-z18947164 | cc-by-4.0 | moule, pas un bijou |
| Initial RemoTouch System Ring Prototype Design-z14931890 | cc-by-4.0 | prototype d’appareil, pas un bijou |
| Mickey Pendant-z10338768 | cc-by-4.0 | personnage Disney (marque protégée) |
| Jewelry case-z10311909 | cc-by-4.0 | coffret, pas un bijou |
| Planispheric astrolabe-z21490650 | cc-by-4.0 | objet hors bijouterie |
| Small Triptych  Deesis-z21291520 | cc-by-4.0 | objet hors bijouterie |
| Torah shield-z21567677 | cc-by-4.0 | objet hors bijouterie |
| Bracelet-z21527985 | CC0-1.0 | posé sur le socle de présentation du musée, scanné avec lui (la 3D montrait un disque d’or) |
| Necklace-z21566183 | CC0-1.0 | posé sur le socle de présentation du musée, scanné avec lui (la 3D montrait un disque d’or) |
| Necklace  zgarda-z21528550 | CC0-1.0 | posé sur le socle de présentation du musée, scanné avec lui (la 3D montrait un disque d’or) |

## Pierres de couleur, perles et scans usés (6/12)

- `stones` dans une entrée de `catalog.json` range un matériau de la source dans un nœud à part : `gems_ruby`, `gems_emerald`,
  `gems_sapphire` (pierre teintée, couleur et indice de `src/config/colorStones.ts`) ou `pearls` (blanc nacré). Sans `stones`, un
  matériau au nom de pierre reste un diamant (`gems`). Fait pour la broche rubis et émeraudes (le matériau « Sapphire » de la source
  est vert dans le titre : émeraudes) et la bague rubis et perles (quatre petites pierres translucides laissées en diamant [I]).
  Collier de perles (`ref-pearl-necklace`) : le maillage n'est que des perles, d'un seul tenant ; son nœud est renommé `pearls`
  dans le GLB publié (source introuvable seule dans le Drive) et `stones: {"*": "pearls"}` le refera au prochain build.
- `worn: true` marque 37 scans archéologiques usés (fibules, bronzes…) : absents du site, visibles seulement sur un build fait avec
  `NEXT_PUBLIC_REFERENCE_SCANS=1` (variable Vercel limitée à la branche `atelier/modeles-complets`, version pour l'atelier). Jamais
  en production.
- Le crédit et la licence (obligatoires en CC-BY) sont sous le titre du modèle, plus sous la 3D.

## Collections (6/12)

Sur l'avis de Yonathan (« une ligne marketing », le diamant au centre, des formes classiques et quelques modèles qui sortent de
l'ordinaire) et l'accord du propriétaire : cinq collections, champ `collection` du catalogue (`REFERENCE_COLLECTIONS`,
`src/models/reference/index.ts`) : Signature diamant (avec les trois bagues de l'atelier en tête), Pierres de couleur, Perles,
Or classique, Héritage. Le soir du 6/12, le propriétaire juge les modèles anciens « moches, incompatibles » avec la marque :
retrait de la collection « Audace », puis de tout modèle d'allure ancienne, ethnographique ou de musée (« Héritage », « Pierres de
couleur », bracelets de cuivre et de grès, parure victorienne, broches, médaillon perlé, boutons de manchette Kluger, collier
Victucomacento). Puis, sur la liste des sources à écarter (tout `06-references-musees`, les musées de Małopolska, les kits Free Game) : retrait
des cinq séries Free Game et de l'alliance diamant (Zenodo). Restent trois collections et 5 modèles de référence, tous de Mint :
Signature diamant (bague de fiançailles, après les trois bagues de l'atelier), Or classique (chevalière, créole, jonc), Perles
(collier de perles). Des modèles modernes, portables et fabricables sont cherchés à part. La version archéologique pour l'atelier est abandonnée (propriétaire, 6/12) : lien révoqué,
`NEXT_PUBLIC_REFERENCE_SCANS` mis à 0 sur la branche `atelier/modeles-complets` (la suppression de la branche est refusée par le
proxy de la session : à supprimer depuis GitHub).

## CAO générée (6/12 au soir)

Sur la demande du propriétaire (« mets-les sur le site ») : six bagues complètes tirées de la bibliothèque « cao-generee »
(764 fichiers STEP, CC0, dessinés par CadQuery ; code dans `scripts/cao-generee/`), drapeau `generated` du catalogue. Signature
diamant : solitaires 4 et 6 griffes (brillant 1 ct, anneau confort 2 mm), alliances demi-éternité (19 brillants) et éternité
(37 brillants), 2,5 mm, brillants de 1,5 mm posés dans leurs sièges (aucune interpénétration mesurée). Or classique : alliances
lisses confort 4 mm et demi-jonc 3 mm. Toutes en taille 54. Écartés : les têtes et sertis seuls, les pierres seules, les 490
anneaux (seuls deux profils gardés), les autres poids et tailles des mêmes solitaires et alliances (variantes du même dessin).
Maillage tiré des surfaces exactes, face par face, avec des normales lissées à l'intérieur de chaque face : les arêtes vives
restent vives (un lissage global les noircissait en dents de scie, vu à l'écran). Mention sous la 3D : « Modèle de base dessiné
en CAO pour le site, pas encore un fichier de fabrication de l'atelier » (`mentionGenerated`). Géométrie non validée pour la fonte.

## Collection moderne (7/12)

Demande du propriétaire (« Mets tout sur le site », « si ils sont tous en 3D »), fichiers préparés par le fil « Enrichir la bibliothèque 3D de bijoux » dans `/mnt/project-files/collection-moderne/site/` (66 pièces, `manifest.json`). CAO originale générée par le code (CadQuery), CC0, auteur noté « JR Diamond ». Elle **remplace les six bagues de la CAO générée du 6/12** (même générateur, doublons : `ref-cao-*` retirés).

- **En ligne : 61 pages.** 49 bijoux, plus 12 pages « nombre de diamants » : l'alliance demi-éternité 2,2 mm et la bague empilable se règlent de 3 à 15 diamants (`family`, `diamonds` du catalogue ; `referenceVariants`, sélecteur « Nombre de diamants » sous le titre, une page et un GLB par nombre ; métal et origine suivent dans l'adresse). Les variantes ne sont pas listées dans la bibliothèque (`isReferenceVariant`).
- **Écartés** : segment de 5 maillons et fermoir du bracelet tennis, motif de bracelet Maguen David (pièces détachées, pas des bijoux portables) ; variantes « 11 diamants » et « 7 diamants », identiques aux modèles de base. La chevalière et la flamme en calligraphie avaient été retirées par le propriétaire avant l'envoi.
- **Collections** : Signature diamant (bagues de l'atelier et bagues de fiançailles), Alliances, Boucles d'oreilles, Pendentifs, Bracelet tennis, Maguen David, Haï, Ha'esh sheli (Breslev), Perles, Or classique.
- Métal à l'arrivée : celui du rendu de la pièce, en 18 carats (`defaultMetal`). Le poids d'or 18 k du manifeste est gardé dans le catalogue (`weightGold18kG`) mais pas affiché.
- Construction : `node scripts/reference/build-reference.mjs /mnt/project-files/collection-moderne/site <id…>` ; matériaux « Diamant » et « Perle » rangés par `stones` ; perles ramenées à 6 000 triangles (normales recalculées) ; plafond propre (`maxTriangles`) pour le bracelet tennis (40 000) et le Maguen David pavé (50 000), sous 400 Ko.
- Cadrage : rayon minimal de 10 mm (`sceneFraming`), sinon un pendentif de 9 mm sortait de l'écran en vue 3/4.
- Taille de bague : 52 (France) pour toutes les bagues ; une autre taille se régénère dans le fil de la bibliothèque.
