// Ce qui te concerne parmi tous les articles : tes critères, tes alertes, ton récap du soir.
// Partagé entre l'app et la notification, qui tourne quand l'app est fermée.
import {advise, dealScore, dropped, lookalikes, money} from './deals.js';
import {LEVELS, isStrong, prestige, tierOf} from './brands.js';
import {SITE} from './sites.js';
import {score} from './taste.js';

export const DIMS = 64;
export const DEFAULTS = {sizes: ['M', 'L'], min_discount: 50, max_price: null, cats: [], eu_only: false,
  level: 'soigne', strong_discount: 50, favs: [], auto: [], keep: [], theme: 'auto', deck: 'toi',
  brands: {mode: 'all', hidden: [], only: []}, shops: {mode: 'all', hidden: [], only: []}};
export const localDate = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const allowed = (rule, key) => rule.mode === 'only' ? rule.only.includes(key) : !rule.hidden.includes(key);
export const fits = (p, s) => !s.sizes.length || p.sizes.some(z => s.sizes.includes(z));
export const liked = s => s.action === 'like' || s.action === 'super';
export const loves = (p, s) => !!p.brand && !!s.favs?.includes(p.brand);
// Les marques fortes et tes favorites passent dès une remise plus faible : elles soldent moins.
export const enough = (p, s) => p.discount >= (loves(p, s) || tierOf(p) === 3 ? Math.min(s.min_discount, s.strong_discount ?? 50) : s.min_discount);
const level = (p, s) => loves(p, s) || tierOf(p) >= (LEVELS[s.level]?.[1] ?? 2);
export const suits = (p, s) => enough(p, s) && level(p, s) && !s.auto?.includes(p.brand) && (!s.max_price || p.price <= s.max_price)
  && fits(p, s) && (!s.cats.length || s.cats.includes(p.category))
  && (!s.eu_only || !SITE.get(p.source)?.from) && allowed(s.brands, p.brand) && allowed(s.shops, p.source);

// Dernière collecte du robot. Renvoie null si c'est celle qu'on a déjà (known).
export async function fetchCatalog(cache = 'no-cache', known = null) {
  const r = await fetch('products.json', {cache});
  if (!r.ok) throw Error('HTTP ' + r.status);
  const etag = r.headers.get('etag');
  if (etag && etag === known) return null;
  const [data, bin] = await Promise.all([r.json(), fetch('vectors.bin', {cache}).then(v => v.ok ? v.arrayBuffer() : null).catch(() => null)]);
  const products = data.products;
  // Les vecteurs suivent l'ordre des articles : une longueur différente signale deux versions mélangées.
  if (bin?.byteLength === products.length * DIMS) products.forEach((p, i) => {
    const v = new Int8Array(bin, i * DIMS, DIMS);
    if (v.some(x => x)) p.vec = v;
  });
  return {products, etag, rates: data.rates || {}, updated: data.updated || data.date};
}

// Le même article, nettement moins cher ailleurs, dans une de tes tailles et sans douane en plus.
const cheaper = (p, same, s) => same.filter(q => q.price < p.price * .95 && fits(q, s) && (!SITE.get(q.source)?.from || SITE.get(p.source)?.from)).sort((a, b) => a.price - b.price)[0];
export function adviceFor(p, {catalog, marks, settings, today = localDate(), same}) {
  same ??= p.brand ? lookalikes(p, catalog.filter(q => q.brand === p.brand)).same : [];
  return advise(p, {marks, today, other: cheaper(p, same, settings)});
}

// Ce qu'une pièce vaut pour toi : tes goûts, la marque, l'affaire. De 0 à 1.
export const worth = (p, {marks, model, settings}) => .4 * (model ? score(model, p) : .5) + .3 * prestige(p) + .3 * dealScore(marks, p) + (loves(p, settings) ? .2 : 0);

