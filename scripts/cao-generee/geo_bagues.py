#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
geo_bagues.py - Anneaux, têtes/sertis, sièges de pierres et alliances pavé en B-rep
(CadQuery / OpenCascade). Licence CC0 1.0. Auteur : Diamond3D (généré), 2026.

Conventions (mm) :
  * Anneaux : axe de l'anneau = axe Y, centre de l'anneau à l'origine, Z vers le haut ;
    le dessus de l'anneau (où se pose la tête) est en +Z.
  * Têtes / sertis seuls : axe de la pierre = Z, base de la tête à z = 0,
    pierre table vers le haut, centrée sur l'axe Z.
  * Taille française T = circonférence intérieure en mm ; diamètre intérieur = T / pi.
"""
import math
import cadquery as cq

# Proportions du brillant unitaire produit par geo_pierres (diamètre 1, colette z=0)
Z_RONDISTE_BAS = 0.4309     # bas du rondiste (aux points des facettes principales)
Z_RONDISTE_HAUT = 0.4609    # haut du rondiste
Z_TABLE = 0.6086            # table
ANG_PAV = 40.75
ANG_COUR = 34.5
# clean() (fusion des faces coplanaires) rend parfois un solide invalide : on garde
# alors la version non nettoyée.
_clean_occ = cq.Shape.clean


def _clean_sur(self):
    c = _clean_occ(self)
    return c if c.isValid() else self


cq.Shape.clean = _clean_sur

JEU = 0.02                  # jeu radial pierre / siège (mm)
GRIFFE_MIN = 0.8            # diamètre mini de griffe (mm)
PAROI_MIN = 0.5             # épaisseur mini de serti clos (mm)


# ======================================================================= outils 2D
class Trace:
    """Construit un profil fermé fait de segments et d'arcs (plan de travail cq)."""

    def __init__(self, plan, p0):
        self.wp = cq.Workplane(plan).moveTo(*p0)

    def l(self, p):
        self.wp = self.wp.lineTo(*p)
        return self

    def a(self, m, p):
        self.wp = self.wp.threePointArc(m, p)
        return self

    def ferme(self):
        return self.wp.close()


def _arc_coin(p_prev, p, p_next, r):
    """Arrondi de rayon r au coin p entre deux segments : (t1, milieu, t2)."""
    import numpy as np
    p_prev, p, p_next = map(lambda v: np.array(v, float), (p_prev, p, p_next))
    u = (p_prev - p) / np.linalg.norm(p_prev - p)
    v = (p_next - p) / np.linalg.norm(p_next - p)
    ang = math.acos(max(-1, min(1, float(u @ v))))
    d = r / math.tan(ang / 2)
    t1, t2 = p + u * d, p + v * d
    bis = (u + v) / np.linalg.norm(u + v)
    c = p + bis * (r / math.sin(ang / 2))
    m = c - bis * r
    return tuple(t1), tuple(m), tuple(t2)


def profil_polygone_arrondi(plan, pts, rayons):
    """Polygone fermé dont chaque sommet i est arrondi au rayon rayons[i] (0 = vif)."""
    n = len(pts)
    seq = []
    for i in range(n):
        r = rayons[i]
        if r > 0:
            seq.append(_arc_coin(pts[i - 1], pts[i], pts[(i + 1) % n], r))
        else:
            seq.append((pts[i], None, pts[i]))
    t = Trace(plan, seq[0][2])
    for i in range(1, n + 1):
        t1, m, t2 = seq[i % n]
        t.l(t1)
        if m is not None:
            t.a(m, t2)
    return t.wp.close()


# ======================================================================= anneaux
PROFILS = ["confort", "demi-jonc", "plat", "D", "bombe", "lame", "biseaute"]


def rayon_interieur(taille_fr):
    return taille_fr / math.pi / 2.0


def epaisseur_std(largeur):
    return 1.8 if largeur >= 5 else 1.6


