import {BRAND_QUERIES, LEVELS, STARTERS, WORLDS, isKnown, isStrong, prestige, tierOf, worldOf} from './brands.js';
import {CATEGORIES, LETTER_SIZES, collectAll, details, finish, memory, normalizeSize} from './catalog.js';
import {benchmarks, dealScore, dropped, lookalikes, money, priceLine, suggestTarget, usual} from './deals.js';
import {outfit} from './fits.js';
import {SITE, SITES} from './sites.js';
import {MIN_SWIPES, rank, score, topTastes, train} from './taste.js';
import {DEFAULTS, adviceFor, allowed, buildRecap, fetchCatalog, fits as fitsRule, liked, localDate, loves, suits, tired, worth} from './mine.js';
import {createKeys, makeCode} from './push.js';
import {landed} from './shipping.js';
import * as store from './store.js';

const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const PAGE = 40, LIVE_MAX_AGE = 3 * 864e5;
const LIVE_QUERIES = ['jackets coats', 'knitwear hoodies', 't-shirts shirts polo', 'trousers jeans shorts'];

let catalog = [], byId = new Map(), updated = null, etag = null, rates = {};   // articles en promo
let settings = DEFAULTS, swipes = new Map(), model = null;         // ce que l'app sait de toi
let queue = [], history = [], remaining = 0, since = 0;            // pile en cours
let updating = null, quiet = false;
let marks = new Map();                                             // prix habituels par marque et catégorie
let alerts = {};                                                   // prix d'alerte : id → {target, at, product, told}
let follows = [];                                                  // recherches suivies : {q, cat, seen: [ids]}

/* Outils */
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e[k] = v;
    else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.filter(c => c != null && c !== false));
  return e;
}
// Remplace le contenu en ignorant les morceaux absents.
const put = (box, ...children) => box.replaceChildren(...children.filter(c => c != null && c !== false));
const icon = act => { const s = $(`[data-act=${act}] svg, #icon-${act}`).cloneNode(true); s.removeAttribute('id'); s.removeAttribute('hidden'); return s; };
const count = n => n.toLocaleString('fr-FR');
const plural = (n, one, many) => `${count(n)} ${n > 1 ? many : one}`;
const safe = u => /^https:\/\//.test(u) ? u : '#';
const fold = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const bySize = (a, b) => (LETTER_SIZES.indexOf(a) + 1 || 99) - (LETTER_SIZES.indexOf(b) + 1 || 99);
function photoUrl(p, width) {
  try {
    const u = new URL(p.image);
    if (u.hostname === 'cdn.shopify.com' || u.pathname.includes('/cdn/shop/')) { u.searchParams.set('width', width); return safe(u.href); }
  } catch {}
  return safe(p.image);
}
function photo(p, width) {
  const box = el('div', {class: 'photo'});
  const img = el('img', {alt: `${p.brand} ${p.title}`.trim(), draggable: 'false', loading: width < 600 ? 'lazy' : 'eager', decoding: 'async'});
  img.onload = () => { box.style.setProperty('--r', img.naturalWidth / img.naturalHeight || 1); img.classList.add('ready'); };
  img.onerror = () => { box.classList.add('broken'); };
  img.src = photoUrl(p, width);
  box.append(img);
  return box;
}
const price = p => el('div', {class: 'price'}, el('b', {}, money(p.price)), el('s', {}, money(p.old_price)), el('em', {}, `−${p.discount} %`), delivered(p));
// « livré » seulement quand tout est connu ; sinon on dit ce qui manque.
function delivered(p, short) {
  const l = landed(p, rates), about = l.about ? '≈ ' : '';
  const text = l.total == null ? short ? '' : 'port non communiqué' : l.mode === 'inconnu' ? `${money(l.total)} port compris` : l.total === p.price ? 'livraison offerte' : `${about}${money(l.about ? Math.round(l.total) : l.total)} livré`;
  return text && el('span', {class: 'landed'}, text);
}
function deliveryRows(p, row) {
  const l = landed(p, rates), {extra} = l, taxes = extra && `≈ ${money(Math.round(extra.total))}`;
  const offer = l.free > p.price ? `, offert dès ${money(l.free)}` : '';
  return [row('Article', money(p.price)), row('Port vers la France', l.fee == null ? 'Non communiqué' + offer : l.fee === 0 ? 'Offert' : money(l.fee) + offer),
    row('Douane et TVA', {ue: 'Rien à ajouter', compris: 'Déjà comprises', inconnu: `Peut-être ${taxes} en plus`}[l.mode] || taxes),
    l.total != null && el('li', {class: 'sum'}, el('span', {}, l.mode === 'inconnu' ? 'Total, port compris' : 'Total livré'), el('span', {}, l.about ? '≈ ' + money(Math.round(l.total)) : money(l.total)))];
}
const deliveryNote = p => ({
  caisse: 'Estimation pour un vêtement seul : la boutique ajoute droits et TVA au paiement, sauf s\'ils sont déjà dans son prix.',
  livraison: 'Estimation pour un vêtement seul : droits et TVA se paient au transporteur, qui peut ajouter ses frais.',
  inconnu: 'La boutique ne dit pas clairement si droits et TVA sont compris pour la France. Vérifie au paiement.',
})[landed(p, rates).mode];
let toastTimer;
function toast(text, ms = 3500, act, label = 'Annuler') {
  $('#toast').replaceChildren(el('span', {}, text), ...(act ? [el('button', {onclick: () => { $('#toast').hidden = true; act(); }}, label)] : []));
  $('#toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').hidden = true, ms);
}
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };
const sum = list => list.reduce((a, b) => a + b, 0);
const dayAgo = n => localDate(new Date(Date.now() - n * 864e5));
function when(iso) {
  if (!iso) return 'jamais';
  const d = new Date(iso), time = d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
  const days = Math.round((Date.parse(localDate()) - Date.parse(localDate(d))) / 864e5);
  return days <= 0 ? `aujourd'hui à ${time}` : days === 1 ? `hier à ${time}` : d.toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'});
}

/* Données */
async function loadCatalog(force) {
  const fresh = await fetchCatalog(force ? 'reload' : 'no-cache', force ? null : etag);
  if (!fresh) return false;
  ({products: catalog, etag, updated, rates} = fresh);
  applyLive(await store.get('live'));
  return true;
}
// Superpose les articles trouvés en direct depuis l'app, tant que le robot n'est pas repassé.
function applyLive(live) {
  byId = new Map(catalog.map(p => [p.id, p]));
  if (live && Date.parse(live.at) > Date.parse(updated) && Date.now() - Date.parse(live.at) < LIVE_MAX_AGE) {
    for (const p of live.items) {
      const known = byId.get(p.id);
      if (known) Object.assign(known, p);
      else { catalog.push(p); byId.set(p.id, p); }
    }
    updated = live.at;
  }
  marks = benchmarks(catalog); values.clear();
}
const matches = (p, s = settings) => suits(p, s), fits = p => fitsRule(p, settings);
// Intérêt d'une pièce pour toi, gardé en mémoire tant que rien ne change.
const values = new Map();
function value(p) {
  let v = values.get(p.id);
  if (v === undefined) values.set(p.id, v = worth(p, {marks, model, settings}));
  return v;
}
function learn(announce) {
  model = train([...swipes.values()]); values.clear();
  // Une marque refusée encore et encore n'est plus proposée.
  const auto = tired(swipes.values(), settings), added = auto.filter(b => !settings.auto.includes(b));
  if (auto.join() === settings.auto.join()) return;
  settings = {...settings, auto}; store.set('settings', settings);
  if (announce && added.length) toast(`J'écarte ${added.join(', ')} : tu dis toujours non.`, 6000, () => keepBrand(added[0]), 'La garder');
}
function keepBrand(brand) {
  saveSettings({auto: settings.auto.filter(b => b !== brand), keep: [...new Set([...settings.keep, brand])]});
  refreshView(); toast(`${brand} reste dans ton fil.`);
}
function star(brand) {
  const on = !settings.favs.includes(brand);
  saveSettings({favs: on ? [...settings.favs, brand] : settings.favs.filter(b => b !== brand), auto: settings.auto.filter(b => b !== brand),
    brands: {...settings.brands, hidden: settings.brands.hidden.filter(b => b !== brand)}});
  buzz(10);
  return on;
}
function saveSettings(change) {
  settings = {...settings, ...change};
  store.set('settings', settings);
  values.clear();
  queue = [];                    // la pile sera refaite avec les nouveaux critères
}

/* Marques : masquer d'un geste, ou tout voir */
function hideBrand(brand) {
  const before = settings.brands, keep = $('#decouvrir').hidden ? null : queue.filter(p => p.brand !== brand);
  $('#product').close();
  saveSettings({brands: {...before, hidden: [...new Set([...before.hidden, brand])], only: before.only.filter(x => x !== brand)}});
  // En pleine pile, on garde l'ordre des cartes : seule la marque masquée disparaît.
  if (keep?.length) { remaining = keep.length; queue = keep; history = history.filter(p => p.brand !== brand); }
  refreshView();
  toast(`${brand} ne s'affichera plus.`, 6000, () => { saveSettings({brands: before}); refreshView(); });
}
const hash = brand => '#marque/' + encodeURIComponent(brand);
let brandCat = '', brandAll = false;
function showBrand() {
  const brand = brandOf(), hidden = !allowed(settings.brands, brand);
  if (!brand) return location.replace('#decouvrir');
  // Ici la marque a été demandée : on ignore le choix des marques et des boutiques, pas les tailles ni la remise.
  const open = {...settings, brands: DEFAULTS.brands, shops: DEFAULTS.shops, cats: [], level: 'tout', auto: []}, fav = settings.favs.includes(brand);
  $('#brandStar').textContent = fav ? '★ Dans tes marques' : '☆ Ajouter à mes marques';
  $('#brandStar').onclick = () => { toast(star(brand) ? `${brand} passe en premier partout.` : `${brand} retirée de tes marques.`); showBrand(); };
  const every = catalog.filter(p => p.brand === brand), mine = every.filter(p => matches(p, open)), base = brandAll ? every : mine;
  const cats = CATEGORIES.filter(c => base.some(p => p.category === c));
  if (!cats.includes(brandCat)) brandCat = '';
  $('#brandName').textContent = brand;
  $('#brandLead').textContent = !every.length ? 'Aucun article en promo pour le moment.'
    : `${plural(mine.length, 'article', 'articles')} à tes critères, sur ${count(every.length)} en promo.`;
  $('#brandHide').textContent = hidden ? 'Réafficher cette marque' : 'Masquer cette marque';
  $('#brandHide').onclick = () => {
    if (!hidden) return hideBrand(brand);
    const b = settings.brands;
    saveSettings({brands: b.mode === 'only' ? {...b, only: [...b.only, brand], hidden: b.hidden.filter(x => x !== brand)} : {...b, hidden: b.hidden.filter(x => x !== brand)}});
    refreshView(); toast(`${brand} s'affiche de nouveau.`);
  };
  $('#brandChips').replaceChildren(
    chip('À mes critères', () => { brandAll = false; showBrand(); }, !brandAll), chip('Toutes tailles et remises', () => { brandAll = true; showBrand(); }, brandAll),
    ...(cats.length > 1 ? cats.map(c => chip(c, () => { brandCat = brandCat === c ? '' : c; showBrand(); }, c === brandCat)) : []));
  list = base.filter(p => !brandCat || p.category === brandCat).sort((a, b) => b.discount - a.discount || a.price - b.price);
  $('#brandGrid').replaceChildren(); shown = 0;
  if (!list.length) $('#brandGrid').append(el('p', {class: 'note'}, 'Rien à tes critères. Essaie « Toutes tailles et remises ».'));
  more();
}

