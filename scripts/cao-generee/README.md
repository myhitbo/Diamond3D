# CAO générée (6/12/2026)

Bagues dessinées par le code (CadQuery 2.8 / Open CASCADE), licence CC0. Les quatre fichiers Python d'origine
(`geo_bagues.py`, `geo_pierres.py`, `generer_bibliotheque.py`, `LISEZMOI.md`) produisent la bibliothèque complète (764
fichiers STEP, dossier Drive « cao-generee »). Le site n'en montre que des bijoux complets et portables : solitaires 4 et 6
griffes (brillant 1 ct), alliances demi-éternité et éternité (2,5 mm, brillants de 1,5 mm posés dans leurs sièges, sans
interpénétration), alliances lisses confort 4 mm et demi-jonc 3 mm, toutes en taille 54. Les têtes, sertis, pierres et anneaux
seuls ne sont pas mis en ligne.

Reconstruction :

    pip install cadquery            # environnement séparé
    for m in sol4 sol6 demi eter confort demijonc; do python modeles_site.py $m <sortie>; done   # alliances serties : TOL=0.02 ANG=0.4 (éternité : TOL=0.03 ANG=0.5, fichier sous 400 Ko)
    node scripts/cao-generee/stl-vers-glb.mjs <src>/cao-generee/<nom>.glb <sortie>/<nom>__metal.bin:metal [<sortie>/<nom>__gems.bin:diamond]
    node scripts/reference/build-reference.mjs <src> ref-cao-…

Géométrie destinée à la visualisation : pas validée pour la fonte (voir `LISEZMOI.md`, « Limites »).
