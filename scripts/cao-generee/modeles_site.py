import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cadquery as cq
import geo_bagues as gb
import geo_pierres as gp
OUT = sys.argv[2] if len(sys.argv) > 2 else 'cao-out'
os.makedirs(OUT, exist_ok=True)
u = gp.pierre_unitaire('brillant-rond')[0]

TOL, ANG = float(os.environ.get('TOL', '0.01')), float(os.environ.get('ANG', '0.15'))

def stl(shape, path):
    # Maillage face par face, avec normales lissées à l'intérieur de chaque face seulement : les arêtes vives de la CAO restent
    # vives (un lissage global les noircit en dents de scie). Fichier binaire : nb de triangles, puis 9 positions et 9 normales.
    import numpy as np
    P, N = [], []
    for f in shape.Faces():
        vs, ts = f.tessellate(TOL, ANG)
        if not ts: continue
        v = np.array([[p.x, p.y, p.z] for p in vs]); t = np.array(ts)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        vn = np.zeros_like(v)
        for k in range(3): np.add.at(vn, t[:, k], fn)
        vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
        # orientation : la normale de face OCC peut être inversée (face REVERSED)
        if f.wrapped.Orientation().name == 'TopAbs_REVERSED': t = t[:, ::-1]; vn = -vn
        P.append(v[t].reshape(-1, 9)); N.append(vn[t].reshape(-1, 9))
    P = np.concatenate(P).astype('<f4'); N = np.concatenate(N).astype('<f4')
    with open(path.replace('.stl', '.bin'), 'wb') as fh:
        fh.write(np.uint32(len(P)).tobytes()); fh.write(P.tobytes()); fh.write(N.tobytes())

def solitaire(nb, ct, name):
    _, f = gp.pierre_pour_carats(u, ct)
    metal, pierre, i = gb.solitaire(f, nb, 54, u, f)
    stl(metal, f'{OUT}/{name}__metal.stl'); stl(pierre, f'{OUT}/{name}__gems.stl'); return i

def pave(mode, l, ds, name):
    s, i = gb.alliance_pave(l, 54, ds, mode)
    # pierres aux sièges : mêmes angles et même rayon que les fraises du générateur
    t = 1.9 if l < 2.8 else 2.1
    _, info = gb.anneau('plat', l, 54, t); ro = info['rayon_ext']
    gs = gb.geometrie_brillant(ds, 0); r_colette = ro - 0.08 - gs['zgh']
    n_tot = int(2 * math.pi * (ro - 0.08) // (ds + 0.25)); da = 2 * math.pi / n_tot
    if mode == 'eternite': angles = [k * da for k in range(n_tot)]
    else:
        n = n_tot // 2 + 1; angles = [(k - (n - 1) / 2) * da for k in range(n)]
    assert len(angles) == i['nb_pierres']
    p = u.scale(ds)
    stones = [p.translate(cq.Vector(0, 0, r_colette)).rotate(cq.Vector(0,0,0), cq.Vector(0,1,0), math.degrees(a)) for a in angles]
    stl(s, f'{OUT}/{name}__metal.stl'); stl(cq.Compound.makeCompound(stones), f'{OUT}/{name}__gems.stl')
    # contrôle : aucune pierre ne traverse le métal
    inter = s.intersect(cq.Compound.makeCompound(stones)).Volume()
    return dict(i, interference_mm3=round(inter, 5))

def band(profil, l, name):
    s, i = gb.anneau(profil, l, 54); stl(s, f'{OUT}/{name}__metal.stl'); return i

which = sys.argv[1]
r = {
 'sol4': lambda: solitaire(4, 1.0, 'solitaire-4-griffes'),
 'sol6': lambda: solitaire(6, 1.0, 'solitaire-6-griffes'),
 'demi': lambda: pave('demi-eternite', 2.5, 1.5, 'alliance-demi-eternite'),
 'eter': lambda: pave('eternite', 2.5, 1.5, 'alliance-eternite'),
 'confort': lambda: band('confort', 4, 'alliance-confort'),
 'demijonc': lambda: band('demi-jonc', 3, 'alliance-demi-jonc'),
}[which]()
print(which, json.dumps(r, default=str))