/* Découvrir */
const seen = id => { const a = swipes.get(id)?.action; return !!a && a !== 'plus'; };
// Les fils de l'écran Swiper.
const DECKS = {
  toi: ['Pour toi', () => true], favs: ['Mes marques', p => loves(p, settings)], fortes: ['Marques fortes', p => tierOf(p) === 3],
  neuf: ['Nouveau', p => p.since >= dayAgo(1)], street: [WORLDS.street], tech: [WORLDS.tech], japon: [WORLDS.japon], luxe: [WORLDS.luxe], skate: [WORLDS.skate], work: [WORLDS.work],
  fou: ['−70 % et plus', p => p.discount >= 70], mini: ['Moins de 60 €', p => p.price < 60]};
const deckKey = () => settings.deck === 'favs' && !settings.favs.length || !DECKS[settings.deck] ? 'toi' : settings.deck;
const inDeck = p => { const k = deckKey(); return DECKS[k][1] ? DECKS[k][1](p) : worldOf(p) === k; };
function fill() {
  const items = catalog.filter(p => !seen(p.id) && matches(p) && inDeck(p));
  remaining = items.length;
  queue = rank(items, model, 40, Math.random, p => .55 * prestige(p) + .45 * dealScore(marks, p) + (loves(p, settings) ? .35 : 0));
  since = 0;
}
function chip(text, open, on) { return el('button', {class: on ? 'on' : '', onclick: open}, text); }
const ruleLabel = (rule, one, many) => rule.mode === 'only' ? plural(rule.only.length, one, many)
  : rule.hidden.length ? plural(rule.hidden.length, 'masquée', 'masquées') : 'toutes';
function drawDecks() {
  const now = deckKey(), keys = Object.keys(DECKS).filter(k => k !== 'favs' || settings.favs.length);
  $('#decks').replaceChildren(...keys.map(k => { const b = chip(DECKS[k][0], () => { history = []; saveSettings({deck: k}); drawDecks(); draw(); }, k === now); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === now); return b; }));
  const on = $('#decks .on'); if (on) $('#decks').scrollLeft = on.offsetLeft - 70;
  const s = settings; $('#filterBtn .dotOn').hidden = !(s.cats.length || s.max_price || s.level !== DEFAULTS.level || s.min_discount !== DEFAULTS.min_discount);
}
function draw() {
  if (!queue.length) fill();
  const deck = $('#deck');
  $('#undo').disabled = !history.length;
  $('#actions').hidden = !queue.length && !history.length;
  $$('#actions [data-act], #info').forEach(b => b.disabled = !queue.length);
  const brand = queue[0]?.brand;
  $('#hide').disabled = !brand; $('#hide').setAttribute('aria-label', brand ? `Masquer ${brand}` : 'Masquer la marque'); $('#hide').title = brand ? `Masquer ${brand}` : '';
  if (!queue.length) {
    const narrow = catalog.some(p => !seen(p.id)), all = deckKey() === 'toi';
    deck.replaceChildren(el('div', {class: 'empty'}, el('h2', {}, all ? 'Tu as tout vu.' : `Plus rien dans « ${DECKS[deckKey()][0]} ».`),
      el('p', {}, narrow ? 'Cherche de nouveaux articles, ou élargis tes filtres.' : 'Reviens après la prochaine collecte.'),
      all ? el('button', {class: 'btn', onclick: () => update()}, 'Mettre à jour') : el('button', {class: 'btn', onclick: () => { saveSettings({deck: 'toi'}); drawDecks(); draw(); }}, 'Revenir à Pour toi'),
      el('button', {class: 'link', onclick: openFilters}, 'Modifier mes filtres')));
    return;
  }
  // Garde la carte déjà affichée dessous : pas de clignotement entre deux swipes.
  const ready = new Map([...deck.querySelectorAll('.card:not(.gone)')].map(c => [c.dataset.id, c]));
  const [top, under] = queue.slice(0, 2).map(p => ready.get(p.id) || card(p));
  for (const c of deck.querySelectorAll(':scope > :not(.gone)')) if (c !== top && c !== under) c.remove();
  top.classList.add('settle'); top.id = 'top'; top.inert = false; top.style.transform = '';
  if (under) { under.removeAttribute('id'); under.inert = true; deck.prepend(under); }
  if (top.parentNode !== deck) deck.append(top);
  if (queue[2]) new Image().src = photoUrl(queue[2], 1080);
}
// Prolonge le fond de la photo jusqu'aux bords de l'écran : sa couleur si le fond est uni, un flou sinon.
function extend(box, p) {
  const mini = el('img', {class: 'backdrop', crossorigin: 'anonymous', alt: '', draggable: 'false'});
  mini.onload = () => {
    try {
      const w = 32, h = 40, c = el('canvas', {width: w, height: h}).getContext('2d', {willReadFrequently: true});
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(mini, 0, 0, w, h);
      const d = c.getImageData(0, 0, w, h).data, at = (x, y) => [0, 1, 2].map(k => d[4 * (y * w + x) + k]);
      const corners = [at(1, 1), at(w - 2, 1), at(1, 6), at(w - 2, 6)], mean = [0, 1, 2].map(k => corners.reduce((s, v) => s + v[k], 0) / 4);
      if (corners.some(v => v.some((x, k) => Math.abs(x - mean[k]) > 12))) return;
      box.classList.add('plain'); box.style.background = `rgb(${mean.map(Math.round)})`;
    } catch {}
  };
  // Une boutique qui refuse la lecture de l'image garde le fond flouté.
  mini.onerror = () => { mini.onerror = null; mini.removeAttribute('crossorigin'); mini.src = photoUrl(p, 64); };
  mini.src = photoUrl(p, 65);
  box.prepend(mini);
}
const lastSize = p => p.sizes.length === 1 && settings.sizes.includes(p.sizes[0]) ? p.sizes[0] : null;
const sizePills = p => [...p.sizes].sort(bySize).slice(0, 6).map(z => el('i', {class: settings.sizes.includes(z) ? 'mine' : ''}, z));
function card(p) {
  const a = advice(p);
  const picture = photo(p, 1080);
  extend(picture, p);
  const c = el('article', {class: 'card', 'data-id': p.id}, picture,
    el('div', {class: 'text'},
      el('div', {class: 'tags'},
        loves(p, settings) ? el('div', {class: 'tag fav'}, '★ Ta marque') : null,
        lastSize(p) && el('div', {class: 'tag hot'}, `Dernière taille : ${lastSize(p)}`),
        a.kind !== 'ok' ? el('div', {class: 'tag is-' + a.kind}, a.short.includes('habituel') ? a.title : a.short) : p.since === localDate() && el('div', {class: 'tag new'}, 'Nouveau'),
        p.match >= 65 ? el('div', {class: 'tag'}, `${p.match} % ton style`) : p.discovery && el('div', {class: 'tag'}, 'Découverte')),
      p.brand ? el('a', {class: 'big', href: hash(p.brand), draggable: 'false', 'aria-label': `Voir tout ${p.brand}`}, p.brand) : el('div', {class: 'big'}, p.source),
      el('div', {class: 'name'}, p.title), price(p),
      el('div', {class: 'where'}, ...sizePills(p), el('span', {}, `chez ${p.source}`))),
    ...['like', 'nope', 'super'].map(k => el('div', {class: 'stamp ' + k}, el('span', {}, icon(k)))));
  drag(c, p);
  return c;
}
function drag(c, p) {
  let x0, y0, dx = 0, dy = 0, t0, on = false;
  const choice = () => dy < -90 && -dy > Math.abs(dx) ? 'super' : dx > 90 ? 'like' : dx < -90 ? 'nope' : null;
  c.onpointerdown = e => {
    if (c.id !== 'top' || e.button || e.target.closest('a.big')) return;
    on = true; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; t0 = e.timeStamp;
    c.setPointerCapture(e.pointerId); c.classList.remove('settle');
  };
  c.onpointermove = e => {
    if (!on) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    c.style.transform = `translate(${dx}px,${Math.min(dy, 40)}px) rotate(${dx / 24}deg)`;
    const up = dy < 0 && -dy > Math.abs(dx);
    const power = {like: up ? 0 : dx / 110, nope: up ? 0 : -dx / 110, super: up ? -dy / 110 : 0};
    for (const k in power) c.querySelector('.stamp.' + k).style.opacity = Math.max(0, Math.min(1, power[k]));
  };
  const back = () => { on = false; c.classList.add('settle'); c.style.transform = ''; c.querySelectorAll('.stamp').forEach(s => s.style.opacity = 0); };
  c.onpointerup = e => {
    if (!on) return;
    on = false;
    // Un geste court mais rapide compte aussi.
    const fast = Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) / (e.timeStamp - t0) > .5;
    const pick = choice() || (fast ? dx > 0 ? 'like' : 'nope' : null);
    if (pick) return swipe(pick);
    back();
    if (Math.hypot(dx, dy) < 8) openProduct(p);
  };
  c.onpointercancel = back;
}
const record = (p, action) => ({id: p.id, action, at: Date.now(), product: {id: p.id, source: p.source, url: p.url, title: p.title, brand: p.brand,
  category: p.category, image: p.image, price: p.price, old_price: p.old_price, discount: p.discount, sizes: p.sizes, look: p.look, vec: p.vec && Array.from(p.vec)}});
