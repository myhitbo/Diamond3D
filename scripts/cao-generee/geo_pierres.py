#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
geo_pierres.py - Pierres facettées en solides B-rep polyédriques (CadQuery/OCCT).

Licence : CC0 1.0 (domaine public). Auteur : Diamond3D (généré), 2026.
Code original : chaque pierre est l'intersection convexe de demi-espaces
(un plan par facette). Les sommets sont obtenus par intersection de demi-espaces
(scipy), puis chaque facette devient une face plane OCCT ; les faces sont cousues
en coque fermée puis en solide.

Repère des pierres : axe Z vers le haut (table en haut), colette (culet) à l'origine
z = 0, unités mm. Pour les tailles allongées, la grande dimension est selon X.
"""
import math
import numpy as np
from scipy.spatial import cKDTree
import cadquery as cq

DENSITE_DIAMANT = 3.52          # g/cm3
MG_PAR_CT = 200.0               # 1 ct = 0,2 g


def volume_cible_mm3(ct):
    """Volume (mm3) d'un diamant de ct carats."""
    return ct * MG_PAR_CT / 1000.0 / DENSITE_DIAMANT * 1000.0


# --------------------------------------------------------------------- polyèdre
def polyedre_depuis_plans(plans, interieur=(0.0, 0.0, 0.0)):
    """plans : liste (nom, n(3), p(3)) ; demi-espace conservé n.(x-p) <= 0.
    Retourne (cq.Solid, liste des noms de facettes actives)."""
    N = np.array([np.asarray(n, float) / np.linalg.norm(n) for _, n, _ in plans])
    P = np.array([np.asarray(p, float) for _, _, p in plans])
    D = np.einsum('ij,ij->i', N, P)
    # énumération exacte des sommets : intersection de tous les triplets de plans,
    # on garde les points qui respectent tous les demi-espaces
    from itertools import combinations
    tri = np.array(list(combinations(range(len(N)), 3)))
    A = N[tri]                                   # (m,3,3)
    b = D[tri]                                   # (m,3)
    det = np.linalg.det(A)
    ok = np.abs(det) > 1e-10
    X = np.linalg.solve(A[ok], b[ok][..., None])[..., 0]
    echelle = np.max(np.abs(P)) + 1.0
    dedans = np.all(X @ N.T - D <= 1e-9 * echelle, axis=1)
    X = X[dedans]
    tree = cKDTree(X)
    groupe = np.arange(len(X))
    for i, j in sorted(tree.query_pairs(1e-8 * echelle)):
        gi, gj = groupe[i], groupe[j]
        if gi != gj:
            groupe[groupe == gj] = gi
    Vu = np.array([X[groupe == g].mean(axis=0) for g in np.unique(groupe)])
    echelle = np.max(np.abs(Vu)) + 1.0
    faces, actives = [], []
    for k, (nom, _, _) in enumerate(plans):
        d = Vu @ N[k] - D[k]
        ids = np.where(np.abs(d) < 1e-7 * echelle)[0]
        if len(ids) < 3:
            continue
        n = N[k]
        pts = Vu[ids]
        pts = pts - np.outer(pts @ n - D[k], n)   # projection exacte sur le plan
        c = pts.mean(axis=0)
        a = np.cross(n, [0, 0, 1]) if abs(n[2]) < 0.9 else np.cross(n, [1, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(n, a)
        ang = np.arctan2((pts - c) @ b, (pts - c) @ a)
        pts = pts[np.argsort(ang)]
        # surface du polygone : on écarte les facettes dégénérées
        aire = 0.5 * np.linalg.norm(sum(np.cross(pts[i] - c, pts[(i + 1) % len(pts)] - c)
                                        for i in range(len(pts))))
        if aire < 1e-9 * echelle ** 2:
            continue
        w = cq.Wire.makePolygon([cq.Vector(*p) for p in pts], close=True)
        faces.append(cq.Face.makeFromWires(w))
        actives.append(nom)
    coque = cq.Shell.makeShell(faces)
    solide = cq.Solid.makeSolid(coque)
    if solide.Volume() < 0:
        solide = cq.Solid(solide.wrapped.Reversed())
    return solide, actives


# --------------------------------------------------------------------- contours
def contour_rond(nb=720):
    t = np.linspace(0, 2 * math.pi, nb, endpoint=False)
    return np.c_[0.5 * np.cos(t), 0.5 * np.sin(t)]


def contour_ovale(ratio, nb=720):
    """Ovale : largeur 1 (Y), longueur ratio (X)."""
    t = np.linspace(0, 2 * math.pi, nb, endpoint=False)
    return np.c_[0.5 * ratio * np.cos(t), 0.5 * np.sin(t)]


def contour_marquise(ratio, nb=720):
    """Marquise : intersection de deux disques (vesica), longueur ratio, largeur 1."""
    L, W = ratio / 2.0, 0.5
    R = (L * L + W * W) / (2 * W)          # rayon des arcs
    cy = R - W
    th = math.asin(L / R)
    t1 = np.linspace(-th, th, nb // 2, endpoint=False)
    haut = np.c_[R * np.sin(t1), -cy + R * np.cos(t1)]
    bas = np.c_[-R * np.sin(t1), cy - R * np.cos(t1)]
    return np.vstack([haut[::-1], bas[::-1]])[::-1]


def contour_poire(ratio, nb=720):
    """Poire : demi-disque (côté -X) + deux tangentes vers la pointe (+X).
    Longueur ratio, largeur 1, centrée sur la boîte englobante."""
    r = 0.5
    L = ratio
    xc = -L / 2 + r                       # centre de l'arc
    xt = L / 2                            # pointe
    dd = xt - xc
    phi = math.acos(r / dd)               # angle du point de tangence
    a = np.linspace(phi, 2 * math.pi - phi, int(nb * 0.7))
    arc = np.c_[xc + r * np.cos(a), r * np.sin(a)]
    p1 = arc[-1]
    p0 = arc[0]
    s1 = np.linspace(0, 1, int(nb * 0.15), endpoint=False)
    l1 = p1 + (np.array([xt, 0]) - p1) * s1[:, None]
    l2 = np.array([xt, 0]) + (p0 - np.array([xt, 0])) * s1[:, None]
    pts = np.vstack([arc, l1, l2])
    return pts


def contour_coussin(ratio=1.0, k=0.28, nb=720):
    """Coussin : superellipse (exposant 2.6) légèrement bombée."""
    t = np.linspace(0, 2 * math.pi, nb, endpoint=False)
    e = 2.0 / 2.6
    x = 0.5 * ratio * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** e
    y = 0.5 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** e
    return np.c_[x, y]


def _rayon_contour(contour, theta):
    """Point du contour dans la direction polaire theta + normale extérieure."""
    d = np.array([math.cos(theta), math.sin(theta)])
    n = len(contour)
    meilleur = None
    for i in range(n):
        a, b = contour[i], contour[(i + 1) % n]
        e = b - a
        M = np.array([d, -e]).T
        det = np.linalg.det(M)
        if abs(det) < 1e-14:
            continue
        s, u = np.linalg.solve(M, a)
        if s > 0 and -1e-9 <= u <= 1 + 1e-9:
            if meilleur is None or s < meilleur[0]:
                nrm = np.array([e[1], -e[0]])
                nrm /= np.linalg.norm(nrm)
                if nrm @ d < 0:
                    nrm = -nrm
                meilleur = (s, a + u * e, nrm, i)
    return meilleur


def _point_normale(contour, theta, lisse=6):
    s, p, nrm, i = _rayon_contour(contour, theta)
    # normale lissée sur quelques segments voisins (sauf pointes)
    n = len(contour)
    acc = np.zeros(2)
    for k in range(-lisse, lisse + 1):
        a, b = contour[(i + k) % n], contour[(i + k + 1) % n]
        e = b - a
        acc += np.array([e[1], -e[0]]) / (np.linalg.norm(e) + 1e-15)
    acc /= np.linalg.norm(acc)
    if acc @ nrm < 0.9:      # pointe : on garde la direction polaire
        acc = np.array([math.cos(theta), math.sin(theta)])
    return p, acc


# --------------------------------------------------------------------- brillant
def plans_brillant(contour, table=0.57, couronne=34.5, pavillon=40.75, rondiste=0.03,
                   ang_demi_sup=40.5, ang_etoile=23.0, ang_demi_inf=41.3, nb_rondiste=64):
    """Patron brillant 57 facettes posé sur un contour convexe de largeur 1.
    Plan de rondiste médian à z = 0. Retourne (plans, z_table, z_colette)."""
    tc, tp = math.tan(math.radians(couronne)), math.tan(math.radians(pavillon))
    zgh, zgb = rondiste / 2, -rondiste / 2
    hauteur_couronne = (0.5 - table / 2) * tc
    zt = zgh + hauteur_couronne
    plans = [("table", (0, 0, 1), (0, 0, zt))]

    def plan_incline(nom, theta, alpha, z0, haut=True):
        p, nrm = _point_normale(contour, theta)
        sa, ca = math.sin(math.radians(alpha)), math.cos(math.radians(alpha))
        n = (sa * nrm[0], sa * nrm[1], ca if haut else -ca)
        return (nom, n, (p[0], p[1], z0))

    # rondiste
    for k in range(nb_rondiste):
        th = 2 * math.pi * k / nb_rondiste
        p, nrm = _point_normale(contour, th)
        plans.append((f"rondiste{k:02d}", (nrm[0], nrm[1], 0), (p[0], p[1], 0)))
    for k in range(8):
        th = math.radians(45 * k)
        plans.append(plan_incline(f"bezel{k}", th, couronne, zgh))
        plans.append(plan_incline(f"pav_principal{k}", th, pavillon, zgb, haut=False))
        # étoile : passe par le milieu de l'arête de table
        th_e = math.radians(45 * k + 22.5)
        p, nrm = _point_normale(contour, th_e)
        p_b, _ = _point_normale(contour, th)
        # sommet de table sur l'azimut du bezel (rayon réduit du même facteur)
        sa, ca = math.sin(math.radians(ang_etoile)), math.cos(math.radians(ang_etoile))
        r_table = table / 2 * math.cos(math.radians(22.5))
        pt = np.array(p) / np.linalg.norm(p) * r_table * (np.linalg.norm(p) / 0.5)
        plans.append((f"etoile{k}", (sa * nrm[0], sa * nrm[1], ca), (pt[0], pt[1], zt)))
        for s in (-1, 1):
            th_h = math.radians(45 * k + 22.5 + s * 11.25)
            plans.append(plan_incline(f"demi_sup{k}{'ab'[s > 0]}", th_h, ang_demi_sup, zgh))
            plans.append(plan_incline(f"demi_inf{k}{'ab'[s > 0]}", th_h, ang_demi_inf, zgb,
                                      haut=False))
    z_colette = zgb - 0.5 * tp   # approx. (rond)
    return plans, zt, z_colette


def plans_degres(L, W, coin=0.12, table=0.62, rondiste=0.03, couronne=(48, 38, 28),
                 pavillon=(50, 42, 35), prof_pav=0.62):
    """Taille émeraude (à degrés), rectangle à pans coupés, longueur L (X), largeur W (Y)."""
    pts2 = []
    c = coin * W
    hx, hy = L / 2, W / 2
    # 8 côtés : normales et points
    cotes = [((1, 0), (hx, 0)), ((-1, 0), (-hx, 0)), ((0, 1), (0, hy)), ((0, -1), (0, -hy))]
    for sx in (1, -1):
        for sy in (1, -1):
            n = np.array([sx, sy]) / math.sqrt(2)
            cotes.append(((n[0], n[1]), (sx * (hx - c), sy * hy)))
    zgh, zgb = rondiste * W / 2, -rondiste * W / 2
    plans = []
    for i, (n, p) in enumerate(cotes):
        plans.append((f"rondiste{i}", (n[0], n[1], 0), (p[0], p[1], 0)))
    # couronne : 3 rangées ; chaque rangée retrait égal jusqu'à la table
    retrait_total = (1 - table) * W / 2
    z = zgh
    for r, ang in enumerate(couronne):
        dr = retrait_total / len(couronne)
        for i, (n, p) in enumerate(cotes):
            a = math.radians(ang)
            q = np.array(p) - np.array(n) * dr * r
            plans.append((f"couronne{r}_{i}", (math.sin(a) * n[0], math.sin(a) * n[1], math.cos(a)),
                          (q[0], q[1], z)))
        z += dr * math.tan(math.radians(ang))
    plans.append(("table", (0, 0, 1), (0, 0, z)))
    zt = z
    # pavillon : 3 rangées jusqu'à une arête de colette
    z = zgb
    retrait = W / 2 * 0.92
    for r, ang in enumerate(pavillon):
        dr = retrait / len(pavillon)
        for i, (n, p) in enumerate(cotes):
            a = math.radians(ang)
            q = np.array(p) - np.array(n) * dr * r
            plans.append((f"pavillon{r}_{i}", (math.sin(a) * n[0], math.sin(a) * n[1], -math.cos(a)),
                          (q[0], q[1], z)))
        z -= dr * math.tan(math.radians(ang))
    return plans, zt, z


def plans_princesse(s=1.0, table=0.66, rondiste=0.03, couronne=(38, 26), pavillon=(42, 46, 50)):
    """Princesse (carré) : couronne à 2 rangées + pavillon à chevrons (3 rangées
    tournées de 0 / ±(petit angle) pour donner l'effet chevrons)."""
    h = s / 2
    plans = []
    nrm4 = [(1, 0), (0, 1), (-1, 0), (0, -1)]
    for i, n in enumerate(nrm4):
        plans.append((f"rondiste{i}", (n[0], n[1], 0), (n[0] * h, n[1] * h, 0)))
    zgh, zgb = rondiste * s / 2, -rondiste * s / 2
    # coins légèrement abattus (protection)
    for i, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        n = np.array([sx, sy]) / math.sqrt(2)
        plans.append((f"coin{i}", (n[0], n[1], 0), tuple(n * h * math.sqrt(2) * 0.985) + (0,)))
    retrait = (1 - table) * s / 2
    z = zgh
    for r, ang in enumerate(couronne):
        dr = retrait / len(couronne)
        a = math.radians(ang)
        for i, n in enumerate(nrm4):
            q = np.array(n) * (h - dr * r)
            plans.append((f"couronne{r}_{i}", (math.sin(a) * n[0], math.sin(a) * n[1], math.cos(a)),
                          (q[0], q[1], z)))
        z += dr * math.tan(a)
    plans.append(("table", (0, 0, 1), (0, 0, z)))
    zt = z
    # pavillon : chevrons = plans tournés de ±delta autour de chaque normale
    for r, (ang, dz) in enumerate(zip(pavillon, (0.0, 0.12, 0.30))):
        a = math.radians(ang)
        for i, n in enumerate(nrm4):
            base = math.atan2(n[1], n[0])
            rots = [0.0] if r == 0 else [-math.radians(20), math.radians(20)]
            for j, dt in enumerate(rots):
                m = (math.cos(base + dt), math.sin(base + dt))
                q = np.array(n) * h * (1 - dz)
                zq = zgb - h * dz * math.tan(math.radians(pavillon[0]))
                plans.append((f"pavillon{r}_{i}_{j}",
                              (math.sin(a) * m[0], math.sin(a) * m[1], -math.cos(a)),
                              (q[0], q[1], zq)))
    return plans, zt, None


# --------------------------------------------------------------------- façade
def pierre_unitaire(taille, ratio=1.0):
    """Pierre de largeur 1 (sauf degrés/princesse : largeur 1 aussi)."""
    if taille == "brillant-rond":
        plans, zt, _ = plans_brillant(contour_rond())
    elif taille == "ovale":
        plans, zt, _ = plans_brillant(contour_ovale(ratio))
    elif taille == "marquise":
        plans, zt, _ = plans_brillant(contour_marquise(ratio), ang_demi_sup=41, ang_demi_inf=42.5)
    elif taille == "poire":
        plans, zt, _ = plans_brillant(contour_poire(ratio), ang_demi_sup=41, ang_demi_inf=42.5)
    elif taille == "coussin":
        plans, zt, _ = plans_brillant(contour_coussin(ratio))
    elif taille == "emeraude":
        plans, zt, _ = plans_degres(ratio, 1.0)
    elif taille == "princesse":
        plans, zt, _ = plans_princesse()
    else:
        raise ValueError(taille)
    solide, actives = polyedre_depuis_plans(plans)
    bb = solide.BoundingBox()
    # colette à l'origine, centrée en XY sur la boîte englobante
    solide = solide.translate(cq.Vector(-(bb.xmin + bb.xmax) / 2, -(bb.ymin + bb.ymax) / 2, -bb.zmin))
    return solide, actives


def mise_a_echelle(solide, f):
    return solide.scale(f)


def pierre_pour_carats(unitaire, ct):
    """Met à l'échelle une pierre unitaire pour que son volume corresponde à ct carats."""
    f = (volume_cible_mm3(ct) / unitaire.Volume()) ** (1.0 / 3.0)
    return unitaire.scale(f), f


def facettes_brillant(actives):
    """Nombre de facettes hors rondiste."""
    return len([a for a in actives if not a.startswith("rondiste")])


if __name__ == "__main__":
    s, act = pierre_unitaire("brillant-rond")
    bb = s.BoundingBox()
    print("valide", s.isValid(), "vol", s.Volume(), "facettes", facettes_brillant(act),
          "rondiste", len(act) - facettes_brillant(act), "h", bb.zlen, "d", bb.xlen)
    for ct in (0.25, 1.0):
        p, f = pierre_pour_carats(s, ct)
        print(ct, "ct -> diametre", round(f, 3), "mm, vol", round(p.Volume(), 3),
              "cible", round(volume_cible_mm3(ct), 3))
