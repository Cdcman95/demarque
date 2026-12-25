// Robot quotidien (GitHub Actions) : collecte les soldes, analyse les photos nouvelles,
// et écrit dans web/ les fichiers lus par l'app. Lancer : node collect.mjs
import {readFile, writeFile} from 'node:fs/promises';
import {collectAll, merge} from '../web/catalog.js';
import {SITES} from '../web/sites.js';
import {refreshRates} from '../web/shipping.js';
import {DIMS, compress, principalAxes} from '../web/vision.js';

const WEB = new URL('../web/', import.meta.url);
const AXES = new URL('axes.json', import.meta.url);
const LIVE = process.env.LIVE_URL;                 // adresse de l'app publiée, qui garde la mémoire de la veille
const VISION_BUDGET = 25 * 60e3;                   // temps maximum d'analyse par passage ; la suite au prochain
const today = new Date().toISOString().slice(0, 10);

// L'app publiée sert de mémoire (dates, prix bas, analyses). Seul un vrai 404 autorise à repartir de zéro.
async function previous(name) {
  if (!LIVE) return null;
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(new URL(name, LIVE), {cache: 'no-store', signal: AbortSignal.timeout(60000)});
      if (r.status === 404) return null;
      if (!r.ok) throw Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === 3) throw Error(`Impossible de relire ${name} : ${e.message}`);
      await new Promise(done => setTimeout(done, 5000 * (i + 1)));
    }
  }
}

const oldFile = await previous('products.json');
const before = oldFile ? JSON.parse(oldFile) : {}, old = before.products || [];
const oldVectors = await previous('vectors.bin');

// Frais de port : tout au premier passage, puis quelques boutiques par jour. Un échec garde les anciens tarifs.
async function shippingRates(products) {
  const known = before.rates || {}, rates = await refreshRates(known, products, today, {limit: Object.keys(known).length ? 25 : 200})
    .catch(e => (console.log(`::warning::Frais de port non relevés : ${e.message}`), known));
  console.log(`Frais de port connus : ${Object.values(rates).filter(r => r.fee != null).length} boutiques`);
  return rates;
}

// Simple changement de l'app le même jour : on republie sans redéranger les boutiques.
if (process.env.GITHUB_EVENT_NAME === 'push' && oldVectors?.length === old.length * DIMS && before.date === today) {
  if (!before.rates) before.rates = await shippingRates(old);
  await writeFile(new URL('products.json', WEB), JSON.stringify(before));
  await writeFile(new URL('vectors.bin', WEB), oldVectors);
  console.log(`Collecte du jour reprise telle quelle : ${old.length} articles`);
  process.exit(0);
}

const results = await collectAll(SITES, {parallel: 40, onProgress: r => console.log(
  r.source.padEnd(26), String(r.read).padStart(5), 'lus', String(r.items.length).padStart(5), 'gardés', r.error ? '  ARRÊT : ' + r.error : '')});
const products = merge(old, results, today);
const failed = results.filter(r => r.error);
console.log(`\nTotal : ${products.length} articles, ${failed.length} boutique(s) interrompue(s)`);
// Garde-fou : on ne remplace pas l'app en ligne par une collecte ratée.
if (!products.length || failed.length > SITES.length / 2) {
  console.error('Collecte trop incomplète, l\'app en ligne reste inchangée.');
  process.exit(1);
}

// Reprend les analyses déjà faites. Sans leurs axes elles ne voudraient plus rien dire : on les refait.
let axes = await readFile(AXES, 'utf8').then(JSON.parse).catch(() => null);
const vectors = new Map();
if (axes && oldVectors?.length === old.length * DIMS) old.forEach((p, i) => {
  const v = new Int8Array(oldVectors.buffer, oldVectors.byteOffset + i * DIMS, DIMS);
  if (v.some(x => x)) vectors.set(p.id, {v, look: p.look?.slice(0, 1), image: p.image});
});
// Les plus grosses remises d'abord, au cas où le temps manque.
const todo = products.filter(p => vectors.get(p.id)?.image !== p.image).sort((a, b) => b.discount - a.discount);
console.log(`Photos : ${products.length - todo.length} déjà analysées, ${todo.length} à faire`);

if (todo.length) {
  try {
    const {analyse} = await import('./vision.mjs');
    const found = await analyse(todo, VISION_BUDGET);
    if (!axes && found.length >= 2000) {
      const {mean, axes: a} = principalAxes(found.map(f => f.raw));
      const short = v => Array.from(v, x => +x.toFixed(5));
      axes = {mean: short(mean), axes: a.map(short)};
      await writeFile(AXES, JSON.stringify(axes));
      console.log('Axes d\'image calculés');
    }
    if (axes) for (const {p, raw, look} of found) vectors.set(p.id, {v: compress(raw, axes), look, image: p.image});
  } catch (e) {
    // Sans analyse d'image, l'app fonctionne encore avec marque, catégorie et prix.
    console.log(`::warning::Analyse des photos interrompue : ${e.stack}`);
  }
}

const bin = new Int8Array(products.length * DIMS);
products.forEach((p, i) => {
  const known = vectors.get(p.id);
  delete p.look;
  if (known?.image !== p.image) return;
  bin.set(known.v, i * DIMS);
  if (known.look?.length) p.look = known.look;
});
await writeFile(new URL('products.json', WEB), JSON.stringify({date: today, updated: new Date().toISOString(), rates: await shippingRates(products), products}));
await writeFile(new URL('vectors.bin', WEB), bin);

const report = {date: today, articles: products.length, photos_analysees: products.filter(p => vectors.get(p.id)?.image === p.image).length,
  boutiques: Object.fromEntries(results.map(r => [r.source, r.error ? `${r.items.length} (${r.error})` : r.items.length]))};
await writeFile(new URL('status.json', import.meta.url), JSON.stringify(report, null, 1) + '\n');
console.log(`Analysées au total : ${report.photos_analysees}/${products.length}`);