function remember(p, action) {
  const s = record(p, action);
  swipes.set(p.id, s);
  store.putSwipe(s).catch(() => toast('Mémoire de l\'appareil pleine : ce choix ne sera pas gardé.'));
  badge();
}
function swipe(action) {
  const c = $('#top');
  if (!queue.length || !c) return;
  const p = queue.shift();
  history = [...history.slice(-49), p];
  remember(p, action); buzz(action === 'super' ? [12, 40, 20] : 8);
  remaining--; since++;
  c.removeAttribute('id'); c.classList.add('settle', 'gone'); c.inert = true;
  c.querySelector('.stamp.' + action).style.opacity = 1;
  c.style.transform = {like: 'translateX(130%) rotate(16deg)', nope: 'translateX(-130%) rotate(-16deg)', super: 'translateY(-125%)'}[action];
  c.style.opacity = 0;
  setTimeout(() => c.remove(), 350);
  draw();
  // Réapprend régulièrement ; la carte déjà visible reste en place, la suite est retriée.
  if (since >= (swipes.size < 200 ? 5 : 15)) setTimeout(() => {
    const wasLearning = !model;
    learn(true);
    const keep = queue.slice(0, 2), ids = new Set(keep.map(k => k.id));
    fill();
    queue = [...keep, ...queue.filter(q => !ids.has(q.id))];
    if (wasLearning && model) toast('C\'est parti : les articles sont maintenant triés selon tes goûts.');
  }, 380);
  if (action !== 'nope') celebrate(p, action); else refuse(p);
  if (!model && swipes.size < MIN_SWIPES && swipes.size % 3 === 0) toast(`Encore ${MIN_SWIPES - swipes.size} swipes et je commence à cerner ton style.`, 2200);
}
// Trois refus de suite pour une marque : on propose de la masquer.
const noes = new Map();
function refuse(p) {
  if (!p.brand || loves(p, settings)) return;
  const n = (noes.get(p.brand) || 0) + 1; noes.set(p.brand, n);
  if (n === 3) toast(`Encore non à ${p.brand}.`, 5000, () => hideBrand(p.brand), 'Masquer la marque');
}
// Une pièce forte, à un vrai bon prix, que tu aimes : ça se fête. Rarement, pour que ça compte.
let lastMatch = 0;
function celebrate(p, action) {
  noes.delete(p.brand);
  const q = byId.get(p.id), u = q && usual(marks, q);
  if (!q || Date.now() - lastMatch < (action === 'super' ? 0 : 10 * 6e4) || tierOf(q) < 3 || !(action === 'super' || u && q.price < u * .7)) return;
  lastMatch = Date.now();
  const close = () => $('#match').close();
  setTimeout(() => {
    if ($('#decouvrir').hidden || document.querySelector('dialog[open]')) return;
    put($('#matchBody'), photo(q, 700), el('div', {class: 'text'}, el('h2', {id: 'matchTitle'}, 'Belle prise.'), el('p', {}, `${q.brand} à ${money(q.price)} au lieu de ${money(q.old_price)}.`),
      lastSize(q) && el('p', {class: 'bad'}, `C'est la dernière taille : ${lastSize(q)}.`),
      el('a', {class: 'btn', href: safe(q.url), target: '_blank', rel: 'noopener', onclick: close}, `Voir chez ${q.source}`),
      el('button', {class: 'btn alt', onclick: () => { close(); openProduct(q); }}, 'Composer la tenue'), el('button', {class: 'link', onclick: close}, 'Continuer à swiper')));
    $('#match').showModal(); buzz([15, 60, 15]);
  }, 300);
}
function undo() {
  const p = history.pop();
  if (!p) return;
  swipes.delete(p.id); store.deleteSwipe(p.id);
  queue.unshift(p); remaining++;
  badge(); draw();
}

/* Grilles */
function heart(p) {
  const on = () => { const s = swipes.get(p.id); return !!s && liked(s); };
  const b = el('button', {class: 'heart', 'aria-label': `J'aime ${p.title}`, 'aria-pressed': String(on())}, icon('like'));
  b.onclick = () => {
    if (on()) { swipes.delete(p.id); store.deleteSwipe(p.id); badge(); } else { remember(p, 'like'); buzz(8); }
    b.setAttribute('aria-pressed', on()); queue = queue.filter(q => q.id !== p.id);
  };
  return b;
}
function tile(p, state, gone) {
  return el('div', {class: 'item' + (gone ? ' gone' : '')}, photo(p, 400), el('span', {class: 'cut'}, `−${p.discount} %`),
    el('div', {class: 'text'}, el('strong', {}, p.brand || p.source), el('div', {class: 'name'}, p.title), el('div', {class: 'price'}, el('b', {}, money(p.price)), el('s', {}, money(p.old_price)), delivered(p, true)), state && el('div', {class: 'state'}, state)),
    el('button', {class: 'hit', 'aria-label': `${p.brand} ${p.title}, ${money(p.price)}`.trim(), onclick: () => openProduct(p)}), heart(p));
}
const advice = (p, same) => adviceFor(p, {catalog, marks, settings, same});

