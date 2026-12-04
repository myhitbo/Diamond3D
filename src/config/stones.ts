import { StoneSize } from '@/lib/library/schema';

/*
 * Tailles de pierre proposées par les bagues assemblées (cahier du configurateur, section 6) : un seul fichier, par forme.
 * Identifiant : dimensions en centièmes de mm, longueur puis largeur (« 650 », « 800x600 »).
 * Poids indicatif (R-07) : jamais sans source ; précédé de « ≈ » à l'affichage.
 *
 * État au 04/12/2026 : tailles et poids **confirmés par l'atelier** (Yonathan, réponse « ok » aux questions 2 et 3 du message
 * d'Avraham, rapportée par le propriétaire le 04/12 ; capture du message à garder comme preuve avant la mise en ligne, C-5).
 * Les poids restent indicatifs : « ≈ » à l'affichage. Une taille n'est jamais renommée ni supprimée une fois publiée (C-4).
 */
const workshop = (value: number) => ({ value, source: 'Yonathan (atelier), 04/12/2026', readOn: '2026-12-04', confirmedByWorkshop: true, provisional: false });

export const STONE_SIZES: Record<string, StoneSize> = Object.fromEntries(
  (
    [
      { id: '520', shape: 'round', lengthMm: 5.2, widthMm: 5.2, nominalCarat: workshop(0.5) },
      { id: '580', shape: 'round', lengthMm: 5.8, widthMm: 5.8, nominalCarat: workshop(0.75) },
      { id: '650', shape: 'round', lengthMm: 6.5, widthMm: 6.5, nominalCarat: workshop(1.0) },
      { id: '700x500', shape: 'oval', lengthMm: 7.0, widthMm: 5.0, nominalCarat: workshop(0.75) },
      { id: '800x600', shape: 'oval', lengthMm: 8.0, widthMm: 6.0, nominalCarat: workshop(1.25) },
      { id: '900x700', shape: 'oval', lengthMm: 9.0, widthMm: 7.0, nominalCarat: workshop(2.0) },
    ] satisfies StoneSize[]
  ).map((s) => [s.id, StoneSize.parse(s)]),
);

/** Identifiant attendu pour des dimensions : centièmes de mm, longueur puis largeur ; une seule valeur si elles sont égales. */
export const stoneSizeId = (lengthMm: number, widthMm: number) =>
  lengthMm === widthMm ? `${Math.round(lengthMm * 100)}` : `${Math.round(lengthMm * 100)}x${Math.round(widthMm * 100)}`;
