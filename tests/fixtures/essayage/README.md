# Photos d'essai de l'essayage sur photo

Aucune photo de client. Deux sources :

**Projet MediaPipe de Google** (licence Apache 2.0), telles que publiées dans `https://storage.googleapis.com/mediapipe-assets/` :

- `mains-dos.jpg` : `left_hands.jpg` (dos de deux mains, doigts écartés) ;
- `main-paume.jpg` : `victory.jpg` (paume vers l'objectif).

**Vraies mains de femme**, photos de Burst (Shopify), licence « Shopify Some Rights Reserved » : usage libre, commercial
compris, modification et diffusion permises, sans obligation de crédit ; interdit de les vendre ou d'en faire une banque
d'images concurrente (https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved, lue le 21/12/2026).
Réduites à 800 px de large, sans autre retouche. Ajoutées le 21/12/2026 à la demande du propriétaire (« utilise des photos
réelles de main de femme ») :

- `femme-fashion-nails.jpg` : « Fashion Nails », Sarah Pflug (https://www.shopify.com/stock-photos/photos/fashion-nails) ;
- `femme-nail-polish.jpg` : « Nail Polish » (https://www.shopify.com/stock-photos/photos/nail-polish) ;
- `femme-silver-nails.jpg` : « Silver Nails » (https://www.shopify.com/stock-photos/photos/silver-nails) ;
- `femme-stylish-nail-polish.jpg` : « Stylish Nail Polish » (https://www.shopify.com/stock-photos/photos/stylish-nail-polish) ;
- `femme-womens-hand-moon-bracelet.jpg` : « Women's Hand Moon Bracelet » (https://www.shopify.com/stock-photos/photos/womens-hand-moon-bracelet-).

Elles servent à `tests/e2e/try-on.spec.ts` : la bague doit se poser seule sur l'annulaire, à l'endroit relevé à la main
sur chaque photo (position dans l'image, en fraction de sa largeur et de sa hauteur).
