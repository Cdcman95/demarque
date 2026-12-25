// Modèle de goût, entraîné dans le navigateur sur tes swipes.
// L'image de chaque article est lue par un réseau de neurones spécialisé mode (voir robot/vision.mjs),
// qui la résume en 64 nombres. Une régression logistique apprend ensuite ce que tu aimes
// à partir de ces nombres, de la marque, de la catégorie, des mots du titre et du prix.
export const MIN_SWIPES = 10;     // en dessous, pas assez de signal pour classer
const EXPLORATION = 0.15;         // part de découvertes dans le fil
const IMAGE_WEIGHT = 2.5;         // poids de l'image face aux autres indices
const LABELS = {nope: [0, 1], like: [1, 1], super: [1, 2],
  plus: [1, .6], moins: [0, .4]};   // duels : un choix entre deux pièces compte moins qu'un vrai like // cible, poids
const STOPWORDS = new Set(['the', 'and', 'in', 'with', 'a', 'of', 'for', 'by', 'x', 'men', 'mens', 's',
  'en', 'de', 'à', 'et', 'la', 'le', 'du', 'di', 'con', 'e', 'avec', 'pour', 'uomo', 'homme']);

export function features(p) {
  const f = {biais: 1, ['cat:' + p.category]: 1, ['site:' + p.source]: 0.3};
  if (p.brand) f['marque:' + p.brand] = 1;
  for (const l of p.look?.slice(0, 1) || []) f['look:' + l] = 0.7;
  const words = [...new Set(p.title.toLowerCase().match(/\p{L}+/gu) || [])].filter(w => !STOPWORDS.has(w));
  for (const w of words) f['mot:' + w] = 0.7 / Math.sqrt(words.length);
  f.prix = Math.log10(Math.max(p.price, 1)) - 2;
  f.remise = p.discount / 100 - 0.6;
  if (p.vec) for (let i = 0; i < p.vec.length; i++) f['v' + i] = IMAGE_WEIGHT * p.vec[i] / 127;
  return f;
}

const sigmoid = z => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
function dot(w, f) {
  let s = 0;
  for (const k in f) s += (w[k] || 0) * f[k];
  return s;
}
export const score = (w, p) => sigmoid(dot(w, features(p)));

// Générateur pseudo-aléatoire à graine : l'entraînement donne toujours le même résultat.
export function seeded(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// swipes : [{product, action, at}]. Renvoie null s'il manque du signal.
export function train(swipes, {epochs = Math.max(8, Math.min(30, Math.round(12000 / swipes.length))), lr = 0.25, l2 = 0.004} = {}) {
  const likes = swipes.filter(s => LABELS[s.action][0]).length;
  if (swipes.length < MIN_SWIPES || !likes || likes === swipes.length) return null;
  // Les 1 500 derniers swipes suffisent, et le téléphone reste rapide.
  const recent = [...swipes].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 1500);
  const pos = Math.max(1, recent.filter(s => LABELS[s.action][0]).length), neg = Math.max(1, recent.length - pos);
  // On refuse bien plus qu'on n'aime : chaque camp pèse autant.
  const data = recent.map(s => {
    const [target, weight] = LABELS[s.action];
    return [features(s.product), target, weight * Math.min(4, recent.length / 2 / (target ? pos : neg))];
  });
  const rng = seeded(1), w = {};
  for (let e = 0; e < epochs; e++) {
    const step = lr / (1 + 0.15 * e);
    for (const [f, target, weight] of shuffle(data, rng)) {
      const error = weight * (sigmoid(dot(w, f)) - target);
      for (const k in f) w[k] = (w[k] || 0) - step * (error * f[k] + l2 * (w[k] || 0));
    }
  }
  return w;
}

// Trie par goût prédit, glisse des découvertes, et évite les séries d'une même marque.
// bonus(p), de 0 à 1 : ce que la pièce vaut en dehors de tes goûts (marque, affaire).
export function rank(products, w, limit = 40, rng = Math.random, bonus = null) {
  let pool = products.map(p => { const s = w ? score(w, p) : null; return {...p, match: w ? Math.round(100 * s) : null, discovery: false, key: (w ? .55 * s : .3 * rng()) + (bonus ? .45 * bonus(p) : 0)}; });
  pool = w || bonus ? pool.sort((a, b) => b.key - a.key) : shuffle(pool, rng);
  const out = [];
  while (pool.length && out.length < limit) {
    const discovery = !!w && pool.length > 1 && rng() < EXPLORATION;
    let i = 0;
    // Une découverte reste dans la meilleure moitié : surprendre, pas décevoir.
    if (discovery) i = 1 + Math.floor(rng() * (Math.ceil(pool.length / 2) - 1));
    else {
      const last = out.slice(-4), fresh = pool.slice(0, 120).findIndex(p => !last.some(q =>
        q.brand && q.brand === p.brand || q === last[last.length - 1] && q.category === p.category && pool.length > 60));
      i = Math.max(0, fresh);
    }
    const [p] = pool.splice(i, 1);
    p.discovery = discovery;
    out.push(p);
  }
  return out;
}

// Ce que le modèle a compris, pour l'afficher.
export function topTastes(w, n = 6) {
  return Object.entries(w || {}).filter(([k, v]) => /^(marque|cat|look):/.test(k) && v > 0.15)
    .sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k.slice(k.indexOf(':') + 1));
}