/* Courbe de prix : une marche par changement, et le prix habituel en repère */
const day = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'});
function svg(tag, props, ...children) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}
function priceChart(p, u) {
  const line = priceLine(p, localDate()), W = Math.min(innerWidth, 560) - 88, H = 132, top = 26, bottom = H - 24;
  const prices = line.map(x => x[1]), all = u ? [...prices, u] : prices, max = Math.max(...all), min = Math.min(...all), span = max - min || max * .2 || 1;
  const t0 = Date.parse(line[0][0]), t1 = Date.parse(line[line.length - 1][0]), alone = t0 === t1, end = W - 8;
  const x = d => alone ? end : 8 + (end - 8) * (Date.parse(d) - t0) / (t1 - t0), y = v => max === min ? (top + bottom) / 2 : bottom - 6 - (bottom - top - 6) * (v - min) / span;
  const last = line[line.length - 1], text = (px, py, anchor, s, cls = '') => svg('text', {x: px, y: py, 'text-anchor': anchor, class: cls}, s);
  const out = el('p', {class: 'read', 'aria-hidden': 'true'});
  const read = ([d, v]) => out.replaceChildren(el('b', {}, money(v)), ` ${d === localDate() ? 'aujourd\'hui' : 'le ' + day(d)}`);
  const chart = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Prix relevés : ${line.map(([d, v]) => `${money(v)} le ${day(d)}`).join(', ')}.${u ? ` Prix habituel : ${money(Math.round(u))}.` : ''}`});
  if (u) {
    // L'étiquette du repère passe dessous s'il est tout en haut, dessus sinon.
    chart.append(svg('line', {x1: 0, x2: W, y1: y(u), y2: y(u), class: 'usual'}), text(0, y(u) - 7, 'start', `Prix habituel ${money(Math.round(u))}`));
  }
  if (!alone) chart.append(svg('path', {class: 'line', d: line.map(([d, v], i) => i ? `H${x(d)}V${y(v)}` : `M${x(d)} ${y(v)}`).join('')}), text(8, H - 4, 'start', day(line[0][0])));
  const cursor = svg('line', {y1: top - 8, y2: bottom, class: 'cursor', visibility: 'hidden'}), dot = svg('circle', {r: 5, cx: x(last[0]), cy: y(last[1]), class: 'dot'});
  chart.append(cursor, dot, text(end, H - 4, 'end', 'Aujourd\'hui'));
  read(last);
  const home = () => { cursor.setAttribute('visibility', 'hidden'); dot.setAttribute('cx', x(last[0])); dot.setAttribute('cy', y(last[1])); read(last); };
  // Glisser sur la courbe donne le prix du jour touché.
  chart.onpointermove = chart.onpointerdown = e => {
    if (alone) return;
    const r = chart.getBoundingClientRect(), px = Math.max(8, Math.min(end, (e.clientX - r.left) * W / r.width));
    const date = new Date(t0 + (px - 8) / (end - 8) * (t1 - t0)).toISOString().slice(0, 10), v = line.filter(([d]) => d <= date).pop()[1];
    cursor.setAttribute('visibility', 'visible'); cursor.setAttribute('x1', px); cursor.setAttribute('x2', px);
    dot.setAttribute('cx', px); dot.setAttribute('cy', y(v)); read([date, v]);
  };
  chart.onpointerleave = chart.onpointercancel = home;
  return el('div', {class: 'chartBox'}, out, chart);
}

/* Prix d'alerte, gardés sur l'appareil */
const saveAlerts = () => store.set('alerts', alerts).catch(() => toast('Mémoire de l\'appareil pleine : cette alerte ne sera pas gardée.'));
const reached = (id, a) => { const p = byId.get(id); return !!p && p.price <= a.target && fits(p); };
// Alertes tout juste atteintes, annoncées une seule fois par prix.
function newlyReached() {
  const hits = Object.entries(alerts).filter(([id, a]) => reached(id, a) && a.told !== byId.get(id).price);
  for (const [id, a] of hits) a.told = byId.get(id).price;
  if (hits.length) saveAlerts();
  return hits.length;
}
const alertText = n => plural(n, 'article est passé sous ton prix d\'alerte', 'articles sont passés sous ton prix d\'alerte');
function alertBox(p) {
  const box = el('section', {class: 'alertBox'});
  const form = target => {
    const input = el('input', {type: 'number', inputmode: 'decimal', id: 'target', min: 1, step: 'any'}), error = el('p', {class: 'bad', role: 'alert', hidden: true});
    input.value = target;
    input.oninput = () => { error.hidden = true; };
    const save = e => {
      e.preventDefault();
      const n = Math.round(parseFloat(input.value.replace(',', '.')) * 100) / 100;
      if (!(n > 0) || n >= p.price) { error.textContent = `Choisis un prix entre 1 € et ${money(p.price)}.`; error.hidden = false; input.focus(); return; }
      alerts[p.id] = {target: n, at: Date.now(), product: record(p, 'alert').product}; saveAlerts(); badge(); done();
    };
    box.replaceChildren(el('form', {onsubmit: save, novalidate: true}, el('label', {for: 'target'}, 'M\'alerter sous'), el('span', {class: 'euro'}, input, '€'), el('button', {class: 'btn alt'}, 'Activer')), error);
  };
  const done = () => {
    const a = alerts[p.id];
    box.replaceChildren(el('div', {class: 'set'}, el('span', {}, reached(p.id, a) ? 'Prix atteint : ' : 'Alerte sous ', el('b', {}, money(a.target))),
      el('button', {class: 'link', onclick: () => { form(a.target); $('#target').select(); }}, 'Modifier'),
      el('button', {class: 'link', onclick: () => { delete alerts[p.id]; saveAlerts(); badge(); form(suggestTarget(p)); }}, 'Retirer')),
      el('p', {class: 'note'}, 'Tu verras l\'alerte en ouvrant l\'app, dans Drops.'));
  };
  alerts[p.id] ? done() : form(suggestTarget(p));
  return box;
}
function adviceBox(p, same) {
  // Un ancien like absent du dernier relevé n'a plus de prix fiable.
  if (!byId.has(p.id)) return el('section', {class: 'advice is-wait'}, el('h3', {}, 'Plus en promo ou épuisé'), el('p', {}, 'Cet article n\'est pas dans le dernier relevé. Son prix a pu changer.'), alerts[p.id] && alertBox(p));
  const a = advice(p, same);
  return el('section', {class: 'advice is-' + a.kind}, el('h3', {}, a.title), el('p', {}, a.why), priceChart(p, a.usual),
    el('p', {class: 'note'}, a.days ? `Suivi depuis ${plural(a.days, 'jour', 'jours')}.${a.days < 14 ? ' Le conseil s\'affine avec le temps.' : ''}` : 'Premier relevé aujourd\'hui : la courbe se dessinera au fil des jours.'), alertBox(p));
}
const wordsOf = q => fold(q).split(/\s+/).filter(Boolean);
function finds(p, words) {
  const text = fold(`${p.brand} ${p.title} ${p.category} ${p.source} ${p.look?.[0] || ''}`);
  return words.every(w => text.includes(w));
}
const wide = () => ({...settings, level: 'tout', auto: []});   // une recherche précise montre tout
const followed = f => { const words = wordsOf(f.q); return catalog.filter(p => matches(p, words.length ? wide() : settings) && (!f.cat || p.category === f.cat) && finds(p, words)); };
const followName = f => [f.q, f.cat].filter(Boolean).join(' · ');
const saveFollows = () => store.set('follows', follows).catch(() => {});
function drawFollow() {
  const q = $('#query').value.trim(), known = follows.find(f => fold(f.q) === fold(q) && f.cat === exploreCat), b = $('#follow');
  b.hidden = !q && !exploreCat;
  b.textContent = known ? 'Ne plus suivre cette recherche' : `Suivre « ${followName({q, cat: exploreCat})} »`;
  b.onclick = () => {
    follows = known ? follows.filter(f => f !== known) : [...follows, {q, cat: exploreCat, seen: results.map(p => p.id)}];
    saveFollows(); drawFollow(); badge();
    toast(known ? 'Recherche retirée.' : 'C\'est suivi. Les nouveaux articles apparaîtront dans Mes likes.');
  };
}
const drop = s => byId.has(s.id) && dropped(byId.get(s.id).price, s.product.price);
// Baisses de prix sur les likes, et nouveautés des recherches suivies.
function news() {
  const drops = [...swipes.values()].filter(s => liked(s) && drop(s));
  const hits = Object.keys(alerts).filter(id => reached(id, alerts[id]));
  return {drops, hits, fresh: follows.map(f => { const seen = new Set(f.seen); return followed(f).filter(p => !seen.has(p.id)).length; })};
}

let results = [], list = [], shown = 0, exploreCat = '';   // list : grille affichée au fil du défilement
let exploreWorld = '', exploreColor = '', exploreMax = 0;
const COLORS = {noir: '#111', gris: '#8e8e93', blanc: '#fff', beige: '#d9c6a5', marron: '#6b4226', kaki: '#6b6b3a', 'bleu marine': '#1b2a4a', bleu: '#3b78d8', vert: '#2e8b57', bordeaux: '#6d1a2d', rouge: '#d0021b', orange: '#f5821f', jaune: '#f7cf46', rose: '#f29cb7', violet: '#7d4cc2'};
function explore() {
  const pick = (set, v, now) => () => { set(v === now ? '' : v); explore(); };
  $('#exploreWorlds').replaceChildren(el('a', {class: 'pill', href: '#marques'}, 'Toutes les marques'), ...Object.entries(WORLDS).map(([k, name]) => chip(name, pick(v => exploreWorld = v, k, exploreWorld), k === exploreWorld)));
  $('#exploreCats').replaceChildren(...CATEGORIES.map(c => chip(c, pick(v => exploreCat = v, c, exploreCat), c === exploreCat)));
  $('#exploreMore').replaceChildren(...[50, 100, 200].map(n => chip(`Moins de ${n} €`, pick(v => exploreMax = v || 0, n, exploreMax), n === exploreMax)),
    ...Object.entries(COLORS).map(([c, hex]) => el('button', {class: 'swatch' + (c === exploreColor ? ' on' : ''), style: `--c:${hex}`, 'aria-label': c, title: c, 'aria-pressed': String(c === exploreColor), onclick: pick(v => exploreColor = v, c, exploreColor)})));
  const words = wordsOf($('#query').value), rules = words.length ? wide() : settings;
  results = catalog.filter(p => matches(p, rules) && (!exploreCat || p.category === exploreCat) && (!exploreWorld || worldOf(p) === exploreWorld)
    && (!exploreColor || p.look?.[0] === exploreColor) && (!exploreMax || p.price < exploreMax));
  if (words.length) results = results.filter(p => finds(p, words));
  drawFollow();
  const by = $('#sort').value, deal = new Map();
  if (by === 'affaire') for (const p of results) deal.set(p, dealScore(marks, p));
  const order = {remise: (a, b) => b.discount - a.discount, prix: (a, b) => a.price - b.price, neuf: (a, b) => (b.since || '').localeCompare(a.since || '') || b.discount - a.discount,
    affaire: (a, b) => deal.get(b) - deal.get(a), gout: (a, b) => value(b) - value(a)}[by];
  results = [...results].sort(order);
  if (by === 'gout' || by === 'affaire') results = spread(results);
  $('#exploreCount').textContent = results.length ? plural(results.length, 'article', 'articles') : 'Aucun article. Essaie un autre mot ou élargis tes filtres.';
  $('#exploreGrid').replaceChildren(); shown = 0; list = results;
  more();
}
// Évite les murs d'une seule marque : trois pièces d'affilée au plus se voient.
function spread(items, gap = 4) {
  const out = [], wait = [], recent = [];
  const push = p => { out.push(p); recent.push(p.brand); if (recent.length > gap) recent.shift(); };
  for (const p of items) {
    const i = wait.findIndex(q => !recent.includes(q.brand)); if (i >= 0) push(wait.splice(i, 1)[0]);
    p.brand && recent.includes(p.brand) && wait.length < 200 ? wait.push(p) : push(p);
  }
  return [...out, ...wait];
}
function more() {
  const main = $('main:not([hidden])'), grid = main?.querySelector('.endless');
  if (!grid || shown >= list.length) return;
  grid.append(...list.slice(shown, shown + PAGE).map(p => tile(p)));
  shown += PAGE;
  // L'observateur ne prévient qu'aux changements : on complète si le bas reste visible.
  requestAnimationFrame(() => { if (main.querySelector('.more').getBoundingClientRect().top < innerHeight + 600) more(); });
}
let likeTab = 'tous';
function showLikes() {
  let items = [...swipes.values()].filter(liked).sort((a, b) => b.at - a.at);
  const total = items.length;
  const tastes = topTastes(model);
  $('#tastes').textContent = !items.length ? 'Swipe à droite ce qui te plaît, tu le retrouveras ici.'
    : tastes.length ? `Ton style, pour l'instant : ${tastes.join(', ')}.` : 'Continue à swiper pour que ton style se dessine.';
  const {fresh} = news();
  const watched = Object.entries(alerts).sort((a, b) => reached(...b) - reached(...a) || b[1].at - a[1].at);
  $('#news').replaceChildren(...(watched.length ? [el('h2', {}, 'Mes alertes'), el('div', {class: 'strip'}, ...watched.map(([id, a]) => {
    const now = byId.get(id);
    return tile(now || a.product, !now ? 'Plus en promo ou épuisé' : now.price > a.target ? `Encore ${money(Math.ceil(now.price - a.target))} de baisse à attendre`
      : fits(now) ? `Atteint : sous ${money(a.target)}` : 'Prix atteint, pas à ta taille', !now);
  }))] : []), ...(follows.length ? [el('h2', {}, 'Recherches suivies'), ...follows.map((f, i) => el('div', {class: 'follow'},
    el('button', {onclick: () => {
      f.seen = followed(f).map(p => p.id); saveFollows();
      $('#query').value = f.q; exploreCat = f.cat; $('#sort').value = 'neuf'; location.hash = 'explorer';
    }}, followName(f)), fresh[i] ? el('small', {}, plural(fresh[i], 'nouveau', 'nouveaux')) : null,
    el('button', {class: 'close', 'aria-label': `Ne plus suivre ${followName(f)}`, onclick: () => { follows = follows.filter(x => x !== f); saveFollows(); refreshView(); }}, icon('nope'))))] : []));
  const here = s => byId.has(s.id), TABS = {tous: ['Tous', () => true], baisse: ['En baisse', drop], coeur: ['Coups de cœur', s => s.action === 'super'], la: ['Encore en promo', here], fini: ['Épuisés', s => !here(s)]};
  $('#likeTabs').replaceChildren(...(total ? Object.entries(TABS).map(([k, [name, test]]) => [k, name, items.filter(test).length]).filter(([k, , n]) => n || k === 'tous').map(([k, name, n]) => chip(`${name} ${n}`, () => { likeTab = k; showLikes(); }, k === likeTab)) : []));
  if (!items.some(TABS[likeTab][1])) likeTab = 'tous';
  const still = items.filter(here).map(s => byId.get(s.id));
  if (still.length > 1) $('#tastes').append(` ${plural(still.length, 'pièce', 'pièces')} à ${money(Math.round(sum(still.map(p => p.price))))} au lieu de ${money(Math.round(sum(still.map(p => p.old_price))))}.`);
  if (likeTab === 'fini') $('#likeTabs').append(el('button', {class: 'link', onclick: () => {
    for (const s of items) { swipes.delete(s.id); store.deleteSwipe(s.id); } likeTab = 'tous'; refreshView(); toast('Likes épuisés retirés.');
  }}, 'Tout retirer'));
  items = items.filter(TABS[likeTab][1]);
  // Les baisses d'abord.
  items.sort((a, b) => drop(b) - drop(a));
  $('#likesGrid').replaceChildren(...items.map(s => {
    const now = byId.get(s.id), star = s.action === 'super' ? 'Coup de cœur' : '';
    if (!now) return tile(s.product, catalog.length ? 'Plus en promo ou épuisé' : star, !!catalog.length);
    const better = drop(s);
    return tile(now, better ? `Baisse : était à ${money(s.product.price)}` : star);
  }));
}

