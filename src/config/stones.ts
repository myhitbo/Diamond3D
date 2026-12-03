import { StoneSize } from '@/lib/library/schema';

/*
 * Tailles de pierre proposées par les bagues assemblées (cahier du configurateur, section 6) : un seul fichier, par forme.
 * Identifiant : dimensions en centièmes de mm, longueur puis largeur (« 650 », « 800x600 »).
 * Poids indicatif (R-07) : jamais sans source ; précédé de « ≈ » à l'affichage.
 *
 * État au 03/12/2026 : tailles **provisoires** (cahier, section 9 ; bordereau d'Avraham du 02/12), en attente de la réponse de
 * l'atelier aux questions 2 et 3 (message d'Avraham à Yonathan). Poids des rondes : tableaux publiés relevés par Avraham le 02/12,
 * marqués provisoires. Ovales : aucune source, aucun poids affiché. Une taille n'est jamais renommée ni supprimée une fois publiée
 * (C-4).
 */
const KRIKAWA = 'https://www.krikawa.com/ring-advice/glossary/stone-size';
const CULET = 'https://www.culetdiamonds.com/education-diamond-sizes.html';
const provisional = (value: number, source: string) => ({ value, source, readOn: '2026-12-02', confirmedByWorkshop: false, provisional: true });

export const STONE_SIZES: Record<string, StoneSize> = Object.fromEntries(
  (
    [
      { id: '520', shape: 'round', lengthMm: 5.2, widthMm: 5.2, nominalCarat: provisional(0.5, KRIKAWA) },
      { id: '580', shape: 'round', lengthMm: 5.8, widthMm: 5.8, nominalCarat: provisional(0.75, CULET) },
      { id: '650', shape: 'round', lengthMm: 6.5, widthMm: 6.5, nominalCarat: provisional(1.0, CULET) },
      { id: '700x500', shape: 'oval', lengthMm: 7.0, widthMm: 5.0 },
      { id: '800x600', shape: 'oval', lengthMm: 8.0, widthMm: 6.0 },
      { id: '900x700', shape: 'oval', lengthMm: 9.0, widthMm: 7.0 },
    ] satisfies StoneSize[]
  ).map((s) => [s.id, StoneSize.parse(s)]),
);

/** Identifiant attendu pour des dimensions : centièmes de mm, longueur puis largeur ; une seule valeur si elles sont égales. */
export const stoneSizeId = (lengthMm: number, widthMm: number) =>
  lengthMm === widthMm ? `${Math.round(lengthMm * 100)}` : `${Math.round(lengthMm * 100)}x${Math.round(widthMm * 100)}`;
