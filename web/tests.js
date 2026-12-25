// Tests hors ligne, sur des cas réels rencontrés dans les boutiques.
// Lancés par le robot (node --test) avant chaque collecte ; utilisables aussi dans un navigateur.
import {canon, findBrand, findCategory, finish, isMenswear, merge, normalizeSize, parse} from './catalog.js';
import {advise, benchmarks, dealScore, inflated, lookalikes, priceLine, suggestTarget, topDeals} from './deals.js';
import {DEFAULTS, buildRecap, recapText, suits, tired, worth} from './mine.js';
import {STARTERS, isStrong, prestige, tierOf, worldOf} from './brands.js';
import {harmony, outfit} from './fits.js';
import {createKeys, makeCode, send} from './push.js';
import {importCost, landed, readCart, roundest, survey} from './shipping.js';
import {features, rank, score, seeded, topTastes, train} from './taste.js';
import {compress, dot, principalAxes, unit} from './vision.js';

const same = (got, want, about) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw Error(`${about} : ${JSON.stringify(got)} au lieu de ${JSON.stringify(want)}`);
};
const cols = (...titles) => titles.map(title => ({title, handle: title.toLowerCase().replace(/\W+/g, '-')}));
const product = (o = {}) => ({
  id: 'gid://shopify/Product/7', title: 'Wool Jacket', url: 'https://x.fr/products/herno-wool-jacket', tags: ['Men'], collections: [],
  media: [{url: 'https://cdn.shopify.com/a.jpg'}], variants: [
    {price: {amount: 5000, currency: 'EUR'}, list_price: {amount: 20000}, availability: {available: true}, options: [{name: 'Size', label: 'Medium'}]},
    {price: {amount: 5000, currency: 'EUR'}, list_price: {amount: 20000}, availability: {available: false}, options: [{name: 'Size', label: 'Large'}]}], ...o});

