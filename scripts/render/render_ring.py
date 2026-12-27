"""Rendus photoréalistes (Blender Cycles) du modèle réel, pour les images du site.

Le modèle rendu est celui du configurateur (`public/models/ring-001/ring-001.glb`, décompressé par
`scripts/render/decode-web-glb.mjs`) : maillage de rendu du fichier de fabrication (Ring.3dm), simplifié à 0,02 mm au plus,
avec les retouches web demandées par l'atelier (griffes rabattues, « 8 » supprimés : écart volontaire de quelques dixièmes
de millimètre à l'extrémité des griffes). Aucune pièce n'est ajoutée ni
redessinée. Le maillage dense, retouché par les mêmes scripts, ne convient pas : la perle des deux griffes de pointe de la
marquise y reste en l'air. Comme dans KeyShot ou Matrix, les arêtes vives de la CAO sont adoucies au rendu seulement (nœud
Bevel, rayon de l'ordre d'un polissage) : la géométrie n'est pas modifiée.

Prérequis : `pip install bpy==5.3.0` (Python 3.13, environnement séparé conseillé : la roue pèse 430 Mo).

Usage :
  node scripts/render/decode-web-glb.mjs public/models/ring-001/ring-001.glb <dir>/ring-001.glb
  python scripts/render/render_ring.py <dir>/ring-001.glb <dossier des PNG> [vue…] [--samples N] [--scale S] [--studio NOM]
  node scripts/render/to-webp.mjs <dossier des PNG>
Vues : voir SHOTS. Sortie : PNG RVBA (fond transparent, ombre portée conservée par un « attrapeur d'ombre »). Réglages du
site : --samples 128, --scale 0,8 (premier écran, gros plan, solitaire) et 0,75 (les quatre métaux) ; 4 à 9 min par image
sur 4 cœurs. Or jaune : passer ensuite le PNG par deorange.py (reflets pêche de la galerie). Or rose : jamais (deorange.py
ramène toute teinte sous 35° vers le jaune). Calage d'une couleur : --f0 métal=r,g,b, --gain métal=g, --bounce métal=s.
"""

import math
import sys
import time

import bpy
from mathutils import Matrix, Vector

# Couleurs de réflectance (F0) en linéaire. Or blanc et platine : partis des mesures publiées du rhodium (or blanc rhodié) et du
# platine, éclaircis le 27/12 avec un gain modéré pour tenir à côté des ors recalés (sans photo de référence : réglage à l'œil,
# l'or blanc en blanc froid et neutre, le platine un peu plus gris et plus chaud).
# Or jaune et or rose : calés le 19/12 sur le configurateur (couleurs réglées le 16/12 sur des photos de bagues réelles et
# validées par le propriétaire). Cible : teinte et chroma médianes OKLCH des pixels de métal des images fixes de ring-001
# en 18 carats (`public/images/affiches/`), or jaune 81–82° et 0,08, or rose 52° et 0,05 ; mesure des aperçus et réglages
# essayés dans CHANGELOG.md (19/12). Avant : or jaune (1,0, 0,70, 0,30), or rose (0,98, 0,60, 0,45), sans gain ni rebond.
METALS = {
    'yellow-18k': (1.0, 0.64, 0.11),
    'white-18k': (0.86, 0.86, 0.86),
    'rose-18k': (1.0, 0.50, 0.29),
    'platinum': (0.72, 0.69, 0.64),
    # Argent 925 (27/12, demande du propriétaire ; l'atelier ne le travaille pas : image de comparaison, pas sur le site) :
    # le plus clair des métaux blancs, à peine chaud.
    'silver-925': (0.95, 0.94, 0.90),
}

# Force des reflets du métal (1 : physique). Comme `gain` dans `render` de src/config/metals.ts (configurateur) : au-dessus
# de 1, les reflets les plus clairs passent au blanc par le rendu tonal, comme sur les photos de bagues réelles.
GAIN = {'yellow-18k': 1.5, 'rose-18k': 1.6, 'white-18k': 1.2, 'platinum': 1.15, 'silver-925': 1.25}

