#!/usr/bin/env python3
"""Mesure les gabarits de taille de bague produits par scripts/guides/ring-gauge.ts.

    pip install pymupdf        (dans un environnement à part : rien n'est ajouté au projet)
    python3 scripts/guides/verify_ring_gauge.py [dossier]      par défaut docs/atelier/gabarit

Pour chaque PDF : une seule page au format A4 ; 27 disques, de la taille 44 à la taille 70, chacun au diamètre
taille / π à 0,02 mm près ; un trait de 50 mm ; un cadre de carte bancaire de 85,60 × 53,98 mm ; rien à moins de 10 mm
du bord de la feuille (marge non imprimable des imprimantes). Sort avec le code 1 au premier écart.

Les cotes sont lues dans les tracés du PDF (points typographiques, 72 par pouce), pas sur une image : la mesure ne
dépend d'aucune résolution.
"""
import math
import sys
from pathlib import Path

import pymupdf

MM = 25.4 / 72
SIZES = list(range(44, 71))
TOLERANCE_MM = 0.02
DISC_FILL = (0xE3 / 255, 0xD6 / 255, 0xB8 / 255)
INK = (0x1F / 255, 0x1C / 255, 0x18 / 255)
CARD = (85.6, 53.98)
# Le cadre de carte est un trait pointillé de 0,2 mm : Chromium l'écrit dans le PDF comme une forme pleine, dont la boîte
# déborde d'une demi-épaisseur de chaque côté.
CARD_STROKE_MM = 0.2
LINE_MM = 50.0
SAFE_MARGIN_MM = 10.0


def close(a: float, b: float, tol: float = TOLERANCE_MM) -> bool:
    return abs(a - b) <= tol


def check(path: Path) -> list[str]:
    errors: list[str] = []
    doc = pymupdf.open(path)
    if doc.page_count != 1:
        errors.append(f'{doc.page_count} pages au lieu d’une')
    page = doc[0]
    width, height = page.rect.width * MM, page.rect.height * MM
    if not (close(width, 210, 0.2) and close(height, 297, 0.2)):
        errors.append(f'format {width:.2f} × {height:.2f} mm au lieu de 210 × 297')

    discs: list[tuple[float, float, float]] = []  # diamètre, x du centre, y du centre (mm)
    lines: list[tuple[float, float]] = []  # longueur, épaisseur
    frames: list[tuple[float, float]] = []
    left = top = float('inf')
    right = bottom = 0.0
    for d in page.get_drawings():
        r = d['rect']
        w, h = r.width * MM, r.height * MM
        left, top = min(left, r.x0 * MM), min(top, r.y0 * MM)
        right, bottom = max(right, r.x1 * MM), max(bottom, r.y1 * MM)
        fill = d.get('fill')
        same = lambda a, b: all(abs(x - y) < 0.01 for x, y in zip(a, b))  # noqa: E731
        if fill and same(fill, DISC_FILL) and close(w, h, 0.01):
            discs.append((w, (r.x0 + r.x1) / 2 * MM, (r.y0 + r.y1) / 2 * MM))
        elif fill and same(fill, INK) and w > 60 and h > 40:
            frames.append((w - CARD_STROKE_MM, h - CARD_STROKE_MM))
        elif d.get('color') and not fill:
            stroke = (d.get('width') or 0) * MM
            if h < 0.01 and w > 20:
                lines.append((w, stroke))

    # Disques : rangés par rangs (y) puis de la plus petite à la plus grande taille.
    discs.sort(key=lambda t: t[0])
    if len(discs) != len(SIZES):
        errors.append(f'{len(discs)} disques au lieu de {len(SIZES)}')
    for size, (diameter, _, _) in zip(SIZES, discs):
        expected = size / math.pi
        if not close(diameter, expected):
            errors.append(f'taille {size} : disque de {diameter:.3f} mm au lieu de {expected:.3f}')
    worst = max((abs(d - s / math.pi) for s, (d, _, _) in zip(SIZES, discs)), default=0)

    scale = [w for w, _ in lines if close(w, LINE_MM, 0.5)]
    if len(scale) != 1 or not close(scale[0], LINE_MM):
        errors.append(f'trait de contrôle : {scale} au lieu d’un trait de {LINE_MM} mm')
    if len(frames) != 1 or not (close(frames[0][0], CARD[0]) and close(frames[0][1], CARD[1])):
        errors.append(f'cadre de carte : {frames} au lieu de {CARD[0]} × {CARD[1]} mm')

    margins = (left, top, width - right, height - bottom)
    if min(margins) < SAFE_MARGIN_MM:
        errors.append(f'un tracé à {min(margins):.1f} mm du bord (marges : {", ".join(f"{m:.1f}" for m in margins)})')

    print(
        f'{path.name} : {width:.2f} × {height:.2f} mm ; {len(discs)} disques, écart maximal {worst * 1000:.1f} µm ; '
        f'trait {scale[0]:.3f} mm ; cadre {frames[0][0]:.3f} × {frames[0][1]:.3f} mm ; tracés à {min(margins):.1f} mm du bord au plus près'
        if scale and frames
        else f'{path.name} : mesures incomplètes'
    )
    return errors


def main() -> int:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'docs' / 'atelier' / 'gabarit'
    files = sorted(folder.glob('*.pdf'))
    if not files:
        print(f'Aucun PDF dans {folder}')
        return 1
    failed = False
    for f in files:
        for e in check(f):
            failed = True
            print(f'  ÉCART, {f.name} : {e}')
    print('ÉCARTS : voir ci-dessus' if failed else f'{len(files)} gabarits conformes')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
