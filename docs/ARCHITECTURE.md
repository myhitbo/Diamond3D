# Architecture

## Pile technique (validée en phase 1)

| Rôle | Choix | Remarque |
|---|---|---|
| Application | Next.js 16 (App Router), TypeScript, React 19 | Pages statiques générées par langue et par modèle |
| 3D | three.js 0.186, React Three Fiber 9, drei 10 | Chargé à la demande (`next/dynamic`, sans rendu serveur) |
| Format 3D | GLB, compression meshopt + quantification | Décodeur meshopt intégré à drei |
| Validation | zod 4 | Schéma unique pour les modèles et leurs règles |
| Pipeline CAO | Python (rhino3dm, trimesh) + gltf-transform | Aucune licence Rhino nécessaire |
| Tests | Vitest, pytest, Playwright | |

Aucun service externe, aucune base de données, aucun abonnement à ce stade.

## Trois couches séparées

```
cad/originals/Ring.3dm ──► pipeline (Python + gltf-transform)
                              │
          ┌───────────────────┼─────────────────────────┐
          ▼                   ▼                         ▼
public/models/<id>/<id>.glb   src/models/<id>/geometry.json   src/models/<id>/asset.json
(maillages nommés)            (faits mesurés dans la CAO)     (rapport d'optimisation)
          │                   │                         │
          └─────────► src/models/<id>/definition.ts ◄───┘
                      (règles éditoriales : compositions, métaux, variantes, textes)
                              │
                      src/lib/configurator/ (schéma, logique, validation)
                              │
                      src/components/configurator/ (interface + scène 3D, génériques)
```

1. **Faits** (`geometry.json`, `asset.json`) : générés, jamais écrits à la main. Pierres, dimensions, volumes, nœuds 3D, écarts mesurés.
2. **Règles** (`definition.ts`, `src/config/metals.ts`) : écrites par l'atelier. Ce qui est proposé, avec quels noms, dans quelles combinaisons.
3. **Rendu** (`Viewer.tsx`, `Configurator.tsx`) : ne connaît aucun modèle en particulier. Il affiche des nœuds et applique des matériaux.

## Modèle de configuration

- **Pièces** (`A`, `B`, …) : bijoux physiques distincts contenus dans un fichier CAO.
- **Compositions** : quelles pièces sont affichées (ex. solitaire, alliance, ensemble). Change réellement la géométrie.
- **Emplacements de pierre** (`stoneSlots`) : chaque variante est un ensemble de nœuds 3D (pierre et tête compatible) qui remplace le précédent. Les formes non modélisées sont déclarées `unavailableShapes`, avec leur raison, et les pierres non modélisées `stonesOnRequest` (diamant de couleur ; émeraude, saphir et rubis naturels) ; ni les unes ni les autres ne sont simulées : un bouton « sur demande » ouvre le devis avec un message pré-rempli (`buildRequestMessage`), la 3D ne change pas.
- **Métal** : matériau uniquement ; la géométrie ne change pas.
- **Origine du diamant** : `affectsRendering: false`, information de certificat et de prix.
- **Prix** : `mode: 'quote'` est la seule valeur acceptée par le schéma tant que des règles réelles n'existent pas.

`validateModel()` refuse notamment : un nœud absent du GLB, une variante dont la forme annoncée diffère de la géométrie, une forme à la fois proposée et indisponible, une publication sans validation de l'atelier (`workshopValidated`).

## Rendu 3D

- Scène rendue **en millimètres**. Le shader de réfraction de drei décale ses rayons de 0,001 à 0,01 unité : en mètres, cela dépasse la taille des petites pierres (1,3 mm) et rendait les diamants gris.
- Rendu **à la demande** (`frameloop="demand"`) : aucune image n'est calculée quand rien ne bouge (batterie, chaleur sur mobile).
- Métal : `MeshPhysicalMaterial` (métallique, poli). Pierres : `MeshRefractionMaterial` (lancer de rayons) ; pierre centrale (`*__gem_center`) à 4 rebonds avec un studio resserré, pavé (`*__gem_side`) à 2 rebonds, dispersion 0,005 (`GEM`, `Viewer.tsx` ; mêmes réglages dans `RingStage.tsx`). Le niveau `low` utilise un miroir à facettes ; il s'active si `PerformanceMonitor` détecte une baisse de fluidité, ou avec `?quality=low`.
- Éclairage : studio procédural HDR généré dans le navigateur (`studioEnvironment.ts`), aucun fichier d'environnement à télécharger, aucune licence tierce. Le métal reflète un studio « mi-clair » (ton `mid` : tente claire, drapeaux sombres) alors que le fond visible reste celui de la page, puisque le canevas est transparent : sur un studio sombre, l'or paraissait du bronze. Le calcul ne parcourt que la boîte de chaque source.
- Sol : disque de lumière douce sous la bague, puis ombre de contact noire calculée une fois par composition. `?affiche=1` les retire.
- Image fixe (`public/images/affiches/`, une par modèle et par métal, composition et pierres par défaut) : capture du canevas en vue 3/4 (`scripts/render/posters.ts`), carré de la hauteur de la scène centré, donc même cadrage que la caméra (champ vertical fixe). Placée sous le canevas, elle tient la place pendant le chargement et la première image 3D la recouvre exactement ; sans WebGL, elle remplace la 3D. À refaire après tout changement de modèle ou d'éclairage : `npm run build`, puis `npm run render:posters`.

## Langues

`/[locale]/configurateur/[modelId]`, avec `fr` et `en`. Textes d'interface dans `src/i18n/dictionaries.ts`, textes des modèles dans leur définition (`{ fr, en }`).
L'hébreu (RTL) est prévu : `dir` est déjà posé sur `<html>`, mais la mise en page n'a pas encore été testée en RTL.

## Ajouter un modèle

Bague d'atelier : voir ci-dessous et `docs/MODEL_PIPELINE.md`. Bague assemblée à partir d'éléments : `docs/LIBRARY_PIPELINE.md`.

### Bagues assemblées (cahier du configurateur, 3/12/2026)

- Éléments (`src/library/<id>/` : `facts.json` généré, `definition.ts` à la main ; GLB dans `public/models/library/`), modèles assemblés (`src/models/lib-*/`), tailles de pierre (`src/config/stones.ts`). Registre des identifiants publiés : `src/library/published.json` (C-4).
- Assemblage pur : `src/lib/configurator/assembly.ts` renvoie la liste des pièces (fichier, nœud, type, matrice) ; `Viewer.tsx` ne dessine que cette liste, pour les deux familles.
- Clés, chemins d'image, adresses de fiche et résumé : un seul module, `src/lib/configurator/share.ts`.
- Pages : configurateur (`LibraryConfigurator.tsx`), fiche d'aperçu (`src/app/[locale]/apercu/[modelId]/[key]`), planche (`/versions/apercus`). Bot : `src/lib/bot/` (`/api/apercu`, `/catalogue/v1.json`).
- Interrupteur `NEXT_PUBLIC_LIBRARY_MODELS` (`src/config/library.ts`), lu à la construction.


Voir [`MODEL_PIPELINE.md`](MODEL_PIPELINE.md). En résumé : recette JSON, `npm run models:extract`, `definition.ts`, une ligne dans `src/models/index.ts`, puis `npm run models:validate`.
