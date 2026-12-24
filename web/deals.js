// Juge les prix sans croire le prix barré : on compare aux autres articles de la même marque
// et de la même catégorie, dans toutes les boutiques suivies.
const MIN_PEERS = 6;
const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// « marque|catégorie » → prix médian en promo.
export function benchmarks(products) {
  const groups = new Map();
  for (const p of products) if (p.brand) {
    const k = p.brand + '|' + p.category;
    (groups.get(k) || groups.set(k, []).get(k)).push(p.price);
  }
  return new Map([...groups].filter(([, l]) => l.length >= MIN_PEERS).map(([k, l]) => [k, median(l)]));
}
export const usual = (marks, p) => marks.get(p.brand + '|' + p.category) || null;

// Le prix barré a été relevé depuis qu'on suit l'article : la remise affichée est trompeuse.
export const inflated = p => p.ref != null && p.old_price > p.ref * 1.1;

// De 0 à 1. La remise compte, mais un prix vraiment bas pour cette marque compte autant.
export function dealScore(marks, p) {
  const u = usual(marks, p), below = u ? Math.max(-.5, Math.min(1, 1 - p.price / u)) : 0;
  const discount = inflated(p) ? 1 - p.price / p.ref : p.discount / 100;
  return Math.max(0, Math.min(1, .5 * discount + .5 * Math.max(0, below) + (p.drop ? .08 : 0) - (below < 0 ? -below * .2 : 0)));
}

// Sélection courte : les meilleures affaires, deux par marque et quatre par catégorie au plus.
export function topDeals(products, marks, taste = () => .5, limit = 20) {
  const scored = products.filter(p => !inflated(p)).map(p => [dealScore(marks, p) * .6 + taste(p) * .4, p]).sort((a, b) => b[0] - a[0]);
  const out = [], seen = {};
  for (const [, p] of scored) {
    const b = 'b' + (p.brand || p.source), c = 'c' + p.category;
    if ((seen[b] || 0) >= 2 || (seen[c] || 0) >= 4) continue;
    seen[b] = (seen[b] || 0) + 1; seen[c] = (seen[c] || 0) + 1;
    out.push(p);
    if (out.length === limit) break;
  }
  return out;
}

// Articles proches d'après leur photo. same : très probablement le même, vendu ailleurs.
export function lookalikes(p, products, limit = 8) {
  if (!p.vec) return {same: [], similar: []};
  const near = [];
  for (const q of products) {
    if (q.id === p.id || !q.vec) continue;
    let s = 0;
    for (let i = 0; i < 64; i++) s += p.vec[i] * q.vec[i];
    s /= 127 * 127;
    if (s > .5) near.push([s, q]);
  }
  near.sort((a, b) => b[0] - a[0]);
  const same = near.filter(([s, q]) => s > .95 && q.source !== p.source && q.brand && q.brand === p.brand && q.category === p.category).map(x => x[1]).slice(0, 4);
  return {same, similar: near.map(x => x[1]).filter(q => q.category === p.category && !same.includes(q)).slice(0, limit)};
}
