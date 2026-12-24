// Mathématiques de l'analyse d'image, partagées par le robot et les tests.
export const DIMS = 64;

// Étiquettes reconnues sur la photo, comparées à une description en anglais.
export const LOOKS = {
  couleur: {noir: 'black', blanc: 'white', gris: 'grey', 'bleu marine': 'navy blue', bleu: 'light blue', vert: 'green',
    kaki: 'olive khaki green', marron: 'brown', beige: 'beige cream', rouge: 'red', bordeaux: 'burgundy', rose: 'pink',
    violet: 'purple', jaune: 'yellow', orange: 'orange', multicolore: 'multicolor'},
  motif: {uni: 'plain solid without any print', logo: 'small logo', imprimé: 'large graphic print', rayures: 'striped',
    carreaux: 'checked plaid', camouflage: 'camouflage', 'motif all-over': 'all-over pattern'},
};
export const prompt = text => `a photo of a ${text} garment`;

export function unit(v) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, x => x / n);
}
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Axes principaux (ACP) par itération orthogonale. Calculés une fois puis conservés :
// les 64 nombres gardent ainsi le même sens d'un jour à l'autre, et tes anciens swipes restent valables.
export function principalAxes(vectors, dims = DIMS, rounds = 25) {
  const n = vectors.length, d = vectors[0].length;
  const mean = new Float32Array(d);
  for (const v of vectors) for (let i = 0; i < d; i++) mean[i] += v[i] / n;
  const cov = Array.from({length: d}, () => new Float64Array(d));
  for (const v of vectors) {
    const c = v.map((x, i) => x - mean[i]);
    for (let i = 0; i < d; i++) { const row = cov[i], x = c[i] / n; for (let j = 0; j < d; j++) row[j] += x * c[j]; }
  }
  let seed = 1;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  let axes = Array.from({length: dims}, () => Float64Array.from({length: d}, random));
  const orthonormal = list => {
    for (let i = 0; i < list.length; i++) {
      for (let j = 0; j < i; j++) { const p = dot(list[i], list[j]); for (let k = 0; k < d; k++) list[i][k] -= p * list[j][k]; }
      const norm = Math.sqrt(dot(list[i], list[i])) || 1;
      for (let k = 0; k < d; k++) list[i][k] /= norm;
    }
    return list;
  };
  orthonormal(axes);
  for (let r = 0; r < rounds; r++) axes = orthonormal(axes.map(a => Float64Array.from(cov, row => dot(row, a))));
  return {mean: Float32Array.from(mean), axes: axes.map(a => Float32Array.from(a))};
}

// Image → 64 entiers entre -127 et 127, de longueur constante.
export function compress(v, {mean, axes}) {
  const centered = v.map((x, i) => x - mean[i]);
  return Int8Array.from(unit(axes.map(a => dot(centered, a))), x => Math.round(127 * x));
}