/* Drops : les cinq du jour, puis des rayons courts */
const strip = items => el('div', {class: 'strip'}, ...items);
async function showDrops() {
  const hour = new Date().getHours();
  $('#recapTitle').textContent = hour < 6 || hour >= 17 ? 'Ce soir.' : 'Aujourd\'hui.';
  drawPush();
  if (!catalog.length) return;
  const recap = buildRecap({catalog, settings, swipes, alerts, marks, model, previous: await store.get('recap').catch(() => null)});
  store.set('recap', recap).catch(() => {});
  const deals = recap.ids.map(id => byId.get(id));
  $('#recapLead').textContent = deals.length ? `${deals.length > 1 ? `Tes ${deals.length} pièces` : 'Ta pièce'} du jour, à ta taille.` : 'Aucune vraie affaire à tes critères aujourd\'hui. Élargis tes filtres, ou reviens demain.';
  const row = (title, ids, state) => ids.length > 0 && el('section', {}, el('h2', {}, title), strip(ids.map(id => tile(byId.get(id), state(id)))));
  $('#recapNews').replaceChildren(...[row('Alertes atteintes', recap.hits, id => `Sous ${money(alerts[id].target)}`),
    row('Tes likes en baisse', recap.drops, id => `Était à ${money(swipes.get(id).product.price)}`)].filter(Boolean));
  $('#recapGrid').replaceChildren(...deals.map(p => tile(p, advice(p).short)));
  drawRails(new Set(recap.ids));
}
let look = 0;
function drawRails(used) {
  const pool = catalog.filter(p => matches(p) && !seen(p.id)).sort((a, b) => value(b) - value(a)), many = pool.length;
  // Un article n'apparaît que dans un rayon, et une marque deux fois au plus par rayon.
  const rail = (title, text, test, state, deck) => {
    const out = [], n = {};
    for (const p of pool) if (!used.has(p.id) && test(p) && (n[p.brand] = (n[p.brand] || 0) + 1) <= (deck === 'favs' ? 4 : 2)) { out.push(p); if (out.length === 12) break; }
    if (out.length < 4) return null;
    out.forEach(p => used.add(p.id));
    return el('section', {class: 'rail'}, el('div', {class: 'railHead'}, el('div', {}, el('h2', {}, title), el('p', {}, text)),
      deck && el('button', {class: 'link', onclick: () => { saveSettings({deck}); location.hash = 'decouvrir'; }}, 'Tout swiper')), strip(out.map(p => tile(p, state?.(p)))));
  };
  const fresh = pool.filter(p => p.since >= dayAgo(1)).length;
  const below = p => { const u = usual(marks, p); return u && p.price < u * .85 ? `${Math.round(100 - 100 * p.price / u)} % sous son prix habituel` : null; };
  $('#rails').replaceChildren(...[
    settings.favs.length ? rail('Tes marques', settings.favs.slice(0, 3).join(', ') + (settings.favs.length > 3 ? '…' : ''), p => loves(p, settings), below, 'favs')
      : el('section', {class: 'promo'}, el('h2', {}, 'Quelles marques tu portes ?'), el('p', {}, 'Choisis-les une fois. Elles passeront en premier partout.'), el('button', {class: 'btn', onclick: () => openWelcome(1)}, 'Choisir mes marques')),
    rail('Marques fortes', 'Celles qu\'on ne voit presque jamais à ce prix.', p => tierOf(p) === 3, below, 'fortes'),
    fresh > 3 && fresh < many * .6 && rail('Vient de tomber', 'Arrivé depuis hier.', p => p.since >= dayAgo(1), null, 'neuf'),
    brandStrip(pool), fitBox(pool),
    rail('Dernière taille', 'Il n\'en reste qu\'une, et c\'est la tienne.', p => !!lastSize(p), p => `Reste ${lastSize(p)}`),
    rail('Technique', 'Coupe-vent, doudounes et nylon qui tiennent la pluie.', p => worldOf(p) === 'tech', below, 'tech'),
    el('section', {class: 'promo dark'}, el('h2', {}, 'Ceci ou cela ?'), el('p', {}, 'Dix duels, trente secondes. Ton fil devient bien plus juste.'), el('a', {class: 'btn', href: '#duel'}, 'Lancer un duel')),
    rail('Japon', 'Neighborhood, Undercover, Comme des Garçons et les autres.', p => worldOf(p) === 'japon', below, 'japon'),
    rail('Petit prix, belle marque', 'Moins de 60 €.', p => p.price < 60 && isKnown(p.brand), null, 'mini'),
    rail('−70 % et plus', 'Les plus grosses remises du moment.', p => p.discount >= 70, null, 'fou'),
  ].filter(Boolean));
}
function brandStrip(pool) {
  const n = new Map(); for (const p of pool) if (isStrong(p.brand)) (n.get(p.brand) || n.set(p.brand, []).get(p.brand)).push(p);
  const top = [...n].filter(([, l]) => l.length > 2).sort((a, b) => settings.favs.includes(b[0]) - settings.favs.includes(a[0]) || b[1].length - a[1].length).slice(0, 14);
  return top.length > 3 && el('section', {class: 'rail'}, el('div', {class: 'railHead'}, el('div', {}, el('h2', {}, 'En rayon chez les grands'), el('p', {}, 'À ta taille, maintenant.')), el('a', {class: 'link', href: '#marques'}, 'Toutes')),
    strip(top.map(([b, l]) => el('a', {class: 'brandCard', href: hash(b)}, photo(l.find(p => ['Vestes', 'Sweats', 'Manteaux'].includes(p.category)) || l[0], 400), el('span', {}, el('strong', {}, b), `${plural(l.length, 'pièce', 'pièces')}, dès ${money(Math.min(...l.map(p => p.price)))}`)))));
}
// Tenue du jour : part d'une couche forte, complète avec ce qui va ensemble.
function fitBox(pool) {
  const starts = pool.filter(p => ['Vestes', 'Sweats', 'Mailles'].includes(p.category) && tierOf(p) >= 2).slice(0, 12);
  if (starts.length < 2) return null;
  const box = el('section', {class: 'rail fit'});
  const show = () => {
    const f = outfit(starts[look % starts.length], pool, value, Math.floor(look / starts.length));
    box.replaceChildren(el('div', {class: 'railHead'}, el('div', {}, el('h2', {}, 'La tenue du jour'), el('p', {}, `${money(Math.round(f.total))} au complet, tu gardes ${money(Math.round(f.saved))}.`)),
      el('button', {class: 'link', onclick: () => { look++; show(); }}, 'Une autre')), el('div', {class: 'trio'}, ...f.pieces.map(p => tile(p))));
  };
  show();
  return box;
}

/* Marques : le mur */
let wallWorld = '';
function showBrands() {
  const q = fold($('#brandQuery').value.trim()), open = {...settings, level: 'tout', auto: [], brands: DEFAULTS.brands}, n = new Map();
  for (const p of catalog) if (p.brand && matches(p, open)) { const e = n.get(p.brand) || n.set(p.brand, {count: 0, min: Infinity, p}).get(p.brand); e.count++; e.min = Math.min(e.min, p.price); }
  for (const b of settings.favs) if (!n.has(b)) n.set(b, {count: 0});
  $('#brandWorlds').replaceChildren(chip('Toutes', () => { wallWorld = ''; showBrands(); }, !wallWorld), ...Object.entries(WORLDS).map(([k, name]) => chip(name, () => { wallWorld = k; showBrands(); }, k === wallWorld)));
  const rows = [...n].filter(([b]) => (!q || fold(b).includes(q)) && (!wallWorld || worldOf({brand: b}) === wallWorld))
    .map(([b, e]) => [b, e, settings.favs.includes(b), isStrong(b)]).sort((a, b) => b[2] - a[2] || b[3] - a[3] || b[1].count - a[1].count);
  const group = (title, list) => list.length ? [el('h2', {}, title), el('div', {class: 'wall'}, ...list.map(([b, e, fav]) => {
    const s = el('button', {class: 'star', 'aria-pressed': String(fav), 'aria-label': `Ajouter ${b} à mes marques`}, icon('super'));
    s.onclick = () => s.setAttribute('aria-pressed', star(b));
    return el('div', {class: 'brandRow'}, el('a', {href: hash(b)}, el('strong', {}, b), el('small', {}, e.count ? `${plural(e.count, 'pièce', 'pièces')}, dès ${money(e.min)}` : 'Rien à ta taille aujourd\'hui')), s);
  }))] : [];
  $('#brandWall').replaceChildren(...group('Mes marques', rows.filter(r => r[2])), ...group('Marques fortes', rows.filter(r => !r[2] && r[3])), ...group('Toutes les autres', rows.filter(r => !r[2] && !r[3]).slice(0, 300)));
  if (!rows.length) $('#brandWall').append(el('p', {class: 'note'}, 'Aucune marque à ce nom en promo pour le moment.'));
}

/* Duel : deux pièces du même type, tu gardes la meilleure */
let round = 0;
function showDuel() {
  const pool = catalog.filter(p => matches(p) && !swipes.has(p.id)).sort((a, b) => value(b) - value(a)).slice(0, 400);
  if (round >= 10 || pool.length < 2) {
    $('#duelLead').textContent = 'C\'est noté. Ton fil est déjà plus juste.'; learn(true);
    $('#duelBox').replaceChildren(el('div', {class: 'duelEnd'}, el('a', {class: 'btn', href: '#decouvrir'}, 'Voir mon fil'), el('button', {class: 'btn alt', onclick: () => { round = 0; showDuel(); }}, 'Encore dix')));
    round = 0; return;
  }
  const a = pool[Math.floor(Math.random() ** 2 * pool.length)], near = pool.filter(q => q.id !== a.id && q.category === a.category && q.brand !== a.brand);
  const b = (near.length ? near : pool.filter(q => q.id !== a.id))[Math.floor(Math.random() * Math.min(60, near.length || pool.length - 1))];
  const pick = (win, lose) => { remember(win, 'plus'); remember(lose, 'moins'); buzz(10); round++; if (round % 5 === 0) learn(); showDuel(); };
  const side = (p, q) => el('button', {class: 'side1', onclick: () => pick(p, q)}, photo(p, 700), el('span', {}, el('strong', {}, p.brand || p.source), el('em', {}, `${money(p.price)}, −${p.discount} %`)));
  $('#duelLead').textContent = `Touche celle que tu porterais. ${round + 1} sur 10.`;
  $('#duelBox').replaceChildren(el('div', {class: 'versus'}, side(a, b), side(b, a)), el('button', {class: 'link', onclick: () => { remember(a, 'moins'); remember(b, 'moins'); round++; showDuel(); }}, 'Aucune des deux'));
}

/* Accueil : tailles, marques, gestes */
function openWelcome(step = 0) {
  const body = $('#welcomeBody'), next = n => { n > 2 ? done() : openWelcome(n); };
  const done = () => { store.set('welcomed', 1); $('#welcome').close(); refreshView(); };
  const foot = (n, label) => el('div', {class: 'sheetFoot'}, el('div', {class: 'steps', 'aria-label': `Étape ${n + 1} sur 3`}, ...[0, 1, 2].map(i => el('i', {class: i === n ? 'on' : ''}))), el('button', {class: 'btn', onclick: () => next(n + 1)}, label));
  const sizes = el('div', {class: 'sizes'});
  const page = [
    () => [el('h2', {id: 'welcomeTitle'}, 'Ta taille ?'), el('p', {class: 'lead'}, 'Tu ne verras que des pièces qui te vont.'), sizes],
    () => [el('h2', {id: 'welcomeTitle'}, 'Tes marques ?'), el('p', {class: 'lead'}, 'Touche celles que tu portes ou que tu veux.'), el('div', {class: 'brandPick'}, ...STARTERS.map(b => {
      const x = el('button', {'aria-pressed': String(settings.favs.includes(b))}, b); x.onclick = () => x.setAttribute('aria-pressed', star(b)); return x; }))],
    () => [el('h2', {id: 'welcomeTitle'}, 'Trois gestes.'), el('ul', {class: 'gestures'}, ...[['like', 'À droite, j\'aime', 'Gardé dans tes likes, et je surveille le prix.'], ['nope', 'À gauche, non', 'Trois refus et je te propose de masquer la marque.'], ['super', 'Vers le haut, coup de cœur', 'Ça compte double pour ton style.']]
      .map(([k, a, b]) => el('li', {class: k}, el('span', {}, icon(k)), el('div', {}, el('strong', {}, a), el('p', {}, b)))))]][step];
  body.replaceChildren(el('div', {class: 'welcomeText'}, ...page()), foot(step, step === 2 ? 'C\'est parti' : 'Continuer'));
  if (step === 0) toggles(sizes, LETTER_SIZES.slice(1, 7), settings.sizes, s => saveSettings({sizes: s}));
  if (!$('#welcome').open) $('#welcome').showModal();
}

