# Retouche des rendus Cycles : les reflets orange/rouges saturés (studio) ramenés vers la teinte de l’or (40°) et désaturés.
# Usage : python3 scripts/render/deorange.py <entrée.webp> <sortie.webp> [plafond de saturation, 0,68 par défaut]
# Après une retouche, donner un nouveau nom au fichier (cache de l’optimiseur d’images indexé par l’adresse).
# Version 2 (7/12) : toute teinte sous 35° ramenée vers celle de l’anneau, saturation plafonnée, reflets roses des diamants neutralisés. Partir du rendu d’origine (historique git).
import sys, numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
cap = float(sys.argv[3]) if len(sys.argv) > 3 else 0.68
im = Image.open(src).convert('RGBA'); al = np.asarray(im)[..., 3:]
hsv = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32)
h = hsv[..., 0] * 360 / 255; s = hsv[..., 1] / 255; v = hsv[..., 2]
hh = np.where(h > 300, h - 360, h)
# teintes orange et rouges (< 35°) ramenées vers la teinte de l'anneau (35°) ; plus elles sont saturées, plus elles bougent
pull = np.clip((35 - hh) / 20, 0, 1) * np.clip((s - 0.2) / 0.3, 0, 1)
nh = hh + (35 - hh) * np.clip(pull * 1.2, 0, 1) * (hh > -60)
# saturation plafonnée en douceur au niveau de l'anneau (genou à cap - 0,1)
k = cap - 0.1
ns = np.where(s > k, k + (s - k) / (1 + (s - k) / 0.1) , s)
# pixels orange restants : un peu plus ternes
ns = ns * (1 - 0.35 * np.clip((32 - nh) / 10, 0, 1) * (s > 0.4))
# diamants : reflets roses ou pêche clairs ramenés vers le neutre
bright = np.clip((v / 255 - 0.6) / 0.2, 0, 1) * (s < 0.45) * (hh < 30)
ns = ns * (1 - 0.6 * bright)
out = np.stack([(nh % 360) / 360 * 255, ns.clip(0, 1) * 255, v], -1).clip(0, 255).astype(np.uint8)
rgb = np.asarray(Image.fromarray(out, 'HSV').convert('RGB'))
Image.fromarray(np.concatenate([rgb, al], -1), 'RGBA').save(dst, 'WEBP', quality=90, method=6)
