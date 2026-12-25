# Photos d'essai de l'essayage sur photo

Aucune photo de client. Deux sources :

**Projet MediaPipe de Google** (licence Apache 2.0), telles que publiées dans `https://storage.googleapis.com/mediapipe-assets/` :

- `mains-dos.jpg` : `left_hands.jpg` (dos de deux mains, doigts écartés) ;
- `main-paume.jpg` : `victory.jpg` (paume vers l'objectif).

**Vraies mains de femme, sans aucun bijou** (ajoutées le 21/12/2026 à la demande du propriétaire : « utilise des photos réelles
de main de femme », puis « il y a d'autres bijoux sur les mains » : les photos avec bagues ont été retirées). Réduites en largeur
par Wikimedia Commons ou Burst, sans autre retouche.

- `femme-dos-1.jpg` : « Hand female 1.jpg », Sciencia58, licence CC BY-SA 4.0
  (https://commons.wikimedia.org/wiki/File:Hand_female_1.jpg), dos de la main gauche, doigts écartés ;
- `femme-dos-paume.jpg` : « Hand female 3.jpg », Sciencia58, licence CC BY-SA 4.0
  (https://commons.wikimedia.org/wiki/File:Hand_female_3.jpg), dos et paume côte à côte ;
- `femme-mains.jpg` : « Female hands.jpg », JustCurious (Wikipédia en anglais), domaine public
  (https://commons.wikimedia.org/wiki/File:Female_hands.jpg), deux mains de profil ;
- `femme-soin.jpg` : « Two Hands Running In Skincare Treatment », Burst (Shopify), licence « Shopify Some Rights Reserved » :
  usage libre, commercial compris, sans obligation de crédit, vente interdite
  (https://www.shopify.com/stock-photos/photos/two-hands-running-in-skincare-treatment).

Les deux photos sous CC BY-SA 4.0 restent sous cette licence (crédit et partage dans les mêmes conditions) ; elles ne servent
qu'aux tests et ne sont pas publiées sur le site.

Elles servent à `tests/e2e/try-on.spec.ts` : la bague doit se poser seule sur l'annulaire, à l'endroit relevé sur chaque photo
(position dans l'image, en fraction de sa largeur et de sa hauteur).