/* Filtres */
function openFilters() { $('#menu').close(); drawFilterSheet(); if (!$('#filters').open) $('#filters').showModal(); }
function drawFilterSheet() {
  const s = settings, set = change => { saveSettings(change); foot(); };
  const foot = () => { const n = catalog.filter(p => matches(p)).length; $('#filtersDone').textContent = n ? `Voir ${plural(n, 'article', 'articles')}` : 'Aucun article'; $('#filtersDone').disabled = !n; };
  $('#levels').replaceChildren(...Object.entries(LEVELS).map(([k, [name]]) => el('button', {'aria-pressed': String(k === s.level), onclick: () => { set({level: k}); drawFilterSheet(); }}, name)));
  $('#levelHelp').textContent = {fortes: 'Uniquement les marques recherchées : Stone Island, BAPE, Moncler, Rick Owens…', soigne: 'Marques fortes et belles marques. Les basiques sont écartés.', tout: 'Tout, y compris les marques de sport et les basiques.'}[s.level];
  toggles('#sizes', LETTER_SIZES.slice(1, 7), s.sizes, sizes => set({sizes}));
  toggles('#cats', CATEGORIES, s.cats, cats => set({cats}));
  const slide = (id, out, key) => { $(id).value = s[key]; $(out).textContent = `−${s[key]} %`; $(id).oninput = e => { $(out).textContent = `−${e.target.value} %`; }; $(id).onchange = e => set({[key]: +e.target.value}); };
  slide('#mini', '#miniOut', 'min_discount'); slide('#strong', '#strongOut', 'strong_discount');
  $('#maxi').value = s.max_price ?? ''; $('#maxi').onchange = e => set({max_price: +e.target.value > 0 ? +e.target.value : null});
  foot();
}

// Notification : tout se passe sur cet appareil, le robot n'envoie qu'un signal vide.
const REPO = 'https://github.com/Cdcman95/demarque';
async function subscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return null;
  return (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
}
async function drawPush() {
  const box = $('#push'), say = (title, text, ...more) => box.replaceChildren(el('h2', {}, title), el('p', {}, text), ...more.filter(Boolean));
  if (!('PushManager' in window) || !('Notification' in window)) {
    return /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints
      ? say('Chaque soir, sur ton iPhone', 'D\'abord, ajoute Démarque à ton écran d\'accueil : bouton Partager, puis « Sur l\'écran d\'accueil ». Rouvre-la depuis là et reviens ici. Pour garder tes goûts, sauvegarde-les dans Réglages avant, puis restaure-les.')
      : say('Notification du soir', 'Ce navigateur ne permet pas les notifications. Essaie avec Chrome sur ton téléphone.');
  }
  if (Notification.permission === 'denied') return say('Notification bloquée', 'Autorise les notifications de Démarque dans les réglages de ton téléphone ou du navigateur, puis reviens ici.');
  const sub = await subscription().catch(() => null), saved = await store.get('push').catch(() => null), last = await store.get('pushSeen').catch(() => null);
  if (!sub || saved?.endpoint !== sub.endpoint) {
    const b = el('button', {class: 'btn', onclick: async () => {
      b.disabled = true;
      try { await enablePush(); }
      catch { if (Notification.permission === 'granted') toast('Activation impossible sur ce navigateur. Essaie avec Chrome ou Safari à jour.', 5000); }
      drawPush();
    }}, saved ? 'Réactiver' : 'Activer');
    return say(saved ? 'Notification à réactiver' : 'Reçois-le chaque soir', saved ? 'Ton téléphone a renouvelé son abonnement. Réactive, puis remplace ton code sur GitHub.' : 'Vers 18 h, tes cinq affaires, tes alertes de prix et les baisses sur tes likes.', b);
  }
  const code = el('textarea', {readonly: true, rows: 3, 'aria-label': 'Ton code', hidden: true});
  code.value = saved.code;
  const steps = el('details', {open: !last}, el('summary', {}, last ? 'Relier de nouveau le robot' : 'Dernière étape : relier le robot'),
    el('ol', {}, el('li', {}, el('button', {class: 'btn alt', onclick: async () => {
        try { await navigator.clipboard.writeText(saved.code); toast('Code copié.'); } catch { code.hidden = false; code.select(); }
      }}, 'Copier mon code'), code),
      el('li', {}, el('a', {class: 'link', href: `${REPO}/settings/secrets/actions/new`, target: '_blank', rel: 'noopener'}, 'Ouvrir les secrets GitHub'), ' : écris PUSH dans « Name », colle le code dans « Secret », puis « Add secret ».'),
      el('li', {}, el('a', {class: 'link', href: `${REPO}/actions/workflows/recap.yml`, target: '_blank', rel: 'noopener'}, 'Ouvrir le récap du robot'), ' et touche « Run workflow » : la notification doit arriver.')),
    el('p', {class: 'note'}, 'Garde ce code pour toi : il permet d\'envoyer des notifications à cet appareil. Pour un deuxième appareil, colle les deux codes, un par ligne.'));
  say('Notification active', last ? `Dernier récap reçu ${when(last)}.` : 'Cet appareil est prêt.', el('button', {class: 'btn alt', onclick: async () => {
    (await navigator.serviceWorker.ready).active.postMessage('essai'); toast('La notification arrive dans quelques secondes.');
  }}, 'Voir un exemple'), steps);
}
async function enablePush() {
  if (await Notification.requestPermission() !== 'granted') return;
  await navigator.serviceWorker.register('sw.js', {type: 'module', updateViaCache: 'none'});
  const reg = await navigator.serviceWorker.ready, keys = await createKeys();
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keys.raw});
  await store.set('push', {endpoint: sub.endpoint, code: makeCode(sub.endpoint, keys)});
  await store.set('pushSeen', null);
}

/* Fiche */
function starButton(brand) {
  const b = el('button', {class: 'btn alt'}), draw = on => { b.textContent = on ? '★ Ta marque' : '☆ Suivre'; b.setAttribute('aria-pressed', on); };
  draw(settings.favs.includes(brand)); b.onclick = () => draw(star(brand));
  return b;
}
function openProduct(p) {
  p = {sizes: [], ...p};           // un ancien like ne garde pas ses tailles
  const {same, similar} = lookalikes(p, catalog.filter(q => swipes.get(q.id)?.action !== 'nope' && (q.brand === p.brand || matches(q))));
  const strip = (title, list, state) => list.length > 0 && el('section', {}, el('h2', {class: 'sub'}, title), el('div', {class: 'strip'}, ...list.map(q => tile(q, state(q)))));
  const pool = catalog.filter(q => q.id === p.id || matches(q, {...settings, cats: []}) && swipes.get(q.id)?.action !== 'nope'), wear = el('section', {class: 'wear'});
  let turn = 0;
  const dress = () => {
    const f = outfit(p, pool, value, turn), others = f.pieces.filter(q => q.id !== p.id);
    if (!others.length) return;
    wear.replaceChildren(el('h2', {class: 'sub'}, 'Porte-le avec', el('button', {class: 'link', onclick: () => { turn++; dress(); }}, 'Autre idée')), el('div', {class: 'trio duo'}, ...others.map(q => tile(q))),
      el('p', {class: 'note'}, `La tenue complète : ${money(Math.round(f.total))} au lieu de ${money(Math.round(f.total + f.saved))}.`));
  };
  dress();
  const words = encodeURIComponent(`${p.brand} ${p.title.split(/\s+/).slice(0, 4).join(' ')}`.trim());
  const site = SITE.get(p.source), loved = !!swipes.get(p.id) && liked(swipes.get(p.id)), wanted = p.sizes.filter(z => settings.sizes.includes(z));
  const stock = el('span', {}, 'Vérification…'), text = el('p', {}, 'Chargement…');
  const row = (a, b) => el('li', {}, el('span', {}, a), b instanceof Node ? b : el('span', {}, b));
  const choose = action => {
    $('#product').close();
    if (queue[0]?.id === p.id && !$('#decouvrir').hidden) return swipe(action);
    remember(p, action); queue = queue.filter(q => q.id !== p.id); refreshView();
    toast(action === 'nope' ? 'Noté, tu ne le reverras plus.' : 'Ajouté à tes likes. Je surveille son prix.');
  };
  $('#productBody').replaceChildren(
    el('button', {class: 'close', 'aria-label': 'Fermer', onclick: () => $('#product').close()}, icon('nope')), photo(p, 1000),
    el('div', {class: 'text'}, el('h2', {id: 'productTitle'}, p.brand ? el('a', {href: hash(p.brand)}, p.brand) : p.source), el('p', {class: 'lead', style: 'padding:6px 0 0'}, p.title), price(p),
      el('div', {class: 'where big1'}, ...sizePills(p), lastSize(p) && el('b', {class: 'bad'}, 'Dernière taille')),
      p.brand && el('div', {class: 'brandActions'}, el('a', {class: 'btn alt', href: hash(p.brand)}, `Tout voir de ${p.brand}`), starButton(p.brand),
        allowed(settings.brands, p.brand) && el('button', {class: 'btn alt', onclick: () => hideBrand(p.brand)}, 'Masquer la marque')),
      adviceBox(p, same),
      el('ul', {}, p.sizes.length > 0 && row('Tailles en promo', [...p.sizes].sort(bySize).join(', ')), row(wanted.length ? `En stock en ${[...wanted].sort(bySize).join(' ou ')}` : 'En stock', stock),
        row('Tu économises', money(p.old_price - p.price)),
        p.look?.length && row('Couleur, vue sur la photo', p.look[0]),
        row('Vendu par', p.source + (site?.from ? ` (${site.from})` : ''))),
      el('h2', {class: 'sub'}, 'Prix livré'), el('ul', {class: 'bill'}, ...deliveryRows(p, row)), deliveryNote(p) && el('p', {class: 'note'}, deliveryNote(p)),
      wear,
      strip('Le même, ailleurs', same, q => `Chez ${q.source}`), strip('Dans le même style', similar, () => null),
      el('h2', {class: 'sub'}, 'Comparer en seconde main'), el('div', {class: 'brandActions'}, el('a', {class: 'btn alt', href: `https://www.vinted.fr/catalog?search_text=${words}`, target: '_blank', rel: 'noopener'}, 'Vinted'), el('a', {class: 'btn alt', href: `https://www.grailed.com/shop?query=${words}`, target: '_blank', rel: 'noopener'}, 'Grailed')),
      el('details', {}, el('summary', {}, 'Description de la boutique'), text)),
    el('div', {class: 'buy'}, el('a', {class: 'btn', href: safe(p.url), target: '_blank', rel: 'noopener'}, `Voir chez ${p.source}`),
      el('button', {class: 'btn alt', 'aria-pressed': String(loved), onclick: () => choose(loved ? 'nope' : 'like')}, loved ? 'Retirer' : 'J\'aime'),
      navigator.share && el('button', {class: 'btn alt', onclick: () => navigator.share({title: `${p.brand} ${p.title}`.trim(), text: `${`${p.brand} ${p.title}`.trim()}, ${money(p.price)} au lieu de ${money(p.old_price)}`, url: safe(p.url)}).catch(() => {})}, 'Partager')));
  if (!$('#product').open) $('#product').showModal();
  $('#productBody').scrollTop = 0;
  check(p, site, wanted, stock, text);
}
// Demande à la boutique le prix et le stock du moment, dans tes tailles.
async function check(p, site, wanted, stock, text) {
  try {
    if (!site) throw Error();
    const d = await details(site.host, p);
    if (!d) throw Error();
    const html = d.description?.html || '';
    text.textContent = new DOMParser().parseFromString(html.replace(/<(br|\/p|\/li|\/div)[^>]*>/gi, '\n'), 'text/html').body.textContent.replace(/\n\s*\n+/g, '\n').trim() || 'Pas de description.';
    const option = d.options?.find(o => /size|taille|taglia|größe|talla|storlek/i.test(o.name));
    const labels = option?.values.map(v => v.label).filter(l => normalizeSize(l, p.category).some(z => wanted.includes(z))) || [];
    const variants = labels.length ? await Promise.all(labels.slice(0, 4).map(label => details(site.host, p, {name: option.name, label}).then(x => x?.variants?.[0]))) : d.variants;
    const inStock = variants.filter(v => v?.availability?.available);
    if (!inStock.length) { stock.textContent = 'Épuisé à l\'instant'; stock.className = 'bad'; return; }
    const now = Math.min(...inStock.map(v => v.price.amount)) / 100;
    stock.textContent = Math.abs(now - p.price) < 1 ? 'Oui, vérifié à l\'instant' : `Oui, à ${money(now)} maintenant`; stock.className = 'ok';
  } catch {
    stock.textContent = 'À vérifier sur le site';
    if (text.textContent === 'Chargement…') text.textContent = 'Description indisponible.';
  }
}

