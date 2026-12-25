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

export const money = n => new Intl.NumberFormat('fr-FR', {style: 'currency', currency: 'EUR', maximumFractionDigits: n % 1 ? 2 : 0}).format(n);
const daysBetween = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));

// Prix relevés, du premier jour de suivi à aujourd'hui : [[date, prix], …].
export function priceLine(p, today) {
  const line = p.hist?.length ? p.hist.map(x => [...x]) : [[p.since || today, p.price]];
  if (line[line.length - 1][0] < today) line.push([today, p.price]);
  else line[line.length - 1][1] = p.price;
  return line;
}

// Sous 8 %, un écart vient souvent du taux de change et des arrondis (17,95 € → 16,95 €), pas d'une promo.
export const dropped = (now, before) => now <= before * .92;

// Acheter ou attendre ? kind : buy, wait ou ok. other : le même article, moins cher ailleurs.
export function advise(p, {marks, today, other = null}) {
  const u = usual(marks, p), gap = u ? Math.round(100 * (1 - p.price / u)) : 0, days = daysBetween(p.since || today, today);
  const around = u && `en promo, ${p.brand} se vend autour de ${money(Math.round(u))} dans cette catégorie`;
  const say = (kind, title, short, why) => ({kind, title, short, why, days, usual: u});
  if (inflated(p)) return say('wait', 'Méfie-toi de la remise', 'Prix barré gonflé', `Le prix barré était de ${money(p.ref)} au début du suivi, il est passé à ${money(p.old_price)}.`);
  if (other) return say('wait', 'Moins cher ailleurs', 'Moins cher ailleurs', `Ce qui semble être le même article est à ${money(other.price)} chez ${other.source}.`);
  if (dropped(p.low, p.price)) return say('wait', 'Attends un peu', 'Déjà vu moins cher', `On l'a déjà vu à ${money(p.low)}, soit ${money(Math.round(p.price - p.low))} de moins.`);
  if (gap <= -25) return say('wait', 'Attends une baisse', 'Plutôt cher', `C'est plutôt cher : ${around}.`);
  if (p.drop && dropped(p.price, p.drop)) return say('buy', 'C\'est le bon moment', 'Prix en baisse', `Il vient de passer de ${money(p.drop)} à ${money(p.price)}, son prix le plus bas depuis qu'on le suit.`);
  if (gap >= 15) return say('buy', gap >= 30 ? 'Achète maintenant' : 'Bon prix', `${gap} % sous le prix habituel`, `${gap} % sous le prix habituel : ${around}.`);
  if (days >= 30 && !p.hist) return say('ok', 'Rien ne presse', '', `Le prix n'a pas bougé depuis ${days} jours.`);
  return say('ok', 'Prix correct', '', u ? `Dans la moyenne : ${around}.` : 'Pas assez d\'articles comparables pour dire si c\'est une affaire.');
}

// Prix d'alerte conseillé : sous le prix du jour et le plus bas connu, arrondi à 5 €.
export function suggestTarget(p) {
  const x = Math.min(p.price * .85, (p.low ?? p.price) * .97);
  return x >= 20 ? Math.floor(x / 5) * 5 : Math.max(1, Math.floor(x));
}

// Sélection courte : les meilleures affaires, deux par marque et quatre par catégorie au plus.
export function topDeals(products, marks, taste = () => .5, limit = 20, value = null) {
  const scored = products.filter(p => !inflated(p)).map(p => [value ? value(p) : dealScore(marks, p) * .6 + taste(p) * .4, p]).sort((a, b) => b[0] - a[0]);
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
