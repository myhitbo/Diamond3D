/**
 * Pierres d'un maillage de pavé. Le fichier de l'atelier réunit toutes les petites pierres d'une pièce en un seul maillage
 * (`A__gem_side`) : pour les choisir une par une, on retrouve chaque pierre comme un îlot de triangles reliés entre eux.
 * Les sommets sont dédoublés aux arêtes vives des facettes : deux sommets au même endroit (à 1 µm près) sont donc réunis.
 *
 * Résultat : le numéro de pierre de chaque sommet, le nombre de pierres et le diamètre type d'une pierre. Les pierres sont numérotées dans l'ordre de leur
 * centre le long du plus grand axe du maillage (le tour de l'anneau vu de face), pour que « pierre suivante » suive la bague.
 */
export function stoneIslands(position: ArrayLike<number>, index: ArrayLike<number> | null): { ids: Float32Array; count: number; diameter: number } {
  const n = position.length / 3;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra < rb ? rb : ra] = ra < rb ? ra : rb;
  };
  // Sommets confondus (positions en millimètres).
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(position[3 * i] * 1000)},${Math.round(position[3 * i + 1] * 1000)},${Math.round(position[3 * i + 2] * 1000)}`;
    const j = seen.get(key);
    if (j === undefined) seen.set(key, i);
    else union(i, j);
  }
  // Triangles.
  const triangles = index ? index.length / 3 : n / 3;
  const at = (k: number) => (index ? index[k] : k);
  for (let t = 0; t < triangles; t++) {
    union(at(3 * t), at(3 * t + 1));
    union(at(3 * t), at(3 * t + 2));
  }
  // Centre de chaque îlot.
  const sums = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const s = sums.get(r) ?? [0, 0, 0, 0];
    s[0] += position[3 * i];
    s[1] += position[3 * i + 1];
    s[2] += position[3 * i + 2];
    s[3] += 1;
    sums.set(r, s);
  }
  const centers = [...sums.entries()].map(([root, s]) => ({ root, c: [s[0] / s[3], s[1] / s[3], s[2] / s[3]] }));
  const span = [0, 1, 2].map((a) => Math.max(...centers.map((x) => x.c[a])) - Math.min(...centers.map((x) => x.c[a])));
  const axis = span.indexOf(Math.max(...span));
  centers.sort((a, b) => a.c[axis] - b.c[axis]);
  const number = new Map(centers.map((x, i) => [x.root, i]));
  const ids = new Float32Array(n);
  for (let i = 0; i < n; i++) ids[i] = number.get(find(i))!;
  // Diamètre type d'une pierre : la médiane de la plus grande dimension de chaque îlot (pour la loi d'absorption).
  const lo = Array.from({ length: centers.length }, () => [Infinity, Infinity, Infinity]);
  const hi = Array.from({ length: centers.length }, () => [-Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < n; i++) {
    const k = ids[i];
    for (let a = 0; a < 3; a++) {
      lo[k][a] = Math.min(lo[k][a], position[3 * i + a]);
      hi[k][a] = Math.max(hi[k][a], position[3 * i + a]);
    }
  }
  const sizes = lo.map((l, k) => Math.max(hi[k][0] - l[0], hi[k][1] - l[1], hi[k][2] - l[2])).sort((a, b) => a - b);
  return { ids, count: centers.length, diameter: sizes[Math.floor(sizes.length / 2)] ?? 0 };
}
