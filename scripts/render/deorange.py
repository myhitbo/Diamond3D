# Retouche des rendus Cycles : les reflets orange/rouges saturés (studio) ramenés vers la teinte de l’or (40°) et désaturés.
# Usage : python3 scripts/render/deorange.py <entrée.webp> <sortie.webp> [désaturation, 0,45 pour l’or, 0,95 pour un métal blanc]
# Après une retouche, donner un nouveau nom au fichier (cache de l’optimiseur d’images indexé par l’adresse).
import sys, numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); a = np.asarray(im).astype(np.float32) / 255
rgb, al = a[..., :3], a[..., 3:]
hsv = np.asarray(Image.fromarray((rgb * 255).astype(np.uint8)).convert('HSV')).astype(np.float32)
h = hsv[..., 0] * 360 / 255; s = hsv[..., 1] / 255; v = hsv[..., 2] / 255
# orange/rouge saturé : teinte < 30° (ou > 340°), saturation forte
hh = np.where(h > 300, h - 360, h)
w = np.clip((32 - hh) / 14, 0, 1) * np.clip((s - 0.45) / 0.25, 0, 1) * (hh > -40)
print('pixels touchés', int((w > 0.05).sum()), 'sur', int((al[..., 0] > 0.1).sum()))
target_h = 40.0
nh = hh * (1 - w) + target_h * w
ns = s * (1 - float(sys.argv[3] if len(sys.argv) > 3 else 0.45) * w)
hsv2 = np.stack([(nh % 360) / 360 * 255, ns * 255, v * 255], -1).clip(0, 255).astype(np.uint8)
out = np.asarray(Image.fromarray(hsv2, 'HSV').convert('RGB'))
res = np.concatenate([out, (al * 255).astype(np.uint8)], -1)
Image.fromarray(res, 'RGBA').save(dst, 'WEBP', quality=90, method=6)
