# Interface du bot

Cahier du configurateur, section 13 (BOT-01 à BOT-09). Deux adresses, et seulement elles, relient le site au bot. Elles sont
servies quand l'interrupteur `NEXT_PUBLIC_LIBRARY_MODELS` est ouvert (liens de prévisualisation ; production après l'accord
écrit d'Avraham). Interrupteur fermé : 404.

Les noms de champs et d'adresses ne changent plus. Une évolution **ajoute** des champs ; une rupture passe par `/catalogue/v2.json`
et `/api/apercu/v2`, la version 1 restant servie (BOT-08).

## 1. Catalogue : `GET /catalogue/v1.json`

Fichier statique, fabriqué à la construction du site (`src/lib/bot/catalogue.ts`). Lecture seule, sans clé, `Access-Control-Allow-Origin: *`.

| Champ | Contenu |
|---|---|
| `version` | `1` |
| `api` | `/api/apercu` |
| `urlTemplates` | `image` (`/images/apercus/v2/{model}/{visualKey}.jpg`), `page` et `configurator` par langue |
| `keySeparator` | `_` |
| `models[]` | `id`, `family` (`assembled` ou `workshop`), `status`, `workshopValidated`, `category`, `name` et `description` (fr, en, he), `keyOrder`, `visualKeyOrder`, `defaults` (avec `key`), `options` |
| `stoneSizes[]` | `id`, `shape`, `lengthMm`, `widthMm`, `nominalCarat` (`value`, `provisional`, `confirmedByWorkshop`) ou `null` |
| `metals`, `origins` | noms dans les trois langues |
| `mentions` | `workshop` (TXT-01) et `assembled` (TXT-02), dans les trois langues |

Les adresses sont relatives : les compléter par l'adresse du site d'où le catalogue a été lu.

## 2. Aperçu d'une configuration : `GET /api/apercu`

Obligatoires : `model` et `locale` (`fr`, `en`, `he`). Puis **soit** `key` (une clé de configuration), **soit** les choix un à
un ; un choix absent prend la valeur par défaut.

- Bague assemblée : `band`, `head`, `stone-size`, `metal`, `origin`. À la place de `stone-size` : `carat` ou `width-mm` ; le site
  prend la taille proposée la plus proche pour la tête choisie et le dit dans `adjusted` (BOT-03). `carat` n'est admis que si
  toutes les tailles de la tête ont un poids indicatif (depuis le 4/12 : les six tailles, poids donnés par l'atelier).
- Bague d'atelier : `composition`, `metal`, `origin`, `stone-<emplacement>`.

Exemple (annexe C) :

```
GET /api/apercu?model=lib-solitaire&locale=fr&head=head-round-4&carat=1&metal=white-gold-18k&origin=lab-grown
```

```json
{
  "ok": true,
  "modelId": "lib-solitaire",
  "config": { "band": "band-classic-18", "head": "head-round-4", "stoneSize": "650", "metal": "white-gold-18k", "origin": "lab-grown" },
  "adjusted": { "field": "carat", "requested": 1, "stoneSize": "650" },
  "key": "band-classic-18_head-round-4_650_white-gold-18k_lab-grown",
  "pageUrl": "https://<site>/fr/apercu/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k_lab-grown",
  "imageUrl": "https://<site>/images/apercus/v2/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k.jpg",
  "configuratorUrl": "https://<site>/fr/configurateur/lib-solitaire?band=band-classic-18&head=head-round-4&stone-size=650&metal=white-gold-18k&origin=lab-grown",
  "title": "Solitaire à composer",
  "lines": ["Anneau : …", "Serti : …", "Pierre centrale : ronde 6,5 mm (≈ 1,00 ct)", "Métal : Or blanc 18 carats", "Origine : synthétique"],
  "mention": "Aperçu 3D d’illustration, non contractuel. …",
  "text": "Solitaire à composer\nAnneau : …\n…\nAperçu 3D d’illustration, non contractuel. …"
}
```

`text` (900 caractères au plus) est le bloc prêt à envoyer : titre, lignes, mention, dans la langue demandée.

### Erreurs

Réponse JSON `{ "ok": false, "error": "…", "field": "…", "value": "…", "allowed": [ … ] }`.

| Cas | Statut |
|---|---|
| Modèle inconnu | 404 |
| Valeur inconnue ou retirée (jamais remplacée en silence), clé non reconnue, `key` avec des choix un à un | 400, avec `field`, `value` et, si possible, `allowed` |
| Paramètre inconnu (sauf ceux qui commencent par `_`, réservés à l'hébergeur), paramètre répété, valeur vide ou de plus de 100 caractères, adresse de plus de 1 000 caractères | 400 |
| `carat` sur une tête dont les tailles n'ont pas de poids | 400 |

L'adresse ne reçoit **aucune donnée de client** : ni nom, ni numéro, ni identifiant de conversation (BOT-06). Lecture seule, sans
clé, `Cache-Control: public`, `Access-Control-Allow-Origin: *` (BOT-07).

## 3. Ce que le bot doit faire

- N'envoyer que l'image (`imageUrl`) et les liens (`pageUrl`, `configuratorUrl`) fournis : il ne fabrique aucune image et
  n'envoie aucun fichier 3D (R-01).
- Toujours joindre `mention`.
- N'annoncer aucun prix (R-03).

## 4. Envoi par canal

| Canal | Envoi |
|---|---|
| WhatsApp | Message image par adresse : `imageUrl`, légende = `text` (1 024 caractères au plus ; `text` en fait 900 au plus), puis `pageUrl` dans un message texte (l'aperçu du lien montre la même bague). |
| Instagram | Pièce jointe image par adresse (`imageUrl`), puis un message texte : `text` et `pageUrl`. |
| Messenger | Pièce jointe image par adresse (`imageUrl`, `is_reusable` possible), puis `text` et `pageUrl`. |
| Site | Lien vers `pageUrl` (fiche d'aperçu) ou `configuratorUrl` (3D). |

Format des images (JPEG 1080 × 1080, 200 Ko au plus) et limites de chaque canal : cahier, section 11, « Pourquoi ce format
d'image ».