def profil_anneau(profil, w, t, ri):
    """Profil (x = radial, y = axial) dans le plan XY ; révolution autour de Y."""
    h = w / 2.0
    r0, r1 = ri, ri + t
    ci = min(0.15, 0.08 * w)                       # arrondi intérieur des arêtes
    if profil == "plat":
        c = min(0.25, 0.15 * t)
        return profil_polygone_arrondi("XY", [(r0, -h), (r1, -h), (r1, h), (r0, h)],
                                       [ci, c, c, ci])
    if profil == "biseaute":
        b = min(0.5, 0.2 * w, 0.35 * t)
        return profil_polygone_arrondi(
            "XY", [(r0, -h), (r1 - b, -h), (r1, -h + b), (r1, h - b), (r1 - b, h), (r0, h)],
            [ci, 0.05, 0.05, 0.05, 0.05, ci])
    if profil == "lame":
        s = 0.35 * t
        # arête vive adoucie : petit arc au sommet
        f = 0.9
        pa = (r0 + s + (r1 - r0 - s) * f, -h * (1 - f))
        pb = (r0 + s + (r1 - r0 - s) * f, h * (1 - f))
        tr = Trace("XY", (r0 + ci, -h))
        tr.l((r0 + s, -h)).l(pa).a((r1, 0), pb).l((r0 + s, h)).l((r0 + ci, h))
        tr.a((r0 + ci * (1 - math.cos(math.pi / 4)), h - ci * (1 - math.sin(math.pi / 4))),
             (r0, h - ci))
        tr.l((r0, -h + ci))
        tr.a((r0 + ci * (1 - math.cos(math.pi / 4)), -h + ci * (1 - math.sin(math.pi / 4))),
             (r0 + ci, -h))
        return tr.wp.close()
    if profil in ("demi-jonc", "D", "bombe"):
        s = {"demi-jonc": 0.2, "D": 0.45, "bombe": 0.65}[profil] * t
        tr = Trace("XY", (r0 + ci, -h))
        tr.l((r0 + s, -h)).a((r1, 0), (r0 + s, h)).l((r0 + ci, h))
        k = 1 - math.sqrt(0.5)
        tr.a((r0 + ci * k, h - ci * k), (r0, h - ci)).l((r0, -h + ci))
        tr.a((r0 + ci * k, -h + ci * k), (r0 + ci, -h))
        return tr.wp.close()
    if profil == "confort":
        b = 0.22 * t          # bombé intérieur (confort)
        s = 0.30 * t          # hauteur des flancs
        tr = Trace("XY", (r0 + b, -h))
        tr.l((r0 + b + s, -h)).a((r1, 0), (r0 + b + s, h)).l((r0 + b, h))
        tr.a((r0, 0), (r0 + b, -h))
        return tr.wp
    raise ValueError(profil)


def anneau(profil, largeur, taille_fr, epaisseur=None):
    t = epaisseur or epaisseur_std(largeur)
    ri = rayon_interieur(taille_fr)
    wp = profil_anneau(profil, largeur, t, ri)
    if profil == "confort":
        wp = wp.close()
    s = wp.revolve(360, (0, 0, 0), (0, 1, 0)).val()
    return s, {"rayon_int": ri, "rayon_ext": ri + t, "epaisseur": t}


# ======================================================================= sièges
def geometrie_brillant(d, z_colette):
    return {
        "zc": z_colette,
        "zgb": z_colette + Z_RONDISTE_BAS * d,
        "zgh": z_colette + Z_RONDISTE_HAUT * d,
        "zt": z_colette + Z_TABLE * d,
    }


def fraise_siege_rond(d, z_colette=0.0, jeu=JEU, trou=True, prolong_haut=0.0, trou_prof=50.0):
    """Volume enlevé pour asseoir un brillant rond de diamètre d (colette en z_colette) :
    cône de pavillon 40,75°, cylindre de rondiste, cône de couronne 34,5° (portée de
    griffe / sertissure). Axe Z."""
    # Enveloppe exacte du brillant facetté de geo_pierres (valeurs pour d = 1,
    # calculées sur ses sommets) : cône de pavillon à 40,75° dont l'apex est 0,0084 d
    # sous la colette (vallées des demi-facettes inférieures), rayon max du rondiste
    # 0,50068 d, cône de couronne à 34,5° tel que z + tan(34,5°).r <= 0,82634 d.
    R = 0.50068 * d + jeu
    tp = math.tan(math.radians(ANG_PAV))
    tc = math.tan(math.radians(ANG_COUR))
    z0 = z_colette - 0.00844 * d - jeu / math.cos(math.radians(ANG_PAV))
    zg_b = z0 + R * tp
    a = z_colette + 0.82634 * d + jeu / math.cos(math.radians(ANG_COUR))
    zg_h = a - tc * R
    zt = z_colette + Z_TABLE * d + jeu + prolong_haut
    rt = (a - zt) / tc
    pts = [(0, z0), (R, zg_b), (R, zg_h), (rt, zt), (0, zt)]
    wp = cq.Workplane("XZ").polyline(pts).close()
    s = wp.revolve(360, (0, 0, 0), (0, 1, 0)).val()
    if trou:
        rh = 0.28 * d
        s = s.fuse(cq.Solid.makeCylinder(rh, 0.3 * d + trou_prof,
                                         cq.Vector(0, 0, z_colette - trou_prof)))
    return s


