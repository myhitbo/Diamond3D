#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
generer_bibliotheque.py - Génère toute la bibliothèque CAO (STEP B-rep) du configurateur.

Licence CC0 1.0. Auteur : Diamond3D (généré), 2026.
Usage : python3 generer_bibliotheque.py <dossier_sortie> [categorie ...]
  catégories : anneaux tetes pierres solitaires pave (toutes par défaut)
Chaque pièce est validée (isValid() et volume > 0) ; les pièces invalides sont
journalisées dans journal-invalides.txt et ne sont pas exportées.
"""
import csv, json, math, os, re, sys, time, unicodedata
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cadquery as cq
import geo_bagues as gb
import geo_pierres as gp

DATE = "2026-12-06"
AUTEUR = "Diamond3D (généré)"
LICENCE = "CC0-1.0"
DENSITE_OR18K = 15.5          # g/cm3
TAILLE_MAX_STEP = 5 * 1024 * 1024

TAILLES = list(range(44, 71, 2))
LARGEURS = [2, 3, 4, 5, 6]
DIAM_RONDS = [3.0, 3.5, 4.1, 4.5, 5.2, 5.8, 6.5, 7.4, 8.2]
OVALES = [(6, 4), (7, 5), (8, 6), (9, 7), (10, 8)]
PRINCESSES = [3.5, 4.5, 5.5]
POIRES = [(7, 5), (8, 5), (9, 6)]
HALOS = {5.2: 1.1, 6.5: 1.2, 7.4: 1.3}
CARATS_BRILLANT = [0.10, 0.25, 0.30, 0.40, 0.50, 0.70, 0.75, 0.90, 1.00, 1.25, 1.50, 2.00, 2.50, 3.00]
AUTRES_TAILLES = {"ovale": 1.4, "coussin": 1.0, "emeraude": 1.4, "princesse": 1.0}
CARATS_AUTRES = [0.50, 1.00, 1.50, 2.00]
CARATS_SOLITAIRE = [0.25, 0.50, 0.75, 1.00, 1.50, 2.00]
TAILLES_SOLITAIRE = [50, 52, 54, 56, 58]
PAVE_LARGEURS = [2.5, 3.0]
PAVE_PIERRES = [1.3, 1.5, 2.0]
PAVE_TAILLES = [50, 52, 54, 56, 58]

_cache_unitaires = {}


def unitaire(taille, ratio=1.0):
    k = (taille, ratio)
    if k not in _cache_unitaires:
        _cache_unitaires[k] = gp.pierre_unitaire(taille, ratio)[0]
    return _cache_unitaires[k]


def ascii_(t):
    return unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()


def patch_entete_step(chemin, titre):
    with open(chemin, "r", encoding="latin-1") as f:
        txt = f.read()
    t = ascii_(titre).replace("'", " ")
    entete = ("FILE_DESCRIPTION(('%s','Licence CC0 1.0 - domaine public','Unites : mm'),'2;1');\n"
              "FILE_NAME('%s','%sT00:00:00',('Diamond3D (genere)'),('Diamond3D - CC0 1.0'),\n"
              "  'CadQuery 2.8 / Open CASCADE 7.9','generateurs Diamond3D (cao-generee)','');\n"
              % (t, os.path.basename(chemin), DATE))
    txt = re.sub(r"FILE_DESCRIPTION\(.*?;\s*FILE_NAME\(.*?\);\s*", entete, txt, count=1, flags=re.S)
    txt = txt.replace("'Open CASCADE STEP translator 7.9 1'", "'%s'" % t[:200])
    with open(chemin, "w", encoding="latin-1") as f:
        f.write(txt)


def valider(s):
    """Retourne (solide, note) ou lève ValueError."""
    note = ""
    if not s.isValid():
        s2 = s.fix()
        if s2.isValid() and s2.Volume() > 0:
            s, note = s2, "réparé ShapeFix"
        else:
            raise ValueError("solide invalide (isValid=False)")
    v = s.Volume()
    if not v > 0:
        raise ValueError("volume nul ou négatif (%.4f)" % v)
    return s, note


def fmt(x):
    return ("%.2f" % x).rstrip("0").rstrip(".") if isinstance(x, float) else str(x)


# ================================================================ liste des tâches
def taches(categories):
    T = []
    if "anneaux" in categories:
        for p in gb.PROFILS:
            for w in LARGEURS:
                for t in TAILLES:
                    T.append(("anneau", dict(profil=p, largeur=w, taille=t)))
    if "tetes" in categories:
        for nbg in (4, 6):
            for style in ("panier", "couronne"):
                for d in DIAM_RONDS:
                    T.append(("tete_ronde", dict(d=d, nb=nbg, style=style)))
        for L, W in OVALES:
            T.append(("tete_forme", dict(forme="ovale", L=L, W=W)))
        for s in PRINCESSES:
            T.append(("tete_forme", dict(forme="princesse", L=s, W=s)))
        for L, W in POIRES:
            T.append(("tete_forme", dict(forme="poire", L=L, W=W)))
        for d in DIAM_RONDS:
            T.append(("clos_rond", dict(d=d)))
        for L, W in OVALES:
            T.append(("clos_ovale", dict(L=L, W=W)))
        for dc, ds in HALOS.items():
            T.append(("halo", dict(dc=dc, ds=ds)))
    if "pierres" in categories:
        for ct in CARATS_BRILLANT:
            T.append(("pierre", dict(taille="brillant-rond", ratio=1.0, ct=ct)))
        for taille, ratio in AUTRES_TAILLES.items():
            for ct in CARATS_AUTRES:
                T.append(("pierre", dict(taille=taille, ratio=ratio, ct=ct)))
    if "solitaires" in categories:
        for nbg in (4, 6):
            for ct in CARATS_SOLITAIRE:
                for t in TAILLES_SOLITAIRE:
                    T.append(("solitaire", dict(nb=nbg, ct=ct, taille=t)))
    if "pave" in categories:
        for mode in ("demi-eternite", "eternite"):
            for w in PAVE_LARGEURS:
                for ds in PAVE_PIERRES:
                    for t in PAVE_TAILLES:
                        T.append(("pave", dict(mode=mode, largeur=w, ds=ds, taille=t)))
    return T


# ================================================================ construction
def construire(tache):
    """Retourne une liste de (chemin_relatif, categorie, titre, objet, params, est_metal, assemblage)."""
    typ, a = tache
    if typ == "anneau":
        s, i = gb.anneau(a["profil"], a["largeur"], a["taille"])
        rel = "01-anneaux/%s/%s__%smm__T%d.step" % (a["profil"], a["profil"], a["largeur"], a["taille"])
        titre = "Anneau profil %s, largeur %s mm, taille %d" % (a["profil"], a["largeur"], a["taille"])
        par = dict(profil=a["profil"], largeur_mm=a["largeur"], taille_fr=a["taille"],
                   diam_int_mm=round(2 * i["rayon_int"], 3), epaisseur_mm=i["epaisseur"])
        return [(rel, "anneau", titre, s, par, True, None)]
    if typ == "tete_ronde":
        s, i = gb.tete_ronde(a["d"], a["nb"], a["style"])
        dossier = "griffes-rond-%d-%s" % (a["nb"], a["style"])
        rel = "02-tetes-sertis/%s/tete-%dgriffes-%s__rond-d%smm.step" % (dossier, a["nb"], a["style"], fmt(a["d"]))
        titre = "Tête %d griffes style %s pour brillant rond %s mm" % (a["nb"], a["style"], fmt(a["d"]))
        return [(rel, "tete-serti", titre, s, i, True, None)]
    if typ == "tete_forme":
        s, i = gb.tete_forme(a["forme"], a["L"], a["W"])
        dim = fmt(float(a["L"])) if a["forme"] == "princesse" else "%sx%s" % (fmt(float(a["L"])), fmt(float(a["W"])))
        rel = "02-tetes-sertis/griffes-%s-4/tete-%dgriffes__%s-%smm.step" % (a["forme"], i["nb_griffes"], a["forme"], dim)
        titre = "Tête %d griffes pour %s %s mm" % (i["nb_griffes"], a["forme"], dim)
        return [(rel, "tete-serti", titre, s, i, True, None)]
    if typ == "clos_rond":
        s, i = gb.serti_clos_rond(a["d"])
        rel = "02-tetes-sertis/serti-clos-rond/serti-clos__rond-d%smm.step" % fmt(a["d"])
        return [(rel, "tete-serti", "Serti clos pour brillant rond %s mm" % fmt(a["d"]), s, i, True, None)]
    if typ == "clos_ovale":
        s, i = gb.serti_clos_ovale(a["L"], a["W"])
        rel = "02-tetes-sertis/serti-clos-ovale/serti-clos__ovale-%dx%dmm.step" % (a["L"], a["W"])
        return [(rel, "tete-serti", "Serti clos pour ovale %dx%d mm" % (a["L"], a["W"]), s, i, True, None)]
    if typ == "halo":
        s, i = gb.tete_halo(a["dc"], a["ds"])
        rel = "02-tetes-sertis/halo-rond/halo__centre-d%smm__entourage-d%smm.step" % (fmt(a["dc"]), fmt(a["ds"]))
        titre = "Tête halo : centre rond %s mm 4 griffes, entourage de %d pierres %s mm" % (
            fmt(a["dc"]), i["nb_pierres_halo"], fmt(a["ds"]))
        return [(rel, "tete-serti", titre, s, i, True, None)]
    if typ == "pierre":
        u = unitaire(a["taille"], a["ratio"])
        s, f = gp.pierre_pour_carats(u, a["ct"])
        bb = s.BoundingBox()
        if a["taille"] in ("brillant-rond",):
            dim = "d%.2fmm" % bb.xlen
        else:
            dim = "%.2fx%.2fmm" % (bb.xlen, bb.ylen)
        rel = "03-pierres/%s/%s__%.2fct__%s.step" % (a["taille"], a["taille"], a["ct"], dim)
        nbf = len(s.Faces())
        titre = "Diamant taille %s %.2f ct (%s)" % (a["taille"], a["ct"], dim)
        par = dict(taille=a["taille"], carats=a["ct"], longueur_mm=round(bb.xlen, 3),
                   largeur_mm=round(bb.ylen, 3), hauteur_mm=round(bb.zlen, 3), nb_faces=nbf,
                   densite=3.52, rapport=a["ratio"])
        return [(rel, "pierre", titre, s, par, False, None)]
    if typ == "solitaire":
        u = unitaire("brillant-rond")
        _, f = gp.pierre_pour_carats(u, a["ct"])
        metal, pierre, i = gb.solitaire(f, a["nb"], a["taille"], u, f)
        base = "04-solitaires/solitaire-%dgriffes/solitaire-%dgriffes__%.2fct__T%d" % (a["nb"], a["nb"], a["ct"], a["taille"])
        titre = "Solitaire %d griffes couronne, brillant %.2f ct (d %.2f mm), anneau confort 2 mm, taille %d" % (
            a["nb"], a["ct"], f, a["taille"])
        par = dict(i, carats=a["ct"], taille_fr=a["taille"], anneau="confort 2 x 1,6 mm")
        return [(base + "__assemblage.step", "solitaire", titre + " - assemblage metal + pierre",
                 metal, par, True, pierre),
                (base + "__metal.step", "solitaire", titre + " - métal seul", metal, par, True, None)]
    if typ == "pave":
        s, i = gb.alliance_pave(a["largeur"], a["taille"], a["ds"], a["mode"])
        rel = "05-alliances-pave/%s/alliance-%s__l%smm__pierres-d%smm__T%d.step" % (
            a["mode"], a["mode"], fmt(a["largeur"]), fmt(a["ds"]), a["taille"])
        titre = "Alliance %s %s mm, %d sièges pour pierres %s mm, taille %d" % (
            a["mode"].replace("-", " "), fmt(a["largeur"]), i["nb_pierres"], fmt(a["ds"]), a["taille"])
        par = dict(i, taille_fr=a["taille"])
        return [(rel, "alliance-pave", titre, s, par, True, None)]
    raise ValueError(typ)


def executer(args):
    tache, sortie = args
    t0 = time.time()
    lignes, erreurs = [], []
    try:
        items = construire(tache)
    except Exception as e:
        return [], ["%s %s : échec de construction : %r" % (tache[0], json.dumps(tache[1]), e)]
    for rel, cat, titre, obj, par, metal, pierre in items:
        chemin = os.path.join(sortie, rel)
        os.makedirs(os.path.dirname(chemin), exist_ok=True)
        try:
            obj, note = valider(obj)
            vol = obj.Volume()
            if pierre is not None:
                pierre, note2 = valider(pierre)
                nom = os.path.basename(rel)[:-5]
                assy = cq.Assembly(name=ascii_(nom))
                assy.add(obj, name="metal", color=cq.Color(0.85, 0.70, 0.30))
                assy.add(pierre, name="pierre", color=cq.Color(0.92, 0.96, 1.0))
                assy.save(chemin, exportType="STEP")
                par = dict(par, volume_pierre_mm3=round(pierre.Volume(), 3))
            else:
                cq.exporters.export(obj, chemin, exportType="STEP")
            patch_entete_step(chemin, titre)
            taille = os.path.getsize(chemin)
            if taille > TAILLE_MAX_STEP:
                os.remove(chemin)
                erreurs.append("%s : fichier STEP de %.1f Mo > 5 Mo, écarté" % (rel, taille / 1e6))
                continue
            if note:
                par = dict(par, note=note)
            lignes.append(dict(
                chemin_relatif=rel, categorie=cat, format="STEP AP214 (B-rep)", taille_octets=taille,
                titre=titre, parametres="; ".join("%s=%s" % (k, v) for k, v in par.items()),
                volume_mm3=round(vol, 3),
                poids_or18k_g=round(vol * DENSITE_OR18K / 1000.0, 3) if metal else "",
                licence=LICENCE, auteur=AUTEUR, date=DATE))
        except Exception as e:
            erreurs.append("%s : %r" % (rel, e))
            if os.path.exists(chemin):
                os.remove(chemin)
    return lignes, erreurs


def main():
    sortie = sys.argv[1]
    cats = sys.argv[2:] or ["anneaux", "tetes", "pierres", "solitaires", "pave"]
    T = taches(cats)
    print("%d tâches" % len(T), flush=True)
    jsonl = os.path.join(sortie, "..", "journal-generation.jsonl")
    toutes, errs = [], []
    t0 = time.time()
    with Pool(4, maxtasksperchild=40) as pool:
        for k, (l, e) in enumerate(pool.imap_unordered(executer, [(t, sortie) for t in T])):
            toutes += l
            errs += e
            with open(jsonl, "a") as f:
                for x in l:
                    f.write(json.dumps(x, ensure_ascii=False) + "\n")
            for x in e:
                print("ERREUR", x, flush=True)
            if k % 25 == 0:
                print("%d/%d  %.0fs" % (k + 1, len(T), time.time() - t0), flush=True)
    with open(os.path.join(sortie, "..", "journal-invalides.txt"), "a") as f:
        for x in errs:
            f.write(x + "\n")
    print("terminé : %d fichiers, %d erreurs, %.0fs" % (len(toutes), len(errs), time.time() - t0))


if __name__ == "__main__":
    main()