/* Choix des marques et des boutiques */
let picking = 'brands';
const PICK = {
  brands: {title: 'Marques', key: 'brand', search: 'Chercher une marque', none: 'Sans marque indiquée', unit: ['marque', 'marques']},
  shops: {title: 'Boutiques', key: 'source', search: 'Chercher une boutique', unit: ['boutique', 'boutiques']},
};
function openPicker(kind) {
  $('#menu').close(); picking = kind;
  $('#pickerTitle').textContent = PICK[kind].title;
  $('#pickerQuery').value = ''; $('#pickerQuery').placeholder = PICK[kind].search;
  drawPicker();
  $('#picker').showModal();
  $('#pickerList').scrollTop = 0;
}
function drawPicker() {
  const {key, none} = PICK[picking], rule = settings[picking], only = rule.mode === 'only';
  $$('#picker [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === rule.mode));
  $('#pickerHelp').textContent = only ? 'Seules celles que tu actives s\'affichent.' : 'Tout s\'affiche, y compris les nouvelles. Désactive celles que tu ne veux plus voir.';
  // Compte selon les autres filtres, pour que les chiffres disent ce que tu verras vraiment.
  const open = {...settings, [picking]: DEFAULTS[picking]}, counts = new Map();
  if (picking === 'shops') SITES.forEach(([name]) => counts.set(name, 0));
  for (const p of catalog) counts.set(p[key], (counts.get(p[key]) || 0) + (matches(p, open) ? 1 : 0));
  for (const k of [...rule.only, ...rule.hidden]) if (!counts.has(k)) counts.set(k, 0);
  const q = fold($('#pickerQuery').value.trim());
  const rows = [...counts].filter(([name, n]) => (n || rule.only.includes(name) || rule.hidden.includes(name) || q || picking === 'shops') && (!q || fold(name || none).includes(q)))
    .sort((a, b) => (only ? rule.only.includes(b[0]) - rule.only.includes(a[0]) : 0) || b[1] - a[1] || a[0].localeCompare(b[0]));
  $('#pickerList').replaceChildren(...rows.map(([name, n]) => {
    const box = el('input', {type: 'checkbox', class: 'switch'});
    box.checked = allowed(rule, name);
    box.onchange = () => {
      const r = settings[picking], list = r.mode === 'only' ? 'only' : 'hidden', add = r.mode === 'only' === box.checked;
      saveSettings({[picking]: {...r, [list]: add ? [...r[list], name] : r[list].filter(x => x !== name)}});
      pickerFoot();
    };
    return picking === 'brands' && name
      ? el('div', {class: 'row'}, el('a', {href: hash(name)}, name), el('small', {}, count(n)), el('label', {'aria-label': `Afficher ${name}`}, box))
      : el('label', {class: 'row'}, el('span', {}, name || none), el('small', {}, count(n)), box);
  }));
  if (!rows.length) $('#pickerList').append(el('p', {class: 'note'}, 'Rien à ce nom.'));
  pickerFoot();
}
function pickerFoot() {
  const n = catalog.filter(p => matches(p)).length, r = settings[picking], size = r.mode === 'only' ? r.only.length : r.hidden.length;
  $('#pickerDone').textContent = n ? `Voir ${plural(n, 'article', 'articles')}` : 'Aucun article'; $('#pickerDone').disabled = !n;
  $('#pickerReset').textContent = r.mode === 'only' ? 'Tout désactiver' : 'Tout réactiver'; $('#pickerReset').hidden = !size;
}

/* Réglages */
function toggles(box, values, current, save) {
  if (typeof box === 'string') box = $(box);
  box.replaceChildren(...values.map(v => {
    const b = el('button', {'aria-pressed': String(current.includes(v))}, v);
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      save(values.filter(x => [...box.children].find(c => c.textContent === x).getAttribute('aria-pressed') === 'true'));
    };
    return b;
  }));
}
const TYPES = {street: 'Tête de street', tech: 'Explorateur urbain', japon: 'Puriste du Japon', luxe: 'Œil de créateur', skate: 'Esprit skate', work: 'Amoureux du solide', chic: 'Chic décontracté', sport: 'Toujours en mouvement'};
// Ce que tes likes racontent.
function profile() {
  const likes = [...swipes.values()].filter(liked), top = (key, n) => { const c = {}; for (const s of likes) { const k = key(s.product); if (k) c[k] = (c[k] || 0) + (s.action === 'super' ? 2 : 1); } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); };
  const days = new Set([...swipes.values()].map(s => localDate(new Date(s.at))));
  let streak = 0; for (let i = days.has(localDate()) ? 0 : 1; days.has(dayAgo(i)); i++) streak++;
  const world = top(worldOf, 1)[0];
  return {likes, type: likes.length >= 5 ? TYPES[world] || 'Hors des cases' : 'Style en construction', brands: top(p => p.brand, 4), colors: top(p => p.look?.[0], 4), cats: top(p => p.category, 2), streak,
    seen: swipes.size, saved: sum(likes.map(s => Math.max(0, s.product.old_price - s.product.price)))};
}
function showProfile() {
  const s = settings, me = profile();
  const stat = (n, label) => el('div', {}, el('b', {}, n), el('span', {}, label));
  put($('#styleCard'), el('p', {class: 'kicker'}, 'Ton style'), el('h2', {}, me.type),
    el('p', {}, me.brands.length ? me.brands.join(', ') : 'Like quelques pièces, ta carte se remplit toute seule.'),
    me.colors.length > 0 && el('div', {class: 'dots', 'aria-label': `Tes couleurs : ${me.colors.join(', ')}`}, ...me.colors.map(c => el('i', {style: `background:${COLORS[c] || 'conic-gradient(red,gold,green,blue,red)'}`, title: c}))),
    el('div', {class: 'stats'}, stat(count(me.seen), 'pièces vues'), stat(count(me.likes.length), me.likes.length > 1 ? 'likes' : 'like'), stat(count(me.streak), me.streak > 1 ? 'jours de suite' : 'jour de suite')),
    me.likes.length >= 5 && el('button', {class: 'btn', onclick: () => shareStyle(me)}, 'Partager ma carte'));
  $('#filtersLabel').textContent = `${s.sizes.join(', ') || 'Toutes'}, dès −${s.min_discount} %`; $('#favsLabel').textContent = s.favs.length ? count(s.favs.length) : 'À choisir';
  $('#autoBox').hidden = !s.auto.length;
  $('#autoList').replaceChildren(...s.auto.map(b => el('button', {onclick: () => keepBrand(b)}, b)));
  $$('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeSet === s.theme));
  $('#euOnly').checked = s.eu_only;
  $('#brandsLabel').textContent = ruleLabel(s.brands, 'choisie', 'choisies'); $('#shopsLabel').textContent = ruleLabel(s.shops, 'choisie', 'choisies');
  const read = catalog.filter(p => p.vec).length, watched = SITES.filter(x => x[2].watch).length;
  $('#about').textContent = `${count(catalog.length)} articles dans ${SITES.length - watched} boutiques, mis à jour ${when(updated)}. ${plural(watched, 'autre boutique surveillée', 'autres boutiques surveillées')} jusqu'à ses prochaines soldes. `
    + (read ? `${Math.round(100 * read / catalog.length)} % des photos analysées.` : '');
}
// Carte à partager, dessinée sur l'appareil.
async function shareStyle(me) {
  const W = 1080, H = 1350, c = el('canvas', {width: W, height: H}), g = c.getContext('2d'), font = (px, w = 600) => { g.font = `${w} ${px}px "Segoe UI Variable Display", -apple-system, "SF Pro Display", "Segoe UI", Roboto, sans-serif`; };
  g.fillStyle = '#0b57d0'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff';
  font(40, 500); g.fillText('Démarque', 80, 130);
  font(118); let y = 330; for (const w of me.type.split(' ').reduce((a, x) => (a.length && (a[a.length - 1] + ' ' + x).length < 15 ? a[a.length - 1] += ' ' + x : a.push(x), a), [])) { g.fillText(w, 76, y); y += 124; }
  font(54, 500); y += 30; for (const b of me.brands) { g.fillText(b, 80, y); y += 76; }
  me.colors.forEach((k, i) => { g.beginPath(); g.arc(120 + i * 104, 1085, 42, 0, 7); g.fillStyle = COLORS[k] || '#f29cb7'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); });
  g.fillStyle = '#fff'; font(40, 500); g.fillText(`${count(me.seen)} pièces vues, ${count(me.likes.length)} gardées`, 80, 1240);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), file = new File([blob], 'mon-style.png', {type: 'image/png'});
  if (navigator.canShare?.({files: [file]})) return navigator.share({files: [file]}).catch(() => {});
  const a = el('a', {href: URL.createObjectURL(blob), download: 'mon-style.png'}); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Carte enregistrée.');
}
function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  try { localStorage.setItem('theme', settings.theme); } catch {}
  $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}

