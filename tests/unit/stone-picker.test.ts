import { describe, expect, it } from 'vitest';
import { stoneIslands } from '@/lib/configurator/stoneIslands';
import { stoneChoicesMessage } from '@/lib/configurator/logic';
import { DICTIONARIES } from '@/i18n/dictionaries';

/** Un triangle par pierre, avec des sommets dédoublés (arêtes vives) : trois pierres alignées sur x, données dans le désordre. */
function triangles(xs: number[]) {
  const p: number[] = [];
  for (const x of xs) p.push(x, 0, 0, x + 1, 0, 0, x, 1, 0, x + 1, 0, 0, x + 1, 1, 0, x, 1, 0);
  return new Float32Array(p);
}

describe('stoneIslands', () => {
  it('une pierre par îlot, sommets confondus réunis, numérotées le long du plus grand axe', () => {
    const { ids, count, diameter } = stoneIslands(triangles([10, 0, 5]), null);
    expect(count).toBe(3);
    expect(diameter).toBe(1);
    // Premier îlot donné (x = 10) : le dernier le long de x.
    expect([...ids.slice(0, 6)]).toEqual([2, 2, 2, 2, 2, 2]);
    expect([...ids.slice(6, 12)]).toEqual([0, 0, 0, 0, 0, 0]);
    expect([...ids.slice(12, 18)]).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe('stoneChoicesMessage', () => {
  const t = DICTIONARIES.fr.stonePicker;
  it('rien si tout est diamant', () => {
    expect(stoneChoicesMessage(t, null, { a: ['diamond', 'diamond'] })).toBeUndefined();
  });
  it('compte les petites pierres par pierre de couleur, dans les trois langues', () => {
    expect(stoneChoicesMessage(t, 'emerald', { a: ['ruby', 'diamond', 'ruby'], b: ['sapphire'] })).toBe(
      'Pierres de couleur choisies sur la bague : pierre centrale en émeraude, 2 petites pierres en rubis, 1 petite pierre en saphir.',
    );
    expect(stoneChoicesMessage(DICTIONARIES.en.stonePicker, null, { a: ['ruby'] })).toBe('Coloured stones chosen on the ring: 1 small stone in ruby.');
    expect(stoneChoicesMessage(DICTIONARIES.he.stonePicker, null, { a: ['ruby', 'ruby'] })).toBe('אבני חן שנבחרו על הטבעת: 2 אבנים קטנות: אודם.');
  });
});
