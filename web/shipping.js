// Prix livré en France : article, port, puis douane et TVA quand la boutique est hors Union européenne.
// Le port vient des boutiques elles-mêmes : leur panier officiel (UCP) donne le tarif vers Paris.
import {PROFILE, details} from './catalog.js';
import {SITE} from './sites.js';

// Ce que chaque boutique hors UE écrit dans ses conditions de livraison, relevé le 25 décembre 2026.
// compris : tout est dans le prix. caisse : ajouté au paiement. livraison : réclamé par le transporteur.
const DUTIES = {
  compris: ['Goodhood', 'Urban Industry', 'Urban Excess', 'Slam City Skates', 'Flatspot', 'Couverture & The Garbstore', 'Peregrine', 'Moose Knuckles', 'Finisterre', 'Studio Nicholson',
    'P.A.M.', 'JW Anderson', 'RIPNDIP', 'Stan Ray', 'Wax London', 'Maharishi', 'Cole Buxton', 'Oi Polloi', '80s Casual Classics'],
  caisse: ['Universal Works', 'Feature', 'Sp5der', 'Purple Brand', 'Rowing Blazers', 'Oliver Spencer', 'Jaded London', 'Rhude', 'Denim Tears'],
  livraison: ['Folk', 'Albam', 'A-Cold-Wall', 'Extra Butter', 'Market', 'mnml', 'Avirex', 'Dime', 'Fucking Awesome', 'Kidsuper', 'Norton Barrie', 'Neighborhood'],
};
const ORIGIN_UNCLEAR = ['Ksubi'];                // vend en euros, mais prévient que des droits peuvent être réclamés
// Port vers la France écrit dans les conditions (livres converties à 1,15). Sert quand le panier ne le donne pas,
// et à fixer le seuil exact de gratuité quand le panier ne donne qu'un intervalle.
const PUBLISHED = {
  'Billionaire Boys Club': {fee: 7, free: 150}, 'Couverture & The Garbstore': {fee: 15.5}, Eraldo: {fee: 15, free: 300}, Goodhood: {free: 230}, Harmony: {fee: 9},
  Hope: {free: 350}, 'Jaded London': {fee: 6, free: 125}, 'Oliver Spencer': {fee: 10}, Overkill: {fee: 4.99}, Patta: {free: 250}, 'Studio Nicholson': {fee: 15, free: 300},
  'Universal Works': {fee: 7.5, free: 300}, 'Urban Excess': {fee: 12}, 'Wax London': {free: 150},
  Starcow: {free: 150}, JOTT: {free: 90}, 'Julian Fashion': {free: 500}, Chevignon: {free: 150}, 'Slam Jam': {free: 200}, Cumini: {free: 500}, 'Lidia Shopping': {free: 400},
  MISBHV: {free: 140}, 'K-Way': {free: 90}, 'Études': {free: 100}, HUF: {free: 80}, Obey: {free: 100}, Concrete: {free: 250}, 'Ron Dorff': {free: 180}, Represent: {free: 130},
  Finisterre: {free: 180}, 'Filling Pieces': {free: 150}, 'Cold Culture': {free: 150}, Avnier: {free: 150}, Peregrine: {free: 200}, BonneGueule: {free: 200},
  'Wise Boutique': {free: 450}, 'One Block Down': {free: 200}, Antonioli: {free: 400}, 'Otto di San Pietro': {free: 1000},
};
const UNDER_150 = ['size?', 'Foot Patrol'];      // compris jusqu'à 150 €, réclamé au-delà
export function dutyMode(source, price) {
  if (ORIGIN_UNCLEAR.includes(source)) return 'inconnu';
  if (!SITE.get(source)?.from) return 'ue';
  if (UNDER_150.includes(source)) return price <= 150 ? 'compris' : 'livraison';
  return Object.keys(DUTIES).find(k => DUTIES[k].includes(source)) || 'inconnu';
}

// Règles de la douane française au 1er novembre 2026, pour un seul vêtement :
// 3 € de droit jusqu'à 150 €, environ 12 % au-delà, 2 € de traitement, puis 20 % de TVA sur l'ensemble.
const cents = x => Math.round(x * 100) / 100;
export function importCost(price, fee = 0) {
  const duty = price <= 150 ? 3 : price * .12, handling = 2;
  return {duty: cents(duty), handling, vat: cents((price + fee + duty) * .2), total: cents(duty + handling + (price + fee + duty) * .2)};
}

// rates : {boutique: {at, fee, free}}. fee : port sous le seuil, free : montant à partir duquel il est offert.
export const portOf = (rate, price) => rate?.free != null && price >= rate.free ? 0 : rate?.fee ?? null;
export function landed(p, rates) {
  const seen = rates?.[p.source], rate = seen?.fee != null ? seen : PUBLISHED[p.source], fee = portOf(rate, p.price), mode = dutyMode(p.source, p.price);
  const extra = mode === 'caisse' || mode === 'livraison' || mode === 'inconnu' ? importCost(p.price, fee || 0) : null;
  const counted = extra && mode !== 'inconnu' ? extra.total : 0;
  return {fee, mode, extra, free: rate?.free ?? null, total: fee == null ? null : cents(p.price + fee + counted), about: counted > 0};
}