/* Mise à jour depuis l'app */
// silent : en arrière-plan à l'ouverture, sans gêner le swipe.
async function update(silent = false) {
  silent = silent === true;
  if (updating) { if (!silent) updating.abort(); return; }
  quiet = silent;
  const say = (...a) => { if (!quiet) toast(...a); };
  updating = new AbortController();
  $('#menu').close();
  document.body.classList.add('updating');
  $('#refreshBtn').setAttribute('aria-label', 'Arrêter la mise à jour');
  const before = new Map(catalog.map(p => [p.id, p.price]));
  const sites = SITES.filter(([name]) => allowed(settings.shops, name) && (!settings.eu_only || !SITE.get(name).from));
  try {
    say(`Je demande leurs promos à ${plural(sites.length, 'boutique', 'boutiques')}…`, 6e4);
    await loadCatalog().catch(() => {});       // d'abord la dernière collecte du robot
    const found = await collectAll(sites, {parallel: 30, pages: 1, pause: 250, queries: LIVE_QUERIES, brands: [...new Set([...settings.favs, ...BRAND_QUERIES])].slice(0, 6), signal: updating.signal, onProgress: (r, n) => {
      $('#progress').style.transform = `scaleX(${n / sites.length})`;
      say(`${n} boutiques sur ${sites.length}`, 6e4);
    }});
    const stopped = updating.signal.aborted, failed = found.filter(r => r.error).length;
    if (!stopped && failed === sites.length) throw Error('aucune boutique joignable');
    const today = localDate(), previous = await store.get('live');
    const items = finish(found.flatMap(r => r.items)).map(p => {
      const known = byId.get(p.id);
      return known ? {...p, title: known.title, brand: known.brand, category: known.category, since: known.since, seen: today, drop: null, ...memory(p, known, today)}
        : {...p, since: today, seen: today, ...memory(p, null, today)};
    });
    const kept = previous && Date.parse(previous.at) >= Date.parse(updated) ? previous.items : [];
    const live = {at: new Date().toISOString(), items: [...new Map([...kept, ...items].map(p => [p.id, p])).values()]};
    await store.set('live', live).catch(() => {});
    applyLive(live);
    const good = catalog.filter(p => matches(p) && !seen(p.id));
    const fresh = good.filter(p => !before.has(p.id)).length, cheaper = good.filter(p => before.has(p.id) && dropped(p.price, before.get(p.id))).length;
    const hits = newlyReached();
    if (!quiet) { queue = []; refreshView(); } else if ($('#decouvrir').hidden) refreshView(); else badge();
    if (quiet && !fresh && !cheaper && !hits) return;
    toast((stopped ? 'Arrêté. ' : 'À jour. ') + (fresh || cheaper
      ? [fresh && plural(fresh, 'nouvel article', 'nouveaux articles'), cheaper && plural(cheaper, 'baisse de prix', 'baisses de prix')].filter(Boolean).join(' et ') + ' pour toi.'
      : 'Rien de nouveau pour l\'instant.') + (failed && !stopped ? ` ${plural(failed, 'boutique n\'a pas répondu', 'boutiques n\'ont pas répondu')}.` : '') + (hits ? ` ${alertText(hits)}.` : ''), 5000);
  } catch {
    say('Mise à jour impossible. Vérifie ta connexion et réessaie.', 5000);
  } finally {
    updating = null;
    document.body.classList.remove('updating');
    $('#progress').style.transform = 'scaleX(0)';
    $('#refreshBtn').setAttribute('aria-label', 'Mettre à jour les articles');
  }
}

/* Navigation */
const VIEWS = {decouvrir: () => { drawDecks(); draw(); }, drops: showDrops, explorer: explore, marques: showBrands, likes: showLikes, profil: showProfile, marque: showBrand, duel: showDuel};
const OLD = {recap: 'drops', 'top-du-jour': 'drops', reglages: 'profil'};   // anciennes adresses
const current = () => { let name = location.hash.slice(1).split('/')[0]; name = OLD[name] || name; return VIEWS[name] ? name : 'decouvrir'; };
function brandOf() { try { return decodeURIComponent(location.hash.split('/').slice(1).join('/')); } catch { return ''; } }
function refreshView() { badge(); if (catalog.length || current() !== 'decouvrir') VIEWS[current()](); }
function route() {
  const name = current();
  brandCat = ''; brandAll = false; round = 0;
  document.body.dataset.view = name;
  $$('dialog[open]').forEach(d => d.close());
  for (const v in VIEWS) $('#' + v).hidden = v !== name;
  $$('header a, #menu nav a, #tabs a').forEach(a => a.hash === '#' + name && a.id !== 'logo' ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  scrollTo(0, 0);
  refreshView();
}
function badge() {
  if (!catalog.length) return;
  const {drops, hits, fresh} = news(), n = new Set([...drops.map(s => s.id), ...hits]).size + fresh.reduce((a, b) => a + b, 0);
  $$('.count').forEach(b => { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; });
}
const history1 = () => window.history.length > 1 ? window.history.back() : location.hash = 'drops';
function bind() {
  addEventListener('hashchange', route);
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'recap') location.hash = 'drops'; });
  $('#menuBtn').onclick = () => { $('#freshness').textContent = `Articles mis à jour ${when(updated)}.`; $('#menu').showModal(); };
  $('#refreshBtn').onclick = $('#menuRefresh').onclick = () => update();
  $('#filterBtn').onclick = $('#openFilters').onclick = openFilters;
  $('#filtersDone').onclick = () => $('#filters').close();
  $('#filters').addEventListener('close', () => refreshView());
  $('#filtersReset').onclick = () => { const {sizes, ...rest} = DEFAULTS; saveSettings({level: rest.level, cats: [], min_discount: rest.min_discount, strong_discount: rest.strong_discount, max_price: null}); drawFilterSheet(); };
  $$('.back').forEach(b => b.onclick = () => history1());
  $('#brandQuery').oninput = showBrands;
  $$('[data-theme-set]').forEach(b => b.onclick = () => { saveSettings({theme: b.dataset.themeSet}); applyTheme(); showProfile(); });
  $('#welcome').addEventListener('close', () => store.set('welcomed', 1));
  $$('[data-open]').forEach(b => b.onclick = () => openPicker(b.dataset.open));
  $$('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.close') || e.target.closest('#menu nav a')) d.close(); });
  });
  $('#picker').addEventListener('close', refreshView);
  $('#pickerDone').onclick = () => { $('#picker').close(); refreshView(); };
  $('#pickerQuery').oninput = drawPicker;
  $$('#picker [data-mode]').forEach(b => b.onclick = () => { saveSettings({[picking]: {...settings[picking], mode: b.dataset.mode}}); drawPicker(); });
  $('#pickerReset').onclick = () => { const r = settings[picking]; saveSettings({[picking]: {...r, [r.mode === 'only' ? 'only' : 'hidden']: []}}); drawPicker(); };
  $$('[data-act]').forEach(b => b.onclick = () => swipe(b.dataset.act));
  $('#undo').onclick = undo;
  $('#hide').onclick = () => queue[0]?.brand && hideBrand(queue[0].brand);
  $('#info').onclick = () => queue[0] && openProduct(queue[0]);
  let typing;
  $('#query').oninput = () => { clearTimeout(typing); typing = setTimeout(explore, 150); };
  $('#sort').onchange = explore;
  $('#searchBtn').onclick = () => setTimeout(() => $('#query').focus());
  const bottom = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) more(); }, {rootMargin: '600px'});
  $$('.more').forEach(m => bottom.observe(m));
  $('#euOnly').onchange = e => saveSettings({eu_only: e.target.checked});
  addEventListener('keydown', e => {
    if ($('#decouvrir').hidden || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const act = {ArrowRight: 'like', ArrowLeft: 'nope', ArrowUp: 'super'}[e.key];
    if (act) { e.preventDefault(); swipe(act); }
    else if (e.key === 'Backspace') undo();
  });
  // Sauvegarde : pour changer de téléphone sans perdre ses goûts.
  $('#export').onclick = () => {
    const a = el('a', {href: URL.createObjectURL(new Blob([JSON.stringify({settings, follows, alerts, swipes: Object.fromEntries(swipes)})], {type: 'application/json'})), download: 'demarque-sauvegarde.json'});
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#import').onchange = async e => {
    try {
      const data = JSON.parse(await e.target.files[0].text()), list = Object.entries(data.swipes);
      const valid = Array.isArray(data.settings.sizes) && list.every(([, s]) => ['like', 'nope', 'super', 'plus', 'moins'].includes(s.action) && typeof s.product.title === 'string');
      if (!valid) throw Error();
      for (const [id, s] of list) { const full = {...s, id}; swipes.set(id, full); await store.putSwipe(full); }
      saveSettings({...DEFAULTS, ...data.settings});
      if (Array.isArray(data.follows)) { follows = data.follows; saveFollows(); }
      if (data.alerts) { alerts = Object.fromEntries(Object.entries(data.alerts).filter(([, a]) => a.target > 0 && typeof a.product?.title === 'string')); saveAlerts(); }
      learn(); applyTheme(); refreshView();
      toast(`${plural(list.length, 'swipe restauré', 'swipes restaurés')}.`);
    } catch { toast('Ce fichier n\'est pas une sauvegarde Démarque.'); }
    e.target.value = '';
  };
  // App rouverte après une pause : reprend la dernière collecte du robot.
  let left = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { left = Date.now(); return; }
    if (Date.now() - left > 30 * 6e4 && !updating && await loadCatalog().catch(() => false)) { queue = []; refreshView(); }
  });
}

/* Démarrage */
$('#deck').append(el('div', {class: 'card skeleton', id: 'top'}));
bind();
try {
  await store.open();
  settings = {...DEFAULTS, ...await store.get('settings')};
  follows = await store.get('follows') || [];
  alerts = await store.get('alerts') || {};
  swipes = new Map((await store.swipes()).map(s => [s.id, s]));
  applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  navigator.storage?.persist?.();
} catch { toast('Navigation privée : tes choix ne seront pas gardés.'); }
route();
try {
  await loadCatalog();
  // Complète les anciens swipes avec l'analyse de leur photo, dès qu'elle est disponible.
  for (const s of swipes.values()) {
    const now = byId.get(s.id);
    if (now?.vec && !s.product.vec) { s.product.vec = Array.from(now.vec); s.product.look = now.look; store.putSwipe(s); }
  }
  learn();
  $('#deck').replaceChildren();
  refreshView();
  const hits = newlyReached();
  if (hits) toast(`${alertText(hits)}. À voir dans Drops.`, 6000);
  if (!await store.get('welcomed').catch(() => 1)) openWelcome(swipes.size ? 1 : 0);
  // Prix de plus de dix heures : on les rafraîchit tout seul, en arrière-plan.
  if (Date.now() - Date.parse(updated) > 10 * 36e5 && navigator.onLine && !navigator.connection?.saveData) update(true);
} catch (e) {
  console.error(e);
  $('#deck').replaceChildren(el('div', {class: 'empty'}, el('h2', {}, 'Articles injoignables.'), el('p', {}, 'Vérifie ta connexion, puis réessaie.'),
    el('button', {class: 'btn', onclick: () => location.reload()}, 'Réessayer')));
}
