# Textes à réaligner avant toute mise en ligne d'une bague assemblée

Cahier du configurateur, section 16, « Aligner les textes existants ». Relevé du 3/12/2026 sur la branche `ishay/1-bibliotheque`
(recherche dans `src/content`, `src/i18n`, `src/components` : « fichier de fabrication », « production file », « קובץ הייצור »,
« ce que vous voyez », « existe »).

Ces textes disent que le modèle 3D vient du fichier de fabrication de l'atelier. C'est vrai pour les trois bagues d'atelier,
faux pour une bague assemblée. **Rien n'est modifié** : Avraham et Alex décident des nouvelles rédactions (la promesse reste,
limitée aux bagues d'atelier). Tant que ce n'est pas fait, l'interrupteur reste fermé en production (SEC-07).

| # | Où | Clé | Texte actuel (français) | Langues |
|---|---|---|---|---|
| 1 | Accueil, premier point | `HOME.<langue>.points[0]` (`src/content/home.ts`) | « Le modèle 3D vient du fichier de fabrication » ; « La bague que vous faites tourner est tirée du fichier CAO avec lequel l’atelier la fabrique. Elle n’est pas redessinée pour le site… » | fr, en, he |
| 2 | Accueil, légende du premier écran | `HOME.<langue>.image.caption` (`home.ts`) | « L’ensemble marquise, rendu à partir du fichier de fabrication de l’atelier… » | fr, en, he — vrai (bague d'atelier), à garder |
| 3 | Versions A, B, C de l'accueil | `STORY.kickers[0]` (`src/content/versions.ts`) | « Fichier de fabrication » | fr, en, he |
| 4 | Versions A, B, C de l'accueil | `STORY.liveNote` (`versions.ts`) | « Bague affichée en 3D en temps réel, à partir du fichier de fabrication. » | fr, en, he — vrai tant que les versions ne montrent que ring-001 |
| 5 | FAQ, « Le bijou en 3D est-il fidèle à la pièce que je recevrai ? » | `3d-fidele` (`src/content/faq.ts`) | « Oui, pour la forme : le modèle 3D est tiré du fichier de fabrication de l’atelier… Il n’est pas redessiné pour le web. » | fr, en, he |
| 6 | Configurateur | mention sous la 3D | TXT-01 (bague d'atelier) et TXT-02 (bague assemblée) : déjà distinctes, rien à faire | — |
| 7 | Guides | `src/content/guides/` | Aucun passage relevé | — |

Proposition de méthode (à décider par Avraham et Alex) : n° 1 et 5, ajouter « pour les bagues de l'atelier » et une phrase sur
les bagues composées sur le site, qui renvoie à TXT-02 ; n° 3, garder tant que l'accueil ne montre que l'ensemble marquise.