/* Interroger une boutique */
async function call(host, name, args, signal) {
  const headers = {'Content-Type': 'application/json', Accept: 'application/json, text/event-stream'};
  if (typeof window === 'undefined') headers['User-Agent'] = 'SoldesSwipe/0.2 (personal sale tracker)';
  const r = await fetch(`https://${host}/api/ucp/mcp`, {method: 'POST', headers, signal: signal || AbortSignal.timeout(15000),
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/call', params: {name, arguments: {meta: {'ucp-agent': {profile: PROFILE}}, ...args}}})});
  if (!r.ok) throw Error('HTTP ' + r.status);
  const {result} = await r.json();
  return result?.structuredContent || JSON.parse(result?.content?.[0]?.text || '{}');
}
const PARIS = {address_country: 'FR', postal_code: '75001', address_locality: 'Paris'};
const PICKUP = /retrait|pick ?up in|in[- ]store|collect|magasin|boutique|abhol|ritiro|recogida/i;
// Lit un panier : port le moins cher vers la France, hors retrait en magasin.
export function readCart(cart) {
  const total = type => (cart.totals?.find(t => t.type === type)?.amount ?? 0) / 100;
  const options = (cart.fulfillment?.methods || []).filter(m => m.type === 'shipping').flatMap(m => m.groups || []).flatMap(g => g.options || [])
    .map(o => ({title: o.title || '', fee: (o.totals?.find(t => t.type === 'total')?.amount ?? NaN) / 100})).filter(o => o.fee >= 0 && !PICKUP.test(o.title));
  const best = options.sort((a, b) => a.fee - b.fee)[0];
  return cart.currency === 'EUR' && best ? {price: total('subtotal'), fee: best.fee, by: best.title, duty: total('duty') + total('tax')} : null;
}
// Panier anonyme d'un article, annulé aussitôt lu. Rien n'est commandé et rien ne te concerne n'est envoyé.
export async function quote(host, variant) {
  const cart = await call(host, 'create_cart', {cart: {line_items: [{item: {id: variant}, quantity: 1}],
    context: {address_country: 'FR', postal_code: '75001', currency: 'EUR'}, fulfillment: {methods: [{type: 'shipping', destinations: [PARIS]}]}}});
  if (cart.id) await call(host, 'cancel_cart', {id: cart.id}).catch(() => {});
  return readCart(cart);
}
export async function quoteProduct(p, sizes = []) {
  const {host} = SITE.get(p.source) || {};
  if (!host) return null;
  const d = await details(host, p), open = (d?.variants || []).filter(v => v.availability?.available !== false);
  const mine = open.find(v => (v.options || []).some(o => sizes.includes(o.label))) || open[0];
  return mine ? quote(host, mine.id) : null;
}

// Le chiffre le plus rond de l'intervalle : les seuils de gratuité le sont toujours.
export function roundest(lo, hi) {
  for (const step of [100, 50, 10, 5, 1]) { const n = Math.floor(hi / step) * step; if (n > lo) return n; }
  return hi;
}
// Port d'une boutique : article le moins cher, le plus cher, puis recherche du seuil entre les deux.
export async function survey(source, products, today, ask = quoteProduct, pause = 800) {
  const list = products.filter(p => p.source === source).sort((a, b) => a.price - b.price);
  if (!list.length) return null;
  const at = async i => {
    // Un article épuisé entre-temps : on essaie son voisin.
    for (const j of [i, i + 1, i - 1, i + 2, i - 2]) if (list[j]) {
      const q = await ask(list[j]);
      await new Promise(r => setTimeout(r, pause));
      if (q) return {...q, i: j};
    }
    return null;
  };
  let lo = await at(0), hi = lo && list.length > 1 ? await at(list.length - 1) : null;
  if (!lo) return null;
  const rate = {at: today, fee: lo.fee, free: lo.fee === 0 ? 0 : null}, told = PUBLISHED[source]?.free;
  if (lo.fee > 0 && hi?.fee === 0) {
    for (let n = 0; n < 6 && hi.i - lo.i > 1 && hi.price - lo.price > 5; n++) {
      const target = (lo.price + hi.price) / 2;
      let i = list.findIndex((p, k) => k > lo.i && p.price >= target);
      if (i < 0 || i >= hi.i) i = (lo.i + hi.i) >> 1;
      const mid = await at(i);
      if (!mid || mid.i <= lo.i || mid.i >= hi.i) break;
      if (mid.fee === 0) hi = mid; else lo = mid;
    }
    rate.free = told > lo.price && told <= hi.price ? told : roundest(lo.price, hi.price);
  } else if (lo.fee > 0 && told > (hi || lo).price) rate.free = told;   // aucun article assez cher pour le vérifier
  return rate;
}
// Relève les boutiques dont le tarif manque ou date, sans insister sur celles qui refusent.
export async function refreshRates(rates, products, today, {limit = 25, days = 14, parallel = 12, pause} = {}) {
  const wait = s => rates[s]?.fee == null ? days / 2 : days;
  const age = s => rates[s] ? (Date.parse(today) - Date.parse(rates[s].at)) / 864e5 : Infinity;
  const todo = [...new Set(products.map(p => p.source))].filter(s => SITE.has(s) && age(s) >= wait(s)).sort((a, b) => age(b) - age(a)).slice(0, limit), out = {...rates};
  await Promise.all(Array.from({length: Math.min(parallel, todo.length)}, async () => {
    for (let s; (s = todo.shift());) {
      const rate = await survey(s, products, today, quoteProduct, pause).catch(() => null);
      // Sans réponse, on garde l'ancien tarif et on réessaiera au prochain délai.
      out[s] = rate || {...(rates[s] || {fee: null, free: null}), at: today};
    }
  }));
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