# Couleur des reflets de la bague sur elle-même (rayons déjà réfléchis par le métal) : 1 = la couleur F0 à chaque rebond
# (physique : l'or s'y sature vers l'orangé, l'or rose vers le rouge) ; s < 1 = F0 ramenée vers le gris de même luminance,
# comme les tons sombres « grisés » des photos de bagues réelles et comme `deep` dans le configurateur.
BOUNCE = {'yellow-18k': 0.3, 'rose-18k': 0.3}

# Vues : composition, métal, direction de la caméra (repère glTF du configurateur, Y vers le haut), focale, format.
SHOTS = {
    'hero': dict(composition='ensemble', metal='yellow-18k', dir=(0.70, 0.42, 0.58), lens=105, size=(2000, 1600), zoom=1.15),
    'or-jaune': dict(composition='ensemble', metal='yellow-18k', dir=(0.62, 0.5, 0.6), lens=105, size=(1200, 1500), zoom=1.4),
    'or-blanc': dict(composition='ensemble', metal='white-18k', dir=(0.62, 0.5, 0.6), lens=105, size=(1200, 1500), zoom=1.4),
    'or-rose': dict(composition='ensemble', metal='rose-18k', dir=(0.62, 0.5, 0.6), lens=105, size=(1200, 1500), zoom=1.4),
    'platine': dict(composition='ensemble', metal='platinum', dir=(0.62, 0.5, 0.6), lens=105, size=(1200, 1500), zoom=1.4),
    'argent': dict(composition='ensemble', metal='silver-925', dir=(0.62, 0.5, 0.6), lens=105, size=(1200, 1500), zoom=1.4),
    'marquise-detail': dict(composition='solitaire', metal='yellow-18k', dir=(0.0, 1.0, 0.18), lens=105, size=(1800, 1300), zoom=1.75),
    'solitaire': dict(composition='solitaire', metal='yellow-18k', dir=(0.52, 0.76, 0.40), lens=105, size=(1500, 1500), zoom=1.3),
}

# Éclairages. « contraste » : studio noir, bandes fines et point vif (reflets nombreux et marqués, jugés excessifs par le
# propriétaire le 20/11). « doux » : grandes boîtes seulement, fond moins noir, métal un peu moins poli. « tres-doux » : tente de
# lumière (reflets larges et calmes). Chaque lumière : (nom, intensité, largeur et hauteur en rayons du bijou, décalage horizontal
# et vertical par rapport à la caméra en degrés, distance en rayons, teinte).
STUDIOS = {
    'contraste': dict(
        world=0.02, roughness=0.045, exposure=0.45, look='AgX - Punchy',
        lights=[
            ('principale', 9, 3.2, 2.0, 22, 28, 4.5, (1, 0.98, 0.95)),
            ('remplissage', 3, 3.0, 2.4, -35, 10, 5, (1, 0.98, 0.95)),
            ('bande gauche', 22, 0.35, 4.0, -80, 0, 4, (1, 1, 1)),
            ('bande droite', 18, 0.3, 4.0, 85, 4, 4, (1, 1, 1)),
            ('contre-jour', 10, 3.0, 1.2, 165, 25, 4.5, (1, 0.9, 0.78)),
            ('haut', 4, 4.0, 2.0, 0, 70, 5, (1, 1, 1)),
            ('réflecteur bas', 1.5, 4.0, 0.8, 10, -30, 4, (1, 0.97, 0.92)),
            ('point vif', 60, 0.25, 0.25, 38, 45, 4, (1, 1, 1)),
        ],
    ),
    'doux': dict(
        world=0.06, roughness=0.08, exposure=0.5, look='AgX - Medium High Contrast',
        lights=[
            ('principale', 7, 4.0, 2.8, 22, 28, 4.5, (1, 0.98, 0.95)),
            ('remplissage', 4, 3.6, 3.0, -40, 10, 5, (1, 0.98, 0.95)),
            ('côté droit', 4, 1.6, 4.0, 85, 4, 4.5, (1, 1, 1)),
            ('contre-jour', 6, 3.6, 1.6, 165, 25, 4.5, (1, 0.92, 0.82)),
            ('haut', 4, 5.0, 3.0, 0, 70, 5, (1, 1, 1)),
            ('réflecteur bas', 2.0, 4.0, 1.2, 10, -30, 4, (1, 0.97, 0.92)),
        ],
    ),
    'tres-doux': dict(
        world=0.14, roughness=0.11, exposure=0.25, look='AgX - Base Contrast',
        lights=[
            ('principale', 5, 5.0, 3.6, 20, 25, 4.5, (1, 0.98, 0.95)),
            ('remplissage', 4, 5.0, 3.6, -45, 10, 4.5, (1, 0.98, 0.95)),
            ('côté droit', 3, 3.0, 4.0, 90, 5, 4.5, (1, 1, 1)),
            ('contre-jour', 4, 4.0, 2.0, 170, 25, 4.5, (1, 0.94, 0.86)),
            ('haut', 4, 6.0, 4.0, 0, 75, 5, (1, 1, 1)),
            ('réflecteur bas', 2.5, 5.0, 1.6, 10, -30, 4, (1, 0.97, 0.92)),
        ],
    ),
}