def fraise_siege_contour(fil_contour, w_min, z_colette=0.0, jeu=JEU, trou=True, table=0.57):
    """Siège pour une pierre de contour quelconque (ovale, princesse, poire) :
    loft réglé entre le contour réduit (colette), le rondiste et la table.
    fil_contour : cq.Wire du rondiste (largeur mini w_min) centré à l'origine, z = 0."""
    g = geometrie_brillant(w_min, z_colette)
    k = 1 + 2 * jeu / w_min
    z0 = z_colette - jeu
    fils = [
        fil_contour.scale(0.02).translate(cq.Vector(0, 0, z0)),
        fil_contour.scale(k).translate(cq.Vector(0, 0, g["zgb"])),
        fil_contour.scale(k).translate(cq.Vector(0, 0, g["zgh"] + jeu)),
        fil_contour.scale(table).translate(cq.Vector(0, 0, g["zt"] + jeu)),
    ]
    s = cq.Solid.makeLoft(fils, True)
    if trou:
        trou_s = cq.Solid.extrudeLinear(cq.Face.makeFromWires(fil_contour.scale(0.55)),
                                        cq.Vector(0, 0, z_colette + 0.3 * w_min + 50))
        s = s.fuse(trou_s.translate(cq.Vector(0, 0, -50)))
    return s


# ======================================================================= primitives
def griffe(p0, p1, diam):
    """Griffe : cylindre de p0 à p1 + boule au sommet."""
    p0, p1 = cq.Vector(*p0), cq.Vector(*p1)
    d = p1 - p0
    c = cq.Solid.makeCylinder(diam / 2, d.Length, p0, d.normalized())
    return c.fuse(cq.Solid.makeSphere(diam / 2, p1, angleDegrees1=-90, angleDegrees2=90))


def anneau_plat(r_int, r_ext, z0, h):
    return cq.Workplane("XY").workplane(offset=z0).circle(r_ext).circle(r_int).extrude(h).val()


def bague_contour(fil, demi_l, z0, h):
    """Rail suivant un contour : bande entre offset +demi_l et -demi_l, hauteur h."""
    ext = fil.offset2D(demi_l, "arc")[0]
    inn = fil.offset2D(-demi_l, "arc")[0]
    f = cq.Face.makeFromWires(ext, [inn])
    return cq.Solid.extrudeLinear(f, cq.Vector(0, 0, h)).translate(cq.Vector(0, 0, z0))


def fusion(solides):
    s = solides[0]
    if len(solides) > 1:
        s = s.fuse(*solides[1:]).clean()
    return s


def diam_griffe(d):
    return round(max(GRIFFE_MIN, 0.15 * d), 2)