export const TESTS = {
  'tailles'() {
    for (const [label, category, want] of [['Medium', '', 'M'], ['50 IT', 'Vestes', 'L'], ['50 INFORMATIQUE', 'Shorts', 'L'], ['W32/L34', 'Jeans', 'M'],
      ['L32/W36', 'Pantalons', 'L'], ['32x34', 'Jeans', 'M'], ['3032', 'Pantalons', 'S'], ['36W/32L', 'Pantalons', 'L'], ['34 Inch Waist', 'Pantalons', 'L'],
      ['Très petit', 'Vestes', 'XS'], ['Grand', 'Jeans', 'L'], ['3 (M)', 'Chemises', 'M'], ['XL (44)', 'Vestes', 'XL'], ['L/50', 'Pantalons', 'L'],
      ['L / BLACK', 'Vestes', 'L'], ['2 JP', 'Chemises', 'M'], ['3', 'Mailles', 'L'], ['MD', 'Vestes', 'M'], ['2XL', '', 'XXL'], ['TG', '', 'XL'],
      ['40', 'Chemises', 'M'], ['40', 'Vestes', 'L'], ['30/34/MAHOGANY BROWN', 'Pantalons', 'S'], ['W30XL32/BROWN', 'Jeans', 'S'], ['32 POUCES', 'Pantalons', 'M'],
      ['28S', 'Jeans', 'S'], ['38R', 'Vestes', 'M'], ['5XL', '', '5XL'], ['TU', '', 'TU']])
      same(normalizeSize(label, category), [want], `${label} ${category}`);
    same(normalizeSize('S/M'), ['S', 'M'], 'S/M');
  },
  'marques'() {
    for (const [title, tags, titles, options, want] of [
      ['Giacca in lana', [], ['Uomo'], {handle: 'stone-island_giacca-in-lana_nero'}, 'Stone Island'],
      ['Spiral Logo Hoodie Black', ['color-black'], ['Liberaiders', 'Hommes'], {handle: 'liberaiders-spiral-logo-hoodie'}, 'Liberaiders'],
      ['logo-print hoodie', ['men', 'stockholm-surfboard-club'], ['Sale'], {handle: 'stockholm-surfboard-club-logo-print'}, 'Stockholm Surfboard Club'],
      ['Sweat Chenille', ['BR_UNIFORM EXPERIMENT'], ['Homme'], {}, 'Uniform Experiment'],
      ['Logo Hoodie', ['Men'], ['Men'], {handle: 'overkill-logo-hoodie', source: 'Overkill'}, 'Overkill'],
      ['Chino vert', [], ['Vêtements'], {}, ''],
      ['La Giacca Down Jacket', ['brand_74', 'Clothing'], ['Men', 'Herno | All'], {}, 'Herno'],
      ['Sorin Jacket', ['brand_3118'], ['Men'], {}, ''],
      ['Nike Jordan x Awake NY Track Jacket', [], [], {}, 'Jordan'],
      ['Black Wool Jacket', ['black'], ['Black'], {handle: 'black-wool-jacket'}, ''],
      ['NN.07 Holiday Shorts', [], [], {}, 'NN07']])
      same(findBrand(title, tags, cols(...titles), options), want, title);
  },
  'catégories'() {
    for (const [title, want] of [['Sweat Shorts Black', 'Shorts'], ['Whitsome Shirt Jac Wall', 'Vestes'], ['Wool Overshirt', 'Vestes'], ['Classic Leather Belt', null],
      ['Suede Sneakers', null], ['Felpa con cappuccio', 'Sweats'], ['Pantalone in lana', 'Pantalons'], ['Rugby Polo Shirt', 'Polos'], ['Boxy Tee', 'T-shirts'],
      ['Doudoune légère', 'Vestes'], ['Wide Leg Jeans', 'Jeans'], ['Merino Cardigan', 'Mailles'], ['Signature Rib Vest - Black', 'T-shirts'], ['Down Vest Navy', 'Vestes']])
      same(findCategory(title, '', [], []), want, title);
  },
  'genre'() {
    same(isMenswear('Wool coat', ['Women'], cols('Men sale')), false, 'le tag prime sur la collection');
    same(isMenswear('Wool coat', [], cols('Men sale')), true, 'collection homme');
    same(isMenswear('Wool coat', [], []), false, 'sans indication');
    same(isMenswear('Wool coat', [], [], true), true, 'boutique homme');
  },
  'lecture d\'un produit'() {
    const p = parse('Test', product());
    same([p.price, p.old_price, p.discount, p.sizes, p.brand, p.category], [50, 200, 75, ['M'], 'Herno', 'Vestes'], 'champs');
    const dsm = parse('Test', product({title: 'Craig Green - Men\'s Quilt Jacket', url: 'https://x.fr/products/a'}));
    same([dsm.brand, dsm.title], ['Craig Green', 'Quilt Jacket'], 'marque avant « Men\'s »');
    same(parse('Test', product({title: 'Kids Wool Jacket'})), null, 'enfant');
    same(parse('Test', product({title: 'Wmns Wool Jacket'})), null, 'femme');
    const v = product().variants[0];
    same(parse('Test', product({variants: [{...v, price: {amount: 5000, currency: 'USD'}}]})), null, 'autre devise');
    same(parse('Test', product({variants: [{...v, list_price: {amount: 6000}}]})), null, 'petite remise');
  },
  'mémoire d\'un jour à l\'autre'() {
    const item = {id: 'A:1', source: 'A', title: 'Veste', brand: 'Herno', price: 80, old_price: 250, sizes: ['M'], labels: ['x']};
    const old = [{...item, price: 100, old_price: 200, since: '2026-12-01', seen: '2026-12-23', low: 90}, {id: 'B:1', source: 'B', title: 'Pull', price: 10, seen: '2026-12-23'},
      {id: 'B:2', source: 'B', title: 'Vieux', price: 10, seen: '2026-12-20'}, {id: 'A:9', source: 'A', title: 'Vendu', price: 1, seen: '2026-12-23'}];
    const out = merge(old, [{source: 'A', items: [item], error: null}, {source: 'B', items: [], error: 'HTTP 429'}], '2026-12-24');
    same(out.map(p => p.id).sort(), ['A:1', 'B:1'], 'vendu retiré, boutique en panne gardée un jour');
    const a = out.find(p => p.id === 'A:1');
    same([a.since, a.low, a.drop, 'labels' in a], ['2026-12-01', 80, 100, false], 'dates et prix');
    same([a.hist, a.ref, inflated(a)], [[['2026-12-01', 100], ['2026-12-24', 80]], 200, true], 'historique et prix barré relevé');
    const [later] = merge([a], [{source: 'A', items: [item], error: null}], '2027-01-05').filter(p => p.id === 'A:1');
    same([later.drop ?? null, later.hist.length], [null, 2], 'la baisse n\'est plus signalée après une semaine');
  },
  'marques unifiées'() {
    const p = (brand, title, handle = '') => ({brand, title, labels: [handle]});
    const out = finish([p('Foobar', 'a'), p('Foobar', 'b'), p('FOOBAR', 'c'), p('', 'Foobar Tee'), p('', 'Tee', 'foobar-tee')]);
    same(out.map(x => x.brand), Array(5).fill('Foobar'), 'écriture et déduction');
  },
  'bonnes affaires'() {
    const p = (i, brand, price, old_price, more) => ({id: i, brand, source: 'S' + i, category: 'Vestes', price, old_price, discount: Math.round(100 - 100 * price / old_price), ...more});
    const peers = [100, 110, 120, 130, 140, 150, 160].map((x, i) => p(i, 'Herno', x, 300));
    const marks = benchmarks(peers), good = p(20, 'Herno', 50, 100), fake = p(21, 'Herno', 130, 1300);
    same(marks.get('Herno|Vestes'), 130, 'médiane');
    if (!(dealScore(marks, good) > dealScore(marks, fake))) throw Error('un vrai petit prix doit battre un prix barré énorme');
    same(topDeals([...peers, good], marks).map(x => x.brand).length, 2, 'deux par marque');
    same(topDeals([p(1, 'A', 10, 100, {ref: 20})], marks), [], 'prix barré gonflé écarté');
    const v = Array.from({length: 64}, (_, i) => i ? 0 : 127), w = v.map((_, i) => i === 1 ? 127 : 0);
    const near = lookalikes({...good, vec: v}, [p(30, 'Herno', 40, 100, {vec: v}), p(31, 'Autre', 40, 100, {vec: v}), p(32, 'Herno', 40, 100, {vec: w})]);
    same([near.same.map(x => x.id), near.similar.map(x => x.id)], [[30], [31]], 'même article et similaires');
  },
  'acheter ou attendre'() {
    const today = '2027-01-20', marks = new Map([['Herno|Vestes', 100]]);
    const p = (price, more) => ({brand: 'Herno', category: 'Vestes', price, old_price: 300, ref: 300, low: price, since: '2027-01-01', ...more});
    const kind = (x, other) => { const a = advise(x, {marks, today, other}); return [a.kind, a.title]; };
    same(kind(p(60)), ['buy', 'Achète maintenant'], 'très bas');
    same(kind(p(80)), ['buy', 'Bon prix'], 'bas');
    same(kind(p(100)), ['ok', 'Prix correct'], 'moyen');
    same(kind(p(130)), ['wait', 'Attends une baisse'], 'cher');
    same(kind(p(60, {low: 50})), ['wait', 'Attends un peu'], 'déjà vu moins cher');
    same(kind(p(60, {ref: 200})), ['wait', 'Méfie-toi de la remise'], 'prix barré relevé');
    same(kind(p(60), {price: 50, source: 'X'}), ['wait', 'Moins cher ailleurs'], 'ailleurs');
    same(kind(p(100, {drop: 140})), ['buy', 'C\'est le bon moment'], 'baisse récente');
    same([kind(p(100, {drop: 106})), kind(p(100, {low: 95}))], [['ok', 'Prix correct'], ['ok', 'Prix correct']], 'un arrondi de change ne compte pas');
    same(kind(p(60, {brand: ''})), ['ok', 'Prix correct'], 'sans comparaison, pas d\'avis tranché');
    same(advise(p(60), {marks, today}).days, 19, 'durée de suivi');
    same(priceLine(p(60, {hist: [['2027-01-01', 90], ['2027-01-10', 60]]}), today), [['2027-01-01', 90], ['2027-01-10', 60], [today, 60]], 'courbe jusqu\'à aujourd\'hui');
    same(priceLine(p(60, {since: today}), today), [[today, 60]], 'premier jour');
    same([suggestTarget(p(200)), suggestTarget(p(200, {low: 150})), suggestTarget(p(12))], [170, 145, 10], 'prix d\'alerte conseillé');
  },
  'récap du soir'() {
    const today = '2027-01-20', p = (id, brand, price, more) => ({id, brand, source: 'S', title: 'T' + id, category: 'Vestes', price, old_price: 300, ref: 300, low: price, discount: Math.round(100 - price / 3), sizes: ['M'], since: '2026-12-01', ...more});
    const marks = new Map([...'ABCDEFGH'].map(b => [b + '|Vestes', 100]));
    const catalog = [...'ABCDEFG'].map((b, i) => p('n' + b, b, 40 + i, {since: today})).concat(p('vieux', 'H', 20), p('nA2', 'A', 41, {since: today}), p('XL', 'H', 10, {since: today, sizes: ['XL']}), p('like', 'Z', 70), p('alerte', 'Y', 80));
    const swipes = new Map([['nB', {id: 'nB', action: 'nope', product: {price: 41}}], ['like', {id: 'like', action: 'like', product: {price: 100}}]]);
    const input = {catalog, settings: {...DEFAULTS, cats: ['Vestes']}, swipes, alerts: {alerte: {target: 90}, nC: {target: 1}}, marks, model: null};
    const one = buildRecap({...input, today});
    same(one.ids, ['nA', 'nC', 'nD', 'nE', 'nF'], 'cinq nouveautés, une par marque, sans le refusé ni la mauvaise taille');
    same([one.hits, one.drops, one.news.hits], [['alerte'], ['like'], ['alerte']], 'alertes et baisses');
    same(buildRecap({...input, settings: DEFAULTS, today}).ids.length, 2, 'deux par catégorie au plus');
    const again = buildRecap({...input, previous: one, today});
    same([again.ids, again.news], [one.ids, {hits: [], drops: []}], 'même récap toute la journée, sans répéter les alertes');
    const hidden = catalog.find(x => x.id === 'nC').brand, full = buildRecap({...input, settings: {...input.settings, brands: {...DEFAULTS.brands, hidden: [hidden]}}, previous: one, today});
    same([full.ids.slice(0, 4), full.ids.length], [['nA', 'nD', 'nE', 'nF'], 5], 'une marque masquée est remplacée dans la journée');
    const next = buildRecap({...input, previous: one, today: '2027-01-21'});
    same(next.ids.some(id => one.ids.includes(id)), false, 'rien de déjà proposé le lendemain');
    same(next.ids.slice(0, 2), ['nA2', 'nG'], 'les nouveautés restantes d\'abord');
    const byId = new Map(catalog.map(x => [x.id, x])), t = recapText(one, byId);
    same([t.title.replace(/\s/g, ' '), t.body.split('\n').length], ['Alerte : Y à 80 €', 2], 'texte de la notification');
    same(recapText({ids: [], news: {hits: [], drops: []}}, byId).body, 'Rien de nouveau à tes critères ce soir.', 'soir vide');
  },
  'niveau des marques'() {
    const p = (brand, more) => ({brand, category: 'Vestes', old_price: 100, price: 50, discount: 50, sizes: ['M'], source: 'S', ...more});
    same([tierOf(p('Stone Island')), tierOf(p('Kappa')), tierOf(p('Luke 1977')), tierOf(p('Inconnue')), tierOf(p('Inconnue', {old_price: 400}))], [3, 1, 0, 1, 2], 'niveaux');
    same([worldOf(p('A Bathing Ape')), worldOf(p('Neighborhood')), worldOf(p('Inconnue'))], ['street', 'japon', null], 'univers');
    same(STARTERS.filter(b => canon(b) !== b), [], 'même écriture que dans la collecte');
    same(STARTERS.filter(b => !isStrong(b)), [], 'les marques proposées à l\'accueil sont toutes fortes');
    if (!(prestige(p('Stone Island')) > prestige(p('HUF')) && prestige(p('HUF')) > prestige(p('Kappa')))) throw Error('ordre de prestige');
    same(finish([{...p('Gym King'), title: 'a'}, {...p('Stone Island'), title: 'b'}]).map(x => x.brand), ['Stone Island'], 'basiques retirés de la collecte');
  },
  'ce qui passe tes filtres'() {
    const p = (brand, discount, more) => ({brand, category: 'Vestes', old_price: 300, price: 100, discount, sizes: ['M'], source: 'S', ...more}), s = {...DEFAULTS, min_discount: 65};
    same([suits(p('Stone Island', 52), s), suits(p('HUF', 52), s), suits(p('HUF', 70), s), suits(p('Stone Island', 45), s)], [true, false, true, false], 'seuil à part pour les marques fortes');
    same([suits(p('Kappa', 70), s), suits(p('Kappa', 70), {...s, favs: ['Kappa']}), suits(p('Kappa', 70), {...s, level: 'tout'})], [false, true, true], 'une favorite passe toujours');
    same([suits(p('HUF', 70), {...s, level: 'fortes'}), suits(p('HUF', 70), {...s, auto: ['HUF']})], [false, false], 'niveau et marque écartée');
    if (!(worth(p('Stone Island', 60), {marks: new Map(), model: null, settings: s}) > worth(p('Kappa', 60), {marks: new Map(), model: null, settings: s}))) throw Error('la marque forte doit passer devant');
  },
  'marques écartées'() {
    const no = (brand, n, action = 'nope') => Array.from({length: n}, () => ({action, product: {brand}}));
    const all = [...no('Makia', 9), ...no('Stone Island', 20), ...no('HUF', 9), ...no('HUF', 1, 'like'), ...no('Volcom', 7), ...no('Obey', 9), ...no('Edwin', 9), ...no('', 30)];
    same(tired(all, {...DEFAULTS, keep: ['Obey'], favs: ['Edwin']}), ['Makia'], 'seulement les refus répétés, jamais les fortes, favorites ou gardées');
  },
  'tenue complète'() {
    const p = (id, category, look, brand, price = 50) => ({id, category, look: [look], brand, price, old_price: price * 2, title: 't', discount: 50, sizes: ['M'], source: 'S'});
    const veste = p('v', 'Vestes', 'kaki', 'Stone Island'), pool = [p('p1', 'Pantalons', 'violet', 'A'), p('p2', 'Pantalons', 'noir', 'B'), p('t1', 'T-shirts', 'rouge', 'C'), p('t2', 'T-shirts', 'blanc', 'D'), p('s', 'Shorts', 'noir', 'E'), veste];
    const f = outfit(veste, pool);
    same([f.pieces.map(x => x.id), f.total, f.saved], [['v', 't2', 'p2'], 150, 150], 'couche, haut, bas, couleurs accordées, pas de short sous une veste');
    if (outfit(veste, pool, () => .5, 1).pieces.map(x => x.id).join() === f.pieces.map(x => x.id).join()) throw Error('« autre idée » doit changer la tenue');
    same([harmony('rouge', 'vert') < .3, harmony('kaki', 'noir')], [true, 1], 'accords');
  },
  'duels'() {
    const v = i => Array.from({length: 64}, (_, k) => k === i ? 127 : 0), item = (i, k) => ({id: k, source: 'X', category: 'Vestes', brand: '', title: '', price: 100, discount: 60, vec: v(i)});
    const w = train(Array.from({length: 12}, (_, k) => [{product: item(1, k), action: 'plus'}, {product: item(2, k), action: 'moins'}]).flat());
    if (!(score(w, item(1)) > .6 && score(w, item(2)) < .4)) throw Error('un duel doit apprendre');
  },
  'classement par valeur'() {
    const items = Array.from({length: 100}, (_, i) => ({id: i, source: 'S', brand: 'B' + i % 20, category: 'C' + i % 3, title: 't', price: 50, discount: 60}));
    const out = rank(items, null, 20, seeded(4), p => p.id >= 60 ? 1 : 0);
    if (out.filter(p => p.id >= 60).length < 17) throw Error('les pièces de valeur doivent dominer');
  },
  async 'signal de notification'() {
    const keys = await createKeys(), now = Date.parse('2027-01-20T18:00:00Z');
    let got;
    const status = await send(makeCode('https://push.example/abc', keys), {site: 'https://x.fr/', now, send: async (url, o) => { got = {url, ...o}; return {status: 201}; }});
    same([status, got.url, got.method, got.body ?? null, got.headers.TTL], [201, 'https://push.example/abc', 'POST', null, '14400'], 'signal vide');
    const [, jwt, k] = got.headers.Authorization.match(/^vapid t=(.+), k=(.+)$/), [head, claims, sign] = jwt.split('.');
    const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    same(JSON.parse(atob(claims.replace(/-/g, '+').replace(/_/g, '/'))), {aud: 'https://push.example', exp: now / 1000 + 43200, sub: 'https://x.fr/'}, 'contenu signé');
    const key = await crypto.subtle.importKey('raw', bytes(k), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
    same(await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, key, bytes(sign), new TextEncoder().encode(head + '.' + claims)), true, 'signature valable');
  },
  'axes d\'image'() {
    const rng = seeded(3), list = Array.from({length: 300}, () => {
      const a = rng() - .5, b = rng() - .5;
      return unit([a * 4, b * 2, .3 + a, rng() * .01, rng() * .01, 1]);
    });
    const {mean, axes} = principalAxes(list, 2, 40);
    if (Math.abs(dot(axes[0], axes[1])) > 1e-4 || Math.abs(dot(axes[0], axes[0]) - 1) > 1e-4) throw Error('axes non orthonormés');
    if (Math.abs(axes[0][0]) < .7) throw Error('le premier axe ne suit pas la plus grande variation');
    const c = compress(list[0], {mean, axes});
    if (Math.abs(Math.hypot(...c) - 127) > 2) throw Error('longueur perdue');
  },
  'prix livré'() {
    const rates = {'Slam Jam': {fee: 13, free: 200}, Albam: {fee: 25, free: null}, Goodhood: {fee: null, free: null}, 'END.': {fee: 7.99, free: 140}, 'size?': {fee: 5, free: null}};
    const of = (source, price) => { const l = landed({source, price}, rates); return [l.total, l.mode, l.about]; };
    same(of('Slam Jam', 100), [113, 'ue', false], 'UE, port payant');
    same(of('Slam Jam', 200), [200, 'ue', false], 'UE, port offert au seuil');
    same(of('Albam', 100), [155.6, 'livraison', true], 'taxes à la livraison');
    same(of('END.', 100), [107.99, 'inconnu', false], 'taxes inconnues, non comptées');
    same(of('size?', 150), [155, 'compris', false], 'compris jusqu\'à 150 €');
    same(landed({source: 'size?', price: 200}, rates).mode, 'livraison', 'plus au-delà');
    same(of('Goodhood', 100), [null, 'compris', false], 'port inconnu : aucun total inventé');
    same(of('Goodhood', 300), [300, 'compris', false], 'port offert annoncé');
    same(landed({source: 'Boutique disparue', price: 50}, undefined).total, null, 'boutique inconnue');
    same(importCost(200, 0), {duty: 24, handling: 2, vat: 44.8, total: 70.8}, 'droit normal au-delà de 150 €');
  },
  async 'relevé des frais de port'() {
    const option = (title, amount) => ({title, totals: [{type: 'total', amount}]});
    const cart = o => ({currency: 'EUR', totals: [{type: 'subtotal', amount: 9000}], fulfillment: {methods: [{type: 'shipping', groups: o ? [{options: o}] : []}]}});
    same(readCart(cart([option('Express', 2500), option('Retrait en magasin', 0), option('Standard', 1300)])).fee, 13, 'le moins cher, hors magasin');
    same(readCart(cart()), null, 'sans option');
    same(roundest(187, 212), 200, 'seuil rond');
    const list = [40, 80, 120, 149, 151, 210, 400].map(price => ({source: 'X', price})), ask = free => async p => ({price: p.price, fee: free && p.price >= free ? 0 : 9});
    same(await survey('X', list, 'j', ask(150), 0), {at: 'j', fee: 9, free: 150}, 'seuil retrouvé');
    same(await survey('X', list, 'j', ask(0), 0), {at: 'j', fee: 9, free: null}, 'jamais offert');
    same(await survey('X', list, 'j', async () => null, 0), null, 'boutique muette');
  },
  'goût appris sur les images seules'() {
    const rng = seeded(7), axis = unit(Array.from({length: 64}, () => rng() - .5));
    const items = Array.from({length: 600}, (_, i) => {
      const v = unit(Array.from({length: 64}, (_, k) => rng() - .5 + (i % 3 ? -1 : 1) * axis[k] * 1.2));
      return {id: i, liked: i % 3 === 0, source: 'X', category: 'Vestes', brand: '', title: '', price: 100, discount: 60, vec: Array.from(v, x => Math.round(127 * x))};
    });
    const w = train(items.slice(0, 60).map((product, at) => ({product, at, action: product.liked ? 'like' : 'nope'})));
    const right = items.slice(60).filter(p => score(w, p) > .5 === p.liked).length / 540;
    if (right < .9) throw Error(`seulement ${right} de bonnes réponses`);
  },
  'classement varié'() {
    const items = Array.from({length: 60}, (_, i) => ({id: i, source: 'S' + i % 5, brand: 'B' + i % 6, category: 'C' + i % 4, title: 't', price: 50, discount: 60}));
    const out = rank(items, null, 30, seeded(2));
    same(out.length, 30, 'longueur');
    same(new Set(out.map(p => p.id)).size, 30, 'sans doublon');
    for (let i = 1; i < 30; i++) if (out[i].brand === out[i - 1].brand) throw Error('deux fois la même marque de suite');
    same(train([{product: items[0], action: 'like'}]), null, 'trop peu de swipes');
    same(topTastes({'marque:Herno': 2, v1: 9, 'look:noir': 1, 'cat:Jeans': -1}), ['Herno', 'noir'], 'goûts affichés');
    same(features({title: 'A', category: 'c', source: 's', price: 1, discount: 50}).biais, 1, 'ancien swipe sans image');
  },
};
