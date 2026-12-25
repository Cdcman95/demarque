// Compose une tenue autour d'une pièce : un haut, une couche, un bas, dans des couleurs qui vont ensemble.
import {prestige, worldOf} from './brands.js';

const SLOTS = {haut: ['T-shirts', 'Polos', 'Chemises', 'Mailles', 'Sweats'], couche: ['Vestes', 'Manteaux'], bas: ['Pantalons', 'Jeans', 'Shorts']};
export const slotOf = p => Object.keys(SLOTS).find(s => SLOTS[s].includes(p.category));
const NEUTRAL = new Set(['noir', 'gris', 'blanc', 'beige', 'bleu marine']);
// Couleurs qui se marient bien, en plus des neutres.
const PAIRS = {kaki: ['marron', 'bleu'], marron: ['kaki', 'bleu'], bleu: ['marron', 'kaki'], bordeaux: ['bleu', 'marron'], vert: ['marron', 'bleu'], orange: ['bleu', 'kaki'], jaune: ['bleu', 'kaki']};
const color = p => p.look?.[0] || null;

// De 0 à 1 : accord de deux couleurs.
export function harmony(a, b) {
  if (!a || !b) return .5;
  if (a === b) return NEUTRAL.has(a) ? .75 : .2;          // ton sur ton neutre oui, deux fois rouge non
  if (NEUTRAL.has(a) && NEUTRAL.has(b)) return .9;
  if (NEUTRAL.has(a) || NEUTRAL.has(b)) return a === 'multicolore' || b === 'multicolore' ? .8 : 1;
  return PAIRS[a]?.includes(b) || PAIRS[b]?.includes(a) ? .8 : .1;
}

// pool : articles possibles. value(p) : intérêt de la pièce, de 0 à 1. turn : variante demandée (0, 1, 2…).
export function outfit(p, pool, value = () => .5, turn = 0) {
  const mine = slotOf(p), worlds = worldOf(p), warm = ['Manteaux', 'Mailles', 'Sweats', 'Vestes'].includes(p.category);
  const picked = [p];
  for (const slot of ['bas', 'haut', 'couche']) {
    if (slot === mine) continue;
    const ranked = pool.filter(q => q.id !== p.id && slotOf(q) === slot && !(warm && q.category === 'Shorts') && !(p.category === 'Shorts' && slot === 'couche' && q.category === 'Manteaux')
        && !picked.some(x => x.brand && x.brand === q.brand && x.id !== p.id))
      .map(q => [.4 * Math.min(...picked.map(x => harmony(color(x), color(q)))) + .25 * value(q) + .2 * (worlds && worldOf(q) === worlds ? 1 : 0) + .15 * prestige(q), q])
      .sort((a, b) => b[0] - a[0]);
    if (ranked.length) picked.push(ranked[turn * 3 % Math.min(ranked.length, 24)][1]);
  }
  const order = ['couche', 'haut', 'bas'];
  picked.sort((a, b) => order.indexOf(slotOf(a)) - order.indexOf(slotOf(b)));
  return {pieces: picked, total: picked.reduce((s, q) => s + q.price, 0), saved: picked.reduce((s, q) => s + q.old_price - q.price, 0)};
}