# ======================================================================= têtes rondes
def tete_ronde(d, nb_griffes=4, style="panier", z_colette=0.4):
    """Tête à griffes pour brillant rond de diamètre d. style : 'panier' ou 'couronne'."""
    p = diam_griffe(d)
    g = geometrie_brillant(d, z_colette)
    Rp = d / 2 + 0.15 * p                 # axe des griffes (recouvrement 0,35 p du rondiste)
    z_haut = g["zgh"] + 0.35 * p          # centre de la boule de griffe
    a0 = 45.0 if nb_griffes == 4 else 0.0
    angles = [math.radians(a0 + 360.0 * i / nb_griffes) for i in range(nb_griffes)]
    pieces = []
    if style == "panier":
        for a in angles:
            c, s = math.cos(a), math.sin(a)
            pieces.append(griffe((Rp * c, Rp * s, 0), (Rp * c, Rp * s, z_haut), p))
        lr, hr = 0.8 * p, 0.7 * p
        pieces.append(anneau_plat(Rp - lr / 2, Rp + lr / 2, 0, hr))                       # base
        z_rail = max(hr + 0.3, g["zgb"] - 0.35 - hr)
        pieces.append(anneau_plat(Rp - lr / 2, Rp + lr / 2, z_rail, hr))                  # galerie
    else:  # couronne
        Rb = max(0.55 * Rp, p)
        for a in angles:
            c, s = math.cos(a), math.sin(a)
            zk = g["zgb"] - 0.2
            pieces.append(griffe((Rb * c, Rb * s, 0), (Rp * c, Rp * s, zk), p))
            pieces.append(griffe((Rp * c, Rp * s, zk), (Rp * c, Rp * s, z_haut), p))
            pieces.append(cq.Solid.makeSphere(p / 2, cq.Vector(Rb * c, Rb * s, 0)))
        pieces.append(anneau_plat(max(0.05, Rb - 0.45 * p), Rb + 0.45 * p, 0, 0.6 * p))
        # couronne conique ajourée sous le rondiste
        e = 0.55
        z1, z2 = 0.35 * g["zgb"], g["zgb"] - 0.3
        r1 = Rb + (Rp - Rb) * z1 / (g["zgb"] - 0.2)
        r2 = Rb + (Rp - Rb) * z2 / (g["zgb"] - 0.2)
        cone = cq.Solid.makeLoft([cq.Wire.makeCircle(r1 + e / 2, cq.Vector(0, 0, z1), cq.Vector(0, 0, 1)),
                                  cq.Wire.makeCircle(r2 + e / 2, cq.Vector(0, 0, z2), cq.Vector(0, 0, 1))], True)
        cone_i = cq.Solid.makeLoft([cq.Wire.makeCircle(r1 - e / 2, cq.Vector(0, 0, z1 - 0.01), cq.Vector(0, 0, 1)),
                                    cq.Wire.makeCircle(r2 - e / 2, cq.Vector(0, 0, z2 + 0.01), cq.Vector(0, 0, 1))], True)
        cour = cone.cut(cone_i)
        # fenêtres en ogive entre les griffes
        hf = (z2 - z1)
        for a in angles:
            am = a + math.pi / nb_griffes
            rf = min(0.42 * hf, 0.33 * 2 * math.pi * r2 / nb_griffes)
            cyl = cq.Solid.makeCylinder(rf, Rp * 2, cq.Vector(0, 0, (z1 + z2) / 2 + 0.15 * hf),
                                        cq.Vector(math.cos(am), math.sin(am), 0))
            cour = cour.cut(cyl)
        pieces.append(cour)
    tete = fusion(pieces)
    tete = tete.cut(fraise_siege_rond(d, z_colette)).clean()
    return tete, {"diam_pierre": d, "diam_griffe": p, "nb_griffes": nb_griffes, "style": style,
                  "z_colette": z_colette, **{k: round(v, 4) for k, v in g.items()}}


# ======================================================================= têtes de forme
def fil_ovale(L, W):
    return cq.Wire.makeEllipse(L / 2, W / 2, cq.Vector(0, 0, 0), cq.Vector(0, 0, 1), cq.Vector(1, 0, 0))


def fil_carre(s):
    h = s / 2
    return cq.Wire.makePolygon([cq.Vector(h, h, 0), cq.Vector(-h, h, 0), cq.Vector(-h, -h, 0),
                                cq.Vector(h, -h, 0)], close=True)


def fil_poire(L, W):
    """Poire : arc côté -X, pointe en +X, centrée sur la boîte englobante."""
    r = W / 2
    xc = -L / 2 + r
    xt = L / 2
    dd = xt - xc
    phi = math.acos(r / dd)
    pa = cq.Vector(xc + r * math.cos(phi), r * math.sin(phi), 0)
    pb = cq.Vector(xc + r * math.cos(phi), -r * math.sin(phi), 0)
    pm = cq.Vector(xc - r, 0, 0)
    tip = cq.Vector(xt, 0, 0)
    e1 = cq.Edge.makeThreePointArc(pa, pm, pb)
    e2 = cq.Edge.makeLine(pb, tip)
    e3 = cq.Edge.makeLine(tip, pa)
    return cq.Wire.assembleEdges([e1, e2, e3]), (xc, r, phi)


