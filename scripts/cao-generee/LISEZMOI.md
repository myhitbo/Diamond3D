# Générateurs CAO (CadQuery) – bibliothèque « cao-generee »

Licence : **CC0 1.0** (domaine public). Auteur : **Diamond3D (généré)**, 2026.
Code original écrit pour cette bibliothèque (aucun code tiers recopié).

## Fichiers

| Fichier | Rôle |
|---|---|
| `geo_pierres.py` | Pierres facettées : intersection exacte de demi-espaces (un plan par facette) → faces planes OCCT cousues en solide. Brillant rond 57 facettes, ovale, coussin, émeraude, princesse. Mise à l'échelle au poids (carats). |
| `geo_bagues.py` | Anneaux (profils par révolution), têtes à griffes, sertis clos, halo, sièges (fraises de sertissage), alliances pavé, solitaires. |
| `generer_bibliotheque.py` | Liste toutes les pièces, les construit en parallèle, valide (`isValid()` + volume > 0), exporte en STEP AP214, renseigne l'en-tête STEP (auteur, licence) et journalise. |

## Prérequis et usage

```
pip install cadquery   # testé avec CadQuery 2.8 / OCCT 7.9, numpy, scipy
python3 generer_bibliotheque.py <dossier_sortie> [anneaux tetes pierres solitaires pave]
```

Le registre (`REGISTRE-CAO-GENEREE.csv`) est construit à partir de `journal-generation.jsonl`
écrit à côté du dossier de sortie.

## Paramètres principaux

### Anneaux (`geo_bagues.anneau(profil, largeur, taille_fr, epaisseur=None)`)
* `profil` : `confort`, `demi-jonc`, `plat`, `D`, `bombe`, `lame`, `biseaute`.
* `largeur` (mm), `taille_fr` = circonférence intérieure (mm) ; diamètre intérieur = taille / π.
* `epaisseur` : par défaut 1,6 mm (1,8 mm pour largeur ≥ 5 mm), mesurée au milieu du profil.
* Profil 2D (x radial, y axial) fait de segments et d'arcs, puis révolution 360° autour de Y :
  surfaces lisses (tores / cylindres / cônes), aucune facette.
* Détails des profils : `plat` arêtes arrondies (0,25 mm) ; `demi-jonc` dôme sur toute la largeur ;
  `D` flancs 45 % de l'épaisseur + dôme ; `bombe` flancs 65 % + dôme léger ;
  `confort` intérieur bombé (22 % de l'épaisseur) + flancs 30 % + dôme ;
  `lame` arête centrale (couteau) adoucie ; `biseaute` dessus plat + deux biseaux à 45°.

### Sièges de pierre (`fraise_siege_rond`, `fraise_siege_contour`)
* Brillant rond : cône de pavillon 40,75°, cylindre de rondiste, cône de couronne 34,5°.
  L'enveloppe est calculée sur les sommets réels du brillant facetté de `geo_pierres`
  (apex 0,0084·d sous la colette, rayon 0,5007·d), plus un jeu radial `JEU` = 0,02 mm :
  la pierre ne pénètre pas le métal (vérifié par intersection).
* Repères du brillant (diamètre d, colette z = 0) : bas du rondiste 0,431·d, haut 0,461·d,
  table 0,609·d (≈ 0,6·d).
* Formes (ovale, princesse, poire) : loft réglé colette → rondiste → table sur le contour.
* Puits de lumière (trou sous la pierre) de diamètre 0,56·d.

### Têtes (`tete_ronde(d, nb_griffes, style)`, `tete_forme(forme, L, W)`)
* Diamètre de griffe `p = max(0,8 ; 0,15·d)` mm ; axe des griffes à `d/2 + 0,15·p`
  (recouvrement du rondiste 0,35·p) ; boule de griffe au sommet.
* `panier` : griffes droites + rail de base + galerie sous le rondiste.
* `couronne` : griffes inclinées depuis une base réduite + couronne conique ajourée.
* Ovale : 4 griffes en diagonale ; princesse : 4 griffes d'angle ; poire : 1 griffe de pointe + 3.

### Sertis clos (`serti_clos_rond`, `serti_clos_ovale`)
* Paroi `max(0,5 ; 0,07·d)` mm au niveau du rondiste, rebord 0,3 mm au-dessus du rondiste,
  appui intérieur de 0,38 mm sous le rondiste.

### Halo (`tete_halo(dc, ds)`)
* Tête centrale 4 griffes panier + plateau annulaire avec `n` sièges de pierres `ds`,
  perles (grains) de 0,8 mm partagées entre pierres.

### Pierres (`geo_pierres.pierre_unitaire`, `pierre_pour_carats`)
* Brillant rond : table 57 %, couronne 34,5°, pavillon 40,75°, rondiste 3 %, étoiles 23°,
  demi-facettes supérieures 40,5°, inférieures 41,3° (≈ 77 %). 57 facettes + rondiste
  facetté (64 pans). Profondeur totale ≈ 60,9 %.
* Échelle : volume = carats × 0,2 g / 3,52 g/cm³ (écart < 0,01 %).

### Solitaires (`solitaire(d, nb_griffes, taille, pierre_unitaire, echelle)`)
* Anneau confort 2 × 1,6 mm + tête couronne fusionnée par un pied cylindrique ;
  la pierre (brillant facetté) est posée dans le siège.

### Alliances pavé (`alliance_pave(largeur, taille, ds, mode)`)
* Anneau plat (1,9 mm d'épaisseur pour 2,5 mm de large, 2,1 mm pour 3 mm), sièges radiaux
  au pas `ds + 0,25` mm, perles 0,8 mm entre pierres de chaque côté, puits de lumière.
* `mode` : `eternite` (tour complet) ou `demi-eternite` (moitié supérieure).