// Marques refusées encore et encore sans un seul like : écartées d'office, sauf les fortes et celles que tu gardes.
export function tired(swipes, settings, limit = 8) {
  const n = new Map(), good = new Set();
  for (const s of swipes) { const b = s.product.brand; if (!b) continue; if (liked(s) || s.action === 'plus') good.add(b); else if (s.action === 'nope') n.set(b, (n.get(b) || 0) + 1); }
  return [...n].filter(([b, k]) => k >= limit && !good.has(b) && !isStrong(b) && !settings.favs.includes(b) && !settings.keep.includes(b)).map(([b]) => b);
}

/* Récap du soir */
const RECAP = 5, REST = 30 * 864e5;           // un article proposé ne revient pas avant 30 jours
export function buildRecap({catalog, settings, swipes, alerts, marks, model, previous, today = localDate()}) {
  const byId = new Map(catalog.map(p => [p.id, p])), told = previous?.told || {};
  const hits = Object.keys(alerts).filter(id => { const p = byId.get(id); return p && p.price <= alerts[id].target && fits(p, settings); });
  const drops = [...swipes.values()].filter(s => liked(s) && !hits.includes(s.id) && byId.has(s.id) && dropped(byId.get(s.id).price, s.product.price)).map(s => s.id);
  const isNew = id => told[id] !== byId.get(id).price;
  const seen = Object.fromEntries(Object.entries(previous?.seen || {}).filter(([, d]) => Date.parse(today) - Date.parse(d) < REST));
  // Dans la journée, la sélection reste la même ; une pièce partie ou que tu ne veux plus voir est remplacée.
  const ids = previous?.date === today ? previous.ids.filter(id => byId.has(id) && suits(byId.get(id), settings)) : [];
  if (ids.length < RECAP) {
    const kept = ids.map(id => byId.get(id)), picks = ids, brands = new Set(kept.map(p => p.brand || p.source)), yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
    const free = catalog.filter(p => !swipes.has(p.id) && !seen[p.id] && suits(p, settings));
    // Les nouveautés et les baisses d'abord, puis le reste. Une pièce par marque, deux par catégorie.
    const value = p => worth(p, {marks, model, settings}), perCat = settings.cats.length === 1 ? RECAP : 2, cats = {};
    for (const p of kept) cats[p.category] = (cats[p.category] || 0) + 1;
    for (const pool of [free.filter(p => p.drop || p.since >= yesterday), free]) {
      for (const [, p] of pool.map(p => [value(p), p]).sort((a, b) => b[0] - a[0])) {
        if (picks.length === RECAP) break;
        const b = p.brand || p.source;
        if (brands.has(b) || cats[p.category] >= perCat || adviceFor(p, {catalog, marks, settings, today}).kind !== 'buy') continue;
        brands.add(b); cats[p.category] = (cats[p.category] || 0) + 1; picks.push(p.id);
      }
    }
    for (const id of ids) seen[id] = today;
  }
  return {date: today, ids, hits, drops, seen, news: {hits: hits.filter(isNew), drops: drops.filter(isNew)},
    told: Object.fromEntries([...hits, ...drops].map(id => [id, byId.get(id).price]))};
}
export function recapText(recap, byId) {
  const name = p => p.brand || p.title, {hits, drops} = recap.news, best = byId.get(recap.ids[0]);
  const title = hits.length === 1 ? `Alerte : ${name(byId.get(hits[0]))} à ${money(byId.get(hits[0]).price)}` : hits.length ? `${hits.length} alertes de prix atteintes` : 'Ton récap du soir';
  const lines = [best && `${recap.ids.length > 1 ? `${recap.ids.length} affaires, dont ` : ''}${name(best)} à ${money(best.price)} (−${best.discount} %)`,
    drops.length && (drops.length > 1 ? `${drops.length} likes ont baissé` : `${name(byId.get(drops[0]))}, dans tes likes, a baissé`)].filter(Boolean);
  return {title, body: lines.join('\n') || 'Rien de nouveau à tes critères ce soir.'};
}