def tete_forme(forme, L, W, z_colette=0.4):
    """Tête 4 griffes (panier) pour ovale, princesse ou poire."""
    p = diam_griffe(W)
    g = geometrie_brillant(W, z_colette)
    z_haut = g["zgh"] + 0.35 * p
    pos = []
    if forme == "ovale":
        fil = fil_ovale(L, W)
        a, b = L / 2, W / 2
        for t in (40, 140, 220, 320):
            tt = math.radians(t)
            x, y = a * math.cos(tt), b * math.sin(tt)
            nx, ny = math.cos(tt) / a, math.sin(tt) / b
            nn = math.hypot(nx, ny)
            pos.append((x + 0.15 * p * nx / nn, y + 0.15 * p * ny / nn))
    elif forme == "princesse":
        fil = fil_carre(L)
        h = L / 2
        for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
            pos.append((sx * (h + 0.05 * p), sy * (h + 0.05 * p)))
    elif forme == "poire":
        fil, (xc, r, phi) = fil_poire(L, W)
        pos.append((L / 2 - 0.05 * p, 0))                 # griffe de pointe
        for ang in (180, 115, 245):
            aa = math.radians(ang)
            pos.append((xc + (r + 0.15 * p) * math.cos(aa), (r + 0.15 * p) * math.sin(aa)))
    else:
        raise ValueError(forme)
    pieces = [griffe((x, y, 0), (x, y, z_haut), p) for x, y in pos]
    lr, hr = 0.8 * p, 0.7 * p
    pieces.append(bague_contour(fil, lr / 2, 0, hr))
    z_rail = max(hr + 0.3, g["zgb"] - 0.35 - hr)
    pieces.append(bague_contour(fil, lr / 2, z_rail, hr))
    tete = fusion(pieces)
    tete = tete.cut(fraise_siege_contour(fil, W, z_colette)).clean()
    return tete, {"forme": forme, "longueur": L, "largeur": W, "diam_griffe": p,
                  "nb_griffes": len(pos), "z_colette": z_colette}


# ======================================================================= sertis clos
def serti_clos_rond(d, z_colette=0.4):
    paroi = max(PAROI_MIN, round(0.07 * d, 2))
    g = geometrie_brillant(d, z_colette)
    r_ext = d / 2 + JEU + paroi
    r_int = d / 2 - 0.38
    h = g["zgh"] + 0.3
    tube = anneau_plat(r_int, r_ext, 0, h)
    s = tube.cut(fraise_siege_rond(d, z_colette, trou=False)).clean()
    return s, {"diam_pierre": d, "paroi": paroi, "hauteur": round(h, 3), "z_colette": z_colette}


def serti_clos_ovale(L, W, z_colette=0.4):
    paroi = max(PAROI_MIN, round(0.07 * W, 2))
    g = geometrie_brillant(W, z_colette)
    fil = fil_ovale(L, W)
    h = g["zgh"] + 0.3
    ext = fil.offset2D(JEU + paroi, "arc")[0]
    inn = fil.offset2D(-0.38, "arc")[0]
    tube = cq.Solid.extrudeLinear(cq.Face.makeFromWires(ext, [inn]), cq.Vector(0, 0, h))
    s = tube.cut(fraise_siege_contour(fil, W, z_colette, trou=False)).clean()
    return s, {"longueur": L, "largeur": W, "paroi": paroi, "hauteur": round(h, 3),
               "z_colette": z_colette}