PIECES = {'ensemble': ('A__', 'B__'), 'solitaire': ('A__',), 'alliance': ('B__',)}


def args():
    a = sys.argv[1:]
    opts = {'samples': 256, 'scale': 1.0}
    studio = 'doux'
    if '--studio' in a:
        i = a.index('--studio')
        studio = a[i + 1]
        del a[i : i + 2]
    opts['studio'] = studio
    for k in ('samples', 'scale'):
        if f'--{k}' in a:
            i = a.index(f'--{k}')
            opts[k] = float(a[i + 1])
            del a[i : i + 2]
    # --f0 métal=r,g,b (répétable) : essaie une autre couleur de réflectance sans toucher à METALS (calage sur une cible).
    while '--f0' in a:
        i = a.index('--f0')
        metal, rgb = a[i + 1].split('=')
        METALS[metal] = tuple(float(x) for x in rgb.split(','))
        del a[i : i + 2]
    for flag, table in (('--gain', GAIN), ('--bounce', BOUNCE)):
        while flag in a:
            i = a.index(flag)
            metal, v = a[i + 1].split('=')
            table[metal] = float(v)
            del a[i : i + 2]
    return a[0], a[1], a[2:] or list(SHOTS), opts


def node_tree(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return nt, out


def metal_material(name, f0, roughness=0.045, bevel=0.035, gain=1.0, bounce=1.0):
    mat = bpy.data.materials.new(name)
    nt, out = node_tree(mat)
    # Arêtes adoucies au rendu (comme les « rounded edges » de KeyShot) : rayon en millimètres.
    bev = nt.nodes.new('ShaderNodeBevel')
    bev.samples = 6
    bev.inputs['Radius'].default_value = bevel

    # Couleur F0 : telle quelle pour un rayon venu de la caméra, adoucie (`bounce`) pour un rayon déjà réfléchi.
    color = nt.nodes.new('ShaderNodeRGB')
    color.outputs[0].default_value = (*f0, 1)
    if bounce != 1.0:
        y = 0.2126 * f0[0] + 0.7152 * f0[1] + 0.0722 * f0[2]
        soft = nt.nodes.new('ShaderNodeRGB')
        soft.outputs[0].default_value = (*(y + bounce * (c - y) for c in f0), 1)
        lp = nt.nodes.new('ShaderNodeLightPath')
        gt = nt.nodes.new('ShaderNodeMath')
        gt.operation = 'GREATER_THAN'
        gt.inputs[1].default_value = 0.5
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        nt.links.new(lp.outputs['Glossy Depth'], gt.inputs[0])
        nt.links.new(gt.outputs['Value'], mix.inputs['Factor'])
        nt.links.new(color.outputs[0], mix.inputs['A'])
        nt.links.new(soft.outputs[0], mix.inputs['B'])
        color_out = mix.outputs['Result']
    else:
        color_out = color.outputs[0]

    def principled(scale):
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        bsdf.inputs['Metallic'].default_value = 1.0
        bsdf.inputs['Roughness'].default_value = roughness
        nt.links.new(bev.outputs['Normal'], bsdf.inputs['Normal'])
        if scale == 1.0:
            nt.links.new(color_out, bsdf.inputs['Base Color'])
        else:
            mul = nt.nodes.new('ShaderNodeMix')
            mul.data_type = 'RGBA'
            mul.blend_type = 'MULTIPLY'
            mul.inputs['Factor'].default_value = 1.0
            nt.links.new(color_out, mul.inputs['A'])
            mul.inputs['B'].default_value = (scale, scale, scale, 1)
            nt.links.new(mul.outputs['Result'], bsdf.inputs['Base Color'])
        return bsdf

    bsdf = principled(1.0)
    if gain == 1.0:
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        return mat
    # Gain g : le même métal ajouté avec la couleur × (g − 1), soit une réflectance g × F0 sous tous les angles (le bord
    # de Fresnel, blanc pour les deux, est multiplié d'autant).
    extra = principled(gain - 1)
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(bsdf.outputs['BSDF'], add.inputs[0])
    nt.links.new(extra.outputs['BSDF'], add.inputs[1])
    nt.links.new(add.outputs['Shader'], out.inputs['Surface'])
    return mat


def diamond_material():
    mat = bpy.data.materials.new('diamant')
    nt, out = node_tree(mat)
    glass = nt.nodes.new('ShaderNodeBsdfGlass')
    glass.inputs['IOR'].default_value = 2.417
    glass.inputs['Roughness'].default_value = 0.0
    glass.inputs['Color'].default_value = (1, 1, 1, 1)
    # Dispersion (« feu ») : 20 / nombre d'Abbe ; diamant, Abbe ≈ 55.
    if 'Dispersion' in glass.inputs:
        glass.inputs['Dispersion'].default_value = 20 / 55
    nt.links.new(glass.outputs['BSDF'], out.inputs['Surface'])
    return mat


def emitter(name, strength, w, h, tint=(1, 1, 1), gradient=True, glossy=True):
    """Boîte à lumière : plan émissif, plus fort au centre qu'aux bords ; invisible pour la caméra, visible en reflet."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.object
    o.name = name
    o.scale = (w, h, 1)
    mat = bpy.data.materials.new(name)
    nt, out = node_tree(mat)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*tint, 1)
    if gradient:
        # Dégradé radial doux : coordonnées de texture centrées, distance au centre, rampe.
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (2, 2, 1)
        vm = nt.nodes.new('ShaderNodeVectorMath')
        vm.operation = 'LENGTH'
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
        ramp.color_ramp.elements[1].position = 1.15
        ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1)
        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = strength
        nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
        # Les coordonnées vont de 0 à 1 sur le plan : centrées puis doublées → de −1 à 1.
        mp.inputs['Location'].default_value = (-1, -1, 0)
        nt.links.new(mp.outputs['Vector'], vm.inputs[0])
        nt.links.new(vm.outputs['Value'], ramp.inputs['Fac'])
        bw = nt.nodes.new('ShaderNodeRGBToBW')
        nt.links.new(ramp.outputs['Color'], bw.inputs['Color'])
        nt.links.new(bw.outputs['Val'], mul.inputs[0])
        nt.links.new(mul.outputs['Value'], em.inputs['Strength'])
    else:
        em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    o.data.materials.append(mat)
    o.visible_camera = False
    o.visible_shadow = False
    # Petites sources « étincelles » : vues à travers les pierres seulement, pas en reflet sur le métal (points parasites).
    o.visible_glossy = glossy
    return o


def place_facing(o, target, direction, distance):
    o.location = target + direction.normalized() * distance
    # Le plan regarde la cible (normale −Z vers la cible avec track_quat 'Z').
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = (target - o.location).to_track_quat('-Z', 'Y')


def relative(cam_dir, az_deg, el_deg):
    """Direction décalée de `az_deg` (vers la droite) et `el_deg` (vers le haut) par rapport à la direction de la caméra :
    l'éclairage suit la caméra, si bien que la vue de dessus est éclairée comme la vue de trois quarts."""
    up = Vector((0, 0, 1)) if abs(cam_dir.z) < 0.95 else Vector((0, 1, 0))
    right = up.cross(cam_dir).normalized()
    upv = cam_dir.cross(right).normalized()
    a, e = math.radians(az_deg), math.radians(el_deg)
    v = cam_dir * math.cos(a) * math.cos(e) + right * math.sin(a) * math.cos(e) + upv * math.sin(e)
    return v.normalized()


def main():
    glb, out_dir, names, opts = args()
    scale = opts['scale']
    for name in names:
        shot = SHOTS[name]
        t0 = time.time()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=glb)
        meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        # Mètres → millimètres : la scène est à l'échelle du bijou (rayons de biseau, distances de lumières).
        for o in meshes:
            o.matrix_world = Matrix.Scale(1000, 4) @ o.matrix_world
        keep = PIECES[shot['composition']]
        gold = metal_material(
            'metal',
            METALS[shot['metal']],
            roughness=STUDIOS[opts['studio']]['roughness'],
            gain=GAIN.get(shot['metal'], 1.0),
            bounce=BOUNCE.get(shot['metal'], 1.0),
        )
        gem = diamond_material()
        shown = []
        for o in meshes:
            if not o.name.startswith(keep):
                o.hide_render = True
                continue
            shown.append(o)
            o.data.materials.clear()
            is_gem = '__gem_' in o.name
            o.data.materials.append(gem if is_gem else gold)
            # Pierres : facettes planes (un ombrage lissé brouille la réfraction) ; métal : lissé (normales du fichier).
            for p in o.data.polygons:
                p.use_smooth = not is_gem
        # Centre et rayon de l'ensemble visible.
        pts = [o.matrix_world @ Vector(c) for o in shown for c in o.bound_box]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        center = (lo + hi) / 2
        radius = (hi - lo).length / 2

        # Caméra : repère glTF (x, y, z) → Blender (x, −z, y).
        d = Vector((shot['dir'][0], -shot['dir'][2], shot['dir'][1])).normalized()
        cam_data = bpy.data.cameras.new('cam')
        cam_data.lens = shot['lens']
        cam_data.clip_start = 1
        cam_data.clip_end = 5000
        cam = bpy.data.objects.new('cam', cam_data)
        bpy.context.scene.collection.objects.link(cam)
        w, h = shot['size']
        fov = 2 * math.atan(36 / 2 / cam_data.lens) if w >= h else 2 * math.atan(36 / 2 / cam_data.lens * w / h)
        dist = radius / math.sin(fov / 2) * 1.08 / shot.get('zoom', 1.0)
        cam.location = center + d * dist
        cam.rotation_mode = 'QUATERNION'
        cam.rotation_quaternion = (center - cam.location).to_track_quat('-Z', 'Y')
        bpy.context.scene.camera = cam
        cam_data.sensor_fit = 'AUTO'

        # Studio : boîtes à lumière autour de la caméra (mêmes reflets quelle que soit la vue).
        R = radius
        studio = STUDIOS[opts['studio']]
        for nm, s, lw, lh, az, el, dd, tint in studio['lights']:
            o = emitter(nm, s, lw * R, lh * R, tint)
            place_facing(o, center, relative(d, az, el), dd * R)
        # Couronne de petites sources autour de la caméra : ce sont elles qui font scintiller les diamants (chaque facette
        # renvoie l'une d'elles), comme les rampes de LED des photographes de joaillerie. Invisibles en reflet sur le métal.
        for i in range(16):
            az = -180 + i * 360 / 16 + 8 * (i % 2)
            o = emitter(f'étincelle {i}', 50, 0.22 * R, 0.6 * R, glossy=False)
            place_facing(o, center, relative(d, az * 0.5, 20 + 25 * (i % 3) - 25), 4.2 * R)

        # Sol : attrapeur d'ombre (fond transparent, ombre douce conservée).
        floor_z = lo.z
        bpy.ops.mesh.primitive_plane_add(size=40 * R, location=(center.x, center.y, floor_z))
        bpy.context.object.is_shadow_catcher = True

        world = bpy.data.worlds.new('monde')
        bpy.context.scene.world = world
        world.use_nodes = True
        wn = world.node_tree.nodes
        bg = wn['Background']
        # Monde : presque noir pour le métal (contraste des reflets) ; vu à travers une pierre (rayon déjà réfracté), un studio
        # clair, plus lumineux au zénith : c'est ce qui rend un diamant blanc et vif au lieu de gris.
        lp = wn.new('ShaderNodeLightPath')
        gt = wn.new('ShaderNodeMath')
        gt.operation = 'GREATER_THAN'
        gt.inputs[1].default_value = 0.5
        mix = wn.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        wv = STUDIOS[opts['studio']]['world']
        mix.inputs['A'].default_value = (wv, wv * 0.95, wv * 0.9, 1)
        # Studio vu à travers la pierre : bandes claires et sombres (le contraste noir et blanc des photographes de diamants).
        tc = wn.new('ShaderNodeTexCoord')
        wave = wn.new('ShaderNodeTexWave')
        wave.inputs['Scale'].default_value = 3.0
        wave.inputs['Distortion'].default_value = 4.0
        wave.inputs['Detail'].default_value = 1.0
        ramp = wn.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = (0.04, 0.04, 0.04, 1)
        ramp.color_ramp.elements[1].position = 0.6
        ramp.color_ramp.elements[1].color = (2.2, 2.18, 2.15, 1)
        world.node_tree.links.new(tc.outputs['Generated'], wave.inputs['Vector'])
        world.node_tree.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
        world.node_tree.links.new(ramp.outputs['Color'], mix.inputs['B'])
        world.node_tree.links.new(lp.outputs['Transmission Depth'], gt.inputs[0])
        world.node_tree.links.new(gt.outputs['Value'], mix.inputs['Factor'])
        world.node_tree.links.new(mix.outputs['Result'], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = 1.0

        sc = bpy.context.scene
        sc.render.engine = 'CYCLES'
        sc.cycles.device = 'CPU'
        sc.cycles.samples = int(opts['samples'])
        sc.cycles.use_adaptive_sampling = True
        sc.cycles.adaptive_threshold = 0.01
        sc.cycles.use_denoising = True
        sc.cycles.max_bounces = 16
        sc.cycles.transmission_bounces = 14
        sc.cycles.glossy_bounces = 8
        sc.cycles.transparent_max_bounces = 16
        sc.cycles.caustics_reflective = False
        sc.cycles.caustics_refractive = False
        sc.cycles.blur_glossy = 0.3
        sc.render.film_transparent = True
        sc.render.resolution_x = int(w * scale)
        sc.render.resolution_y = int(h * scale)
        sc.render.resolution_percentage = 100
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_mode = 'RGBA'
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.exposure = STUDIOS[opts['studio']]['exposure']
        try:
            sc.view_settings.look = STUDIOS[opts['studio']]['look']
        except TypeError:
            pass
        sc.render.filepath = f'{out_dir}/{name}.png'
        bpy.ops.render.render(write_still=True)
        print(f'{name} : {time.time() - t0:.0f} s, {sc.render.resolution_x} × {sc.render.resolution_y}, {sc.cycles.samples} échantillons', flush=True)


main()
