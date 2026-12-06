# Images d'aperçu : fabriquer et rafraîchir

Cahier du configurateur, section 11 (IMG-01 à IMG-11).

## Ce qui existe

- Une image JPEG 1080 × 1080, 200 Ko au plus, par combinaison visuelle de chaque modèle affiché (la clé visuelle est la clé de
  configuration sans l'origine, qui ne change pas l'image) : `public/images/apercus/v2/<modèle>/<clé visuelle>.jpg`.
  Au 6/12/2026 (`v2`) : 161 images (35 des trois bagues d'atelier, 126 de `lib-solitaire`), 44 à 104 Ko, 10 Mo en tout.
- Le manifeste `public/images/apercus/v2/manifest.json` : pour chaque image, l'empreinte de ce qui la produit (fichiers des
  pièces, nœuds, matrices, rendu du métal, gabarit, version) et son poids. Une entrée `"manual": true` (image fournie à la main)
  n'est ni refaite ni signalée périmée.
- Le gabarit, un seul fichier : `src/config/previews.ts` (fond en dégradé sombre, place de la bague, qualité JPEG, aucun
  monogramme). Validé par Avraham le 3/12 sur six images d'essai.
- La fiche `/fr/apercu/<modèle>/<clé>` est rendue à chaque demande (`force-dynamic`), pas mise en cache : en rendu statique,
  Next 16.4 doublait l'en-tête `Location` de la redirection d'une clé courte (404 sous WebKit). Écart à IMG-13, à revoir avec une
  version de Next corrigée.
- La planche de contrôle `/fr/versions/apercus` (interrupteur ouvert) : toutes les images, par modèle, avec leur clé.

## Fabriquer

Sur un build fait avec l'interrupteur ouvert :

```sh
NEXT_PUBLIC_LIBRARY_MODELS=1 npm run build
CHROMIUM_PATH=… NEXT_PUBLIC_LIBRARY_MODELS=1 npm run render:previews            # images absentes ou périmées seulement
CHROMIUM_PATH=… NEXT_PUBLIC_LIBRARY_MODELS=1 npm run render:previews -- --tout  # toutes
CHROMIUM_PATH=… NEXT_PUBLIC_LIBRARY_MODELS=1 npm run render:previews -- --essai # les six images d'essai du gabarit
CHROMIUM_PATH=… NEXT_PUBLIC_LIBRARY_MODELS=1 npm run render:posters -- lib-solitaire  # images fixes (une par métal)
```

Le script ouvre le configurateur de chaque modèle (`?debug=1&quality=high`), applique chaque configuration par la sonde,
attend que la scène affiche exactement les pièces attendues, capture, cadre (même échelle pour tout le modèle), pose la bague
sur le fond du gabarit et écrit l'image puis le manifeste après chaque image. Il s'arrête si la scène passe en rendu simplifié.
Durée mesurée le 3/12 : 1,1 à 1,2 s par image en moyenne (plafond IMG-06 : 8 s).

Après `--essai`, les copies sont dans `public/images/apercus/essai/` (hors du manifeste).

## Quand refaire

- Un élément, un modèle ou une définition change : `render:previews` (mode incrémental) suffit ; `npm test` échoue tant qu'une
  image manque ou est périmée (IMG-07, `tests/unit/previews.test.ts`).
- L'éclairage, la caméra ou le gabarit changent : passer à la version suivante (`PREVIEW_VERSION`,
  `src/lib/configurator/share.ts`, l'import du manifeste dans `src/lib/previews/available.ts` et les chemins écrits en clair dans
  les tests et la documentation : `grep -rn "apercus/v2\|apercus\\\\/v2" tests docs`), tout refaire, et supprimer
  l'ancienne dans le même commit (IMG-09) : les adresses changent, WhatsApp ne ressert pas l'ancienne image. `v2` le 6/12/2026 :
  studio « bijou » et matériau du métal du configurateur (creux, reflets sombres), teintes des métaux revues.
- Plafonds de la V1 : 1 500 combinaisons visuelles et 120 Mo d'images ; au-delà, `models:validate` échoue (IMG-10).

Après un build avec l'interrupteur ouvert, refaire `npm run build` sans la variable avant la suite ordinaire des tests (les deux
builds partagent `.next`).