# ======================================================================= halo
def tete_halo(dc, ds, z_colette=0.4):
    tete, info = tete_ronde(dc, 4, "panier", z_colette)
    p = info["diam_griffe"]
    g = geometrie_brillant(dc, z_colette)
    Rh = dc / 2 + 0.65 * p + 0.1 + ds / 2
    n = int(2 * math.pi * Rh // (ds + 0.15))
    z_top = g["zgb"] - 0.1
    hp = 0.62 * ds + 0.35
    plaque = anneau_plat(dc / 2 + 0.1, Rh + ds / 2 + 0.35, z_top - hp, hp)
    gs = geometrie_brillant(ds, 0)
    zc_s = z_top - 0.05 - (gs["zgh"])           # haut du rondiste à 0,05 sous la surface
    perles, fraises = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        x, y = Rh * math.cos(a), Rh * math.sin(a)
        fraises.append(fraise_siege_rond(ds, 0, trou_prof=hp + 0.5).translate(cq.Vector(x, y, zc_s)))
        am = a + math.pi / n
        xm, ym = Rh * math.cos(am), Rh * math.sin(am)
        perles.append(griffe((xm, ym, z_top - 0.2), (xm, ym, z_top + 0.12 * ds), 0.8))
    halo = fusion([plaque] + perles)
    halo = halo.cut(cq.Compound.makeCompound(fraises)).clean()
    halo = halo.cut(fraise_siege_rond(dc, z_colette))
    s = tete.fuse(halo).clean()
    return s, {"diam_centre": dc, "diam_halo": ds, "nb_pierres_halo": n, "rayon_halo": round(Rh, 3),
               "diam_perles": 0.8, "diam_griffe": p}


# ======================================================================= alliances pavé
def alliance_pave(largeur, taille_fr, ds, mode="eternite", epaisseur=None):
    """mode 'eternite' (tour complet) ou 'demi-eternite' (moitié supérieure)."""
    t = epaisseur or (1.9 if largeur < 2.8 else 2.1)
    band, info = anneau("plat", largeur, taille_fr, t)
    ri, ro = info["rayon_int"], info["rayon_ext"]
    gs = geometrie_brillant(ds, 0)
    r_colette = ro - 0.08 - gs["zgh"]            # haut du rondiste 0,08 sous la surface
    pas = ds + 0.25
    n_tot = int(2 * math.pi * (ro - 0.08) // pas)
    da = 2 * math.pi / n_tot
    if mode == "eternite":
        angles = [i * da for i in range(n_tot)]
        angles_perles = [a + da / 2 for a in angles]
    else:
        n = n_tot // 2 + 1
        angles = [(i - (n - 1) / 2) * da for i in range(n)]
        angles_perles = [a + da / 2 for a in angles] + [angles[0] - da / 2]
    yb = min(ds / 2 + 0.12, largeur / 2 - 0.4)
    fr_base = fraise_siege_rond(ds, 0, trou_prof=3.0)
    fraises, perles = [], []
    for a in angles:
        fraises.append(fr_base.translate(cq.Vector(0, 0, r_colette)).rotate(
            cq.Vector(0, 0, 0), cq.Vector(0, 1, 0), math.degrees(a)))
    for a in angles_perles:
        for sy in (-1, 1):
            pl = griffe((0, sy * yb, ro - 0.3), (0, sy * yb, ro + 0.12 * ds), 0.8)
            perles.append(pl.rotate(cq.Vector(0, 0, 0), cq.Vector(0, 1, 0), math.degrees(a)))
    s = band.fuse(*perles).clean()
    s = s.cut(cq.Compound.makeCompound(fraises)).clean()
    return s, {"largeur": largeur, "epaisseur": t, "diam_pierres": ds, "nb_pierres": len(angles),
               "mode": mode, "rayon_int": round(ri, 3), "diam_perles": 0.8}


# ======================================================================= solitaire
def solitaire(d, nb_griffes, taille_fr, unitaire_pierre, f_echelle):
    """Anneau confort 2 mm + tête couronne fusionnée ; retourne (metal, pierre, info)."""
    band, ib = anneau("confort", 2.0, taille_fr, 1.6)
    ro = ib["rayon_ext"]
    zc = 0.45
    tete, it = tete_ronde(d, nb_griffes, "couronne", zc)
    p = it["diam_griffe"]
    Rb = max(0.55 * (d / 2 + 0.15 * p), p)
    z_base = ro - 0.25
    # plateau de liaison tête / anneau
    pied = cq.Solid.makeCylinder(Rb + 0.45 * p, 0.6 * p + 0.25 + 0.6, cq.Vector(0, 0, -0.6 - 0.25))
    tete = tete.fuse(pied).translate(cq.Vector(0, 0, z_base))
    metal = band.fuse(tete).clean()
    metal = metal.cut(fraise_siege_rond(d, z_base + zc, trou=False)).clean()
    # puits de lumière limité au pied (ne traverse pas l'anneau)
    metal = metal.cut(cq.Solid.makeCylinder(0.28 * d, z_base + zc - ro + 0.3 * d,
                                            cq.Vector(0, 0, ro + 0.02))).clean()
    pierre = unitaire_pierre.scale(f_echelle).translate(cq.Vector(0, 0, z_base + zc))
    return metal, pierre, {"diam_pierre": round(d, 3), "nb_griffes": nb_griffes,
                           "rayon_int": round(ib["rayon_int"], 3), "diam_griffe": p}
