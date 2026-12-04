# Ajouter un élément ou un modèle assemblé

Notice pour Avraham (cahier du configurateur, section 19). Elle mène d'un fichier Blender à une bague visible sur un lien de
prévisualisation, sans toucher au moteur. Compter 30 minutes, modélisation non comprise.

Rappel : le dépôt est **public**. N'y mettez ni mot de passe, ni clé, ni donnée de client. Un fichier tiré d'un modèle acheté
n'entre que si sa licence écrite le permet (FIC-14).

## 1. Installer le poste (une fois)

1. **Node 22** : https://nodejs.org (version « LTS 22 »). Vérifier : `node -v` affiche `v22.…`.
2. **git** : https://git-scm.com. Vérifier : `git --version`.
3. Le dépôt :
   ```sh
   git clone https://github.com/myhitbo/Diamond3D.git
   cd Diamond3D
   npm ci
   ```
4. Pour fabriquer les images d'aperçu (étape 6), un Chromium : `npx playwright install chromium`.

Travaillez toujours sur une branche, jamais sur `main` : `git switch -c avraham/<élément>`.

## 2. Exporter depuis Blender

Un fichier GLB par élément, nommé par son identifiant (`band-pave-22.glb`), dans `assets/library/originals/`.

Identifiant : minuscules, chiffres et tirets (`band-…`, `head-…`, `stone-…`). Une fois publié, il ne change plus et ne disparaît
plus (C-3, C-4).

**Réglages de l'export** (Fichier → Exporter → glTF 2.0) :

| Réglage | Valeur |
|---|---|
| Format | glTF Binary (`.glb`) |
| Inclure | Sélection seulement ; ni caméras, ni lumières (Punctual Lights), ni propriétés personnalisées |
| Transformer | +Y vers le haut |
| Maillage | Appliquer les modificateurs ; normales **oui** ; UV, tangentes, attributs, arêtes et points libres **non** |
| Matériaux | Aucun (le site applique les siens) |
| Animation, formes clés, armatures | Non |
| Compression (Draco, meshopt) | Non (la commande compresse elle-même) |

Ce sont les réglages de `bpy.ops.export_scene.gltf` dans votre script `build_elements.py` : vous pouvez continuer à exporter par
script.

**Noms des objets** (le type d'une pièce vient de son nom) :

| Élément | Objets |
|---|---|
| Anneau | `metal_shank` (obligatoire) ; `metal_settings_side` et `gem_side` s'il porte des pierres (toutes les pierres dans `gem_side`) ; l'objet vide `anchor_head`, sauf pour une alliance sans tête |
| Tête | `metal_head` (obligatoire) ; `metal_settings_halo` et `gem_halo` s'il y a un halo ; l'objet vide `anchor_stone` |
| Pierre | `gem_center` seulement |

**Repère et ancres** (FIC-03 à FIC-09) :

- Anneau : axe du doigt selon Z, tête vers +Y, origine au centre du trou, à mi-largeur. Taille européenne 54 (diamètre intérieur
  17,19 mm, à 0,05 mm près). Aucune pierre ni serti à moins de 2,5 mm de l'axe Y.
- `anchor_head` : sur l'axe Y, au point d'attache de la tête, enfoncé de 0,2 mm dans le métal. Ni rotation ni échelle.
- Tête : origine au point d'attache, Y vers la pierre, longueur de la pierre selon Z. Le métal descend de 0,3 mm au moins sous
  l'origine ; jusqu'à 0,5 mm au-dessus, la tête tient dans 3,0 × 2,0 mm (X × Z).
- `anchor_stone` : au centre du rondiste de la pierre de référence. Ni rotation ni échelle. La pointe de la culasse reste à
  0,5 mm au moins au-dessus de l'origine de la tête. Les griffes touchent la pierre sans la traverser de plus de 0,05 mm.
- Pierre : origine au centre du rondiste, table vers +Y, longueur selon Z, largeur selon X, à la taille de référence de sa forme
  (ronde 6,5 mm, ovale 8,0 × 6,0 mm). Maillage fermé, facettes planes, une normale par facette.

**Budgets après préparation** (FIC-11) : anneau 15 000 triangles et 120 Ko (35 000 et 250 Ko s'il porte des pierres) ; tête
20 000 et 120 Ko ; pierre 1 000 et 30 Ko ; toute combinaison 400 Ko, 60 000 triangles, 12 appels de dessin.

## 3. Écrire la fiche

`assets/library/recipes/<id>.json`, par exemple pour un anneau :

```json
{
  "id": "band-pave-22",
  "type": "band",
  "units": "mm",
  "author": "Avraham",
  "createdOn": "2026-12-10",
  "tool": "Blender 5.3",
  "license": "création JR Diamond",
  "sourceUrl": null,
  "nominalWidthMm": 2.2
}
```

Tête : `"shape": "round"` et `"referenceStone": { "lengthMm": 6.5, "widthMm": 6.5 }`. Pierre : `"shape"` et
`"referenceSize"`. Fichier tiers : `"sourceUrl"` (adresse de la licence écrite) et `"sourceReadOn"` (date de lecture).

## 4. Préparer l'élément

```sh
npm run library:build -- band-pave-22
```

La commande contrôle les quatorze points du contrat, convertit en mètres, optimise (le métal est simplifié, sauf l'anneau
`metal_shank`, gardé tel que livré pour que ses reflets restent lisses ; les pierres ne sont jamais simplifiées), mesure, puis
écrit `public/models/library/<id>/<id>.glb` et `src/library/<id>/facts.json`. Si elle refuse le fichier, son message dit quoi
corriger dans Blender ou dans la fiche : corrigez, réexportez, relancez.

## 5. Déclarer l'élément

1. `src/library/<id>/definition.ts` : copiez celle d'un élément du même type et changez l'identifiant, les noms dans les trois
   langues (l'hébreu est relu, LNG-03) et, pour une tête, les tailles proposées (`sizes.options`, `sizes.default`), qui doivent
   exister dans `src/config/stones.ts`.
2. Une ligne dans `src/library/index.ts` (import et entrée de `ELEMENTS`).
3. Une ligne dans `src/library/published.json` (registre C-4 : on ajoute, on ne retire jamais).
4. Pour le proposer, ajoutez son identifiant au modèle : `src/models/lib-solitaire/definition.ts`, dans
   `assembly.bands.options` ou `assembly.heads.options` (ou `assembly.stones` pour une nouvelle forme).
5. Pour **retirer** une option sans casser les liens envoyés : ajoutez-la à `retired` du modèle (ou de la tête, pour une taille),
   ne la supprimez pas.

Nouveau **modèle assemblé** : copiez `src/models/lib-solitaire/`, changez l'identifiant, les noms et les listes, ajoutez-le à
`ALL_LIBRARY_MODELS` (`src/models/index.ts`) et à `published.json`.

Puis :

```sh
npm run models:validate
```

Elle contrôle la fraîcheur des fichiers, les budgets de chaque combinaison et la pénétration des griffes. Elle doit finir sur
« OK bibliothèque ».

## 6. Images d'aperçu et affiches

Voir `docs/PREVIEWS.md` : `npm run render:previews` ne refait que les images nouvelles ou périmées.

## 7. Contrôler et envoyer

```sh
npm run typecheck && npm run lint && npm test
git add -A && git commit -m "Élément band-pave-22"
git push -u origin avraham/band-pave-22
```

Le lien de prévisualisation de Vercel (interrupteur ouvert) montre la bague : configurateur
`/fr/configurateur/lib-solitaire?band=band-pave-22` et planche `/fr/versions/apercus`.
