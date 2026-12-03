# Lot 0 — Plan technique du moteur d'assemblage

Chantier : « Cahier des charges — Configurateur 3D Diamond3D », v1.0 (https://claude.ai/artifact/TxLHggenbDfxm5QZWM42P2).
Rédigé le 03/12/2026 sur `main` au commit `06598f2`. Plan détaillé et suivi : https://claude.ai/artifact/RGb7KCFaaUnyZQW6wnarUk.

## Principe

Le moteur s'ajoute à côté des trois bagues d'atelier sans changer leur chemin. Chaque modèle déclare sa famille
(`source: 'workshop-cad'` ou `'library'`) ; une fonction pure (`src/lib/configurator/assembly.ts`) transforme toute configuration
en liste de pièces (fichier, nœud, type, matrice) ; l'afficheur ne dessine que cette liste, pour les deux familles.

## Fichiers créés ou touchés

| Zone | Fichiers | Rôle |
|---|---|---|
| Schémas | `src/lib/configurator/schema.ts`, `src/lib/library/schema.ts` | Famille des modèles ; modèle `library` ; fiches et faits des éléments (zod). |
| Données | `src/config/stones.ts`, `src/library/<id>/definition.ts` et `facts.json`, `src/library/index.ts`, `src/models/lib-solitaire/definition.ts` | Tailles de pierre, éléments, modèle assemblé. |
| Préparation | `scripts/library/build-element.mjs`, `assets/library/originals/`, `assets/library/recipes/` | `npm run library:build -- <id>` (ET-05). |
| Moteur | `src/lib/configurator/assembly.ts`, `library.ts`, `share.ts` | Assemblage (ET-03, ET-04), règles T-1 à T-5, clés et résumés (ET-07). |
| Affichage | `Viewer.tsx`, `Configurator.tsx`, `debugProbe.ts` | Afficheur à plusieurs fichiers, cadrage par modèle, sonde (ET-09). |
| Pages | `src/app/[locale]/apercu/…`, `src/app/catalogue/v1.json/route.ts`, `src/app/api/apercu/route.ts`, `src/app/[locale]/versions/apercus/` | Fiche, catalogue, adresse du bot, planche. |
| Interrupteur | `src/config/library.ts`, `scripts/preview/build-preview.mjs`, `.env.example`, `.github/workflows/ci.yml` | `NEXT_PUBLIC_LIBRARY_MODELS`, septième tâche d'intégration continue. |
| Images | `scripts/render/previews.ts`, `src/config/previews.ts`, `public/images/apercus/v1/` | Gabarit, rendu incrémental, manifeste. |
| Devis | `src/lib/quote/request.ts`, `whatsapp.ts` | DVS-01 à DVS-07. |

## Choix techniques

- Fiche statique : toutes les clés complètes sont générées à la construction (`generateStaticParams`) ; une clé courte redirige.
  Aucun mécanisme propre à un hébergeur (R-12, ET-15).
- Interrupteur fermé : `lib-solitaire` absent du registre ; fiche, planche, catalogue et `/api/apercu` en 404 ; « Partager » garde
  l'ancien lien du configurateur. Le site public est identique à `main`.
- Les GLB d'Avraham sont en millimètres ; la préparation les convertit en mètres comme les bagues d'atelier ; la scène reste en mm.

## Questions pour Avraham (J0) et réponse appliquée par défaut

1. Images des bagues d'atelier : une par composition et par métal (21 + 7 + 7 = 35). Appliqué.
2. Interrupteur fermé : pas de fiche non plus pour les bagues d'atelier. Appliqué.
3. Ovales : aucun poids affiché tant que l'atelier n'a pas répondu (bordereau). Appliqué.
4. Fond des images d'aperçu : la couleur de fond de la scène du configurateur. Appliqué, à valider sur les six images d'essai.
5. Taille en hébreu : chiffres de gauche à droite (« 6.5 מ״מ »). Appliqué, à valider à la relecture.

## Risques

- Refonte de l'afficheur, partagé avec les bagues d'atelier : toute la suite actuelle reste verte, sans test affaibli (REC-01).
- Budgets FIC-11 : anneau pavé à 361 Ko et têtes à 122 Ko avant compression ; meshopt devrait suffire, sinon refus motivé.
- Rendu logiciel des 161 images : plafond de 8 s par image (IMG-06), mesuré dès les six images d'essai.
- Environ 1 000 fiches statiques (322 clés × 3 langues) : durée de construction à surveiller sur Vercel Hobby.
