// Modèle de goût : régression logistique entraînée dans le navigateur sur tes swipes.
// Caractéristiques : marque, catégorie, boutique, mots du titre, prix, remise.
// Un vecteur d'image (CLIP) pourra s'ajouter dans features() sans changer le reste.
export const MIN_SWIPES = 10;     // en dessous, pas assez de signal pour classer
const EXPLORATION = 0.15;         // part de découvertes dans le fil
const LABELS = {nope: [0, 1], like: [1, 1], super: [1, 2]}; // cible, poids
const STOPWORDS = new Set(['the', 'and', 'in', 'with', 'a', 'of', 'for', 'by', 'x', 'men', 'mens', 's',
  'en', 'de', 'à', 'et', 'la', 'le', 'du', 'di', 'con', 'e']);

export function features(p) {
  const f = {biais: 1, ['cat:' + p.category]: 1, ['site:' + p.source]: 0.5};
  if (p.brand) f['marque:' + p.brand.toLowerCase()] = 1;
  const words = [...new Set(p.title.toLowerCase().match(/\p{L}+/gu) || [])].filter(w => !STOPWORDS.has(w));
  for (const w of words) f['mot:' + w] = 1 / Math.sqrt(words.length);
  f.prix = Math.log10(Math.max(p.price, 1)) - 2;
  f.remise = p.discount / 100 - 0.6;
  return f;
}

const sigmoid = z => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
const dot = (w, f) => Object.entries(f).reduce((s, [k, v]) => s + (w[k] || 0) * v, 0);
export const score = (w, p) => sigmoid(dot(w, features(p)));

// Générateur pseudo-aléatoire à graine : l'entraînement donne toujours le même résultat.
function seeded(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// swipes : [{product, action}]. Renvoie null s'il manque du signal.
export function train(swipes, epochs = 40, lr = 0.3, l2 = 0.01) {
  if (swipes.length < MIN_SWIPES || new Set(swipes.map(s => LABELS[s.action][0])).size < 2) return null;
  const data = swipes.map(s => [features(s.product), ...LABELS[s.action]]);
  const rng = seeded(1), w = {};
  for (let e = 0; e < epochs; e++) {
    const step = lr / (1 + 0.1 * e);
    for (const [f, target, weight] of shuffle(data, rng)) {
      const error = sigmoid(dot(w, f)) - target;
      for (const [k, v] of Object.entries(f)) w[k] = (w[k] || 0) - step * (weight * error * v + l2 * (w[k] || 0));
    }
  }
  return w;
}

// Trie par goût prédit, en glissant des découvertes tirées au hasard.
export function rank(products, w, rng = Math.random) {
  if (!w) return shuffle(products.map(p => ({...p, match: null, discovery: false})), rng);
  const scored = products.map(p => ({...p, match: Math.round(100 * score(w, p)), discovery: false}))
    .sort((a, b) => b.match - a.match);
  const out = [];
  while (scored.length) {
    const discovery = scored.length > 1 && rng() < EXPLORATION;
    const [p] = scored.splice(discovery ? 1 + Math.floor(rng() * (scored.length - 1)) : 0, 1);
    p.discovery = discovery;
    out.push(p);
  }
  return out;
}

// Ce que le modèle a compris, pour l'afficher.
export function topTastes(w, n = 5) {
  return Object.entries(w || {}).filter(([k, v]) => /^(marque|cat|mot):/.test(k) && v > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k.slice(k.indexOf(':') + 1));
}
