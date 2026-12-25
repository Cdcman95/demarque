// Collecte et normalisation, partagées par l'app (mise à jour en direct) et le robot quotidien.
// Interroge l'interface catalogue officielle des boutiques Shopify (UCP).

import {BRAND_QUERIES, tierOf} from './brands.js';

export const KEEP_FROM = 40;   // % de réduction minimum pour garder un article
// Profil d'exemple de la doc Shopify. À remplacer par le nôtre avant une ouverture au public.
export const PROFILE = 'https://shopify.dev/ucp/agent-profiles/2026-04-08/valid-with-capabilities.json';
export const QUERIES = ['jackets', 'coats', 'knitwear', 'hoodies sweatshirts', 't-shirts',
  'shirts', 'polo', 'trousers', 'jeans', 'shorts'];

const MEN = new Set('men mens man homme hommes uomo hombre heren herren herre unisex'.split(' '));
const WOMEN = new Set('women womens woman wmns femme femmes donna mujer dames damen dame ladies girls'.split(' '));
const KIDS = /\b(kids?|junior|enfants?|toddler|boys|girls|infants?|baby|bambin[oai]|bébé|niñ[oa]s?|youth)\b/i;
const WOMEN_TITLE = /^W |\b(wmns|women'?s?|womens|femme|donna|damen|skirt|jupe|dress$|robe|blouse|bralette|bikini|leggings?)\b/i;
const NOT_CLOTHES = /\b(shoes?|sneakers?|trainers|boots?|loafers?|sandals?|slides?|clogs?|mules?|bags?|backpack|tote|beanie|hat|cap|scarf|socks?|wallet|gloves?|sunglass(es)?|mug|belt|keyring|necklace|bracelet|ring|fragrance|candle|poster|sticker|skateboard|deck|chaussettes?|chaussures?|baskets|casquette|bonnet|écharpe|ceinture|sac|scarpe|cintura|cappello|calze|zaino|borsa|boxers?|briefs?|underwear|gift card|mystery)\b/i;

// L'ordre compte : « sweat shorts » est un short, « shirt jacket » une veste.
const GARMENTS = [
  ['Shorts', /\bshorts\b|bermudas?\b|\bshort$|(cargo|sweat|swim|denim|chino) short|swim ?trunks?|maillot de bain|short de bain|costume da bagno|pantaloncini|kurze hose|boardshort/],
  [null, /\b(socks?|chaussettes?|sneakers?|beanie|boxers?|briefs?|underwear|sandals?|loafers?|slides)\b|\b(shoes?|bag|cap|hat|boots?|belt|scarf)$/],
  ['Jeans', /\bjeans?\b|denim (pants?|trousers?)|(wide|straight|slim|baggy)[ -](leg|fit)? ?denim$/],
  ['Pantalons', /trousers?|\bpants?\b|pantal[oó]n|\bchinos?\b|jogg(er|ing|eur)|\bhosen?\b|sweatpants?|slacks/],
  ['Manteaux', /\bcoats?\b|manteau|cappotto|\bparka|trench|overcoat|\bmac$|abrigo|\bmantel\b|caban\b/],
  ['T-shirts', /\b(rib|ribbed|muscle|training|racer|string|gym|seamless|stringer|tank)\b.*\bvests?\b/],   // débardeur anglais
  ['Vestes', /jacket|shacket|shirt jac\b|\bvestes?\b|blouson|giacc|giubb|piumino|bomber|puffer|doudoune|anorak|windbreaker|blazer|\bgilet|\bvests?\b|jacke\b|chaqueta|track ?top|surchemise|over ?shirt|varsity|harrington|coupe-vent|smanicato|nuptse/],
  ['Polos', /\bpolos?\b/],
  ['Sweats', /hood(ie|ed|y)|sweat-?shirt|\bsweat\b|felpa|sudadera|kapuzen|(quarter|half|1\/4|full)[ -]zip|zip[- ]up|polaire|fleece/],
  ['Mailles', /\bknit|sweater|jumper|cardigan|\bpull\b|maglia\b|maglione|turtleneck|roll ?neck|pullover|tricot|strick/],
  ['T-shirts', /t-?shirts?\b|\btees?\b|tank ?top|long ?sleeve|\bl\/s\b|\bs\/s\b|magliett|camiseta|débardeur|\bjersey$/],
  ['Chemises', /\bshirts?\b|chemise|camici|\bcamisa|hemd\b/],
  ['Sweats', /crew ?neck|\bcrew$/],
];
export const CATEGORIES = ['Vestes', 'Manteaux', 'Mailles', 'Sweats', 'T-shirts', 'Polos', 'Chemises', 'Pantalons', 'Jeans', 'Shorts'];
// Taxonomie standard de Shopify, utilisée quand le titre ne dit rien.
const TAXONOMY = [['aa-1-10', 'Vestes'], ['aa-1-12', 'Pantalons'], ['aa-1-13-12', 'Mailles'], ['aa-1-13-3', 'Mailles'],
  ['aa-1-13-13', 'Sweats'], ['aa-1-13-14', 'Sweats'], ['aa-1-13-6', 'Polos'], ['aa-1-13-7', 'Chemises'],
  ['aa-1-13-5', 'Chemises'], ['aa-1-13-8', 'T-shirts'], ['aa-1-14', 'Shorts']];
const GENERIC = /^(soldes?|sale|homme|men|new|nouveau.*|outlet|vetements?|clothing|unisex|default|.*ultralight)$/;

const BRANDS = `1989 Studio|66 North|A Bathing Ape|A-Cold-Wall|A.P.C.|about:blank|Acne Studios|adidas|Aimé Leon Dore|Alexander McQueen|Alpha Industries|Altea|Ami Paris|Amiri|and wander|Arc'teryx|Aries|Armani|Emporio Armani|Giorgio Armani|Arte Antwerp|Asics|Aspesi|Auralee|Autry|Awake NY|Balenciaga|Balmain|Baracuta|Barbour|Beams Plus|Belstaff|Billionaire Boys Club|Boglioli|Bottega Veneta|Brain Dead|Brioni|Brunello Cucinelli|Burberry|C.P. Company|C2H4|Calvin Klein|Canada Goose|Carhartt WIP|Carter Young|Casablanca|Champion|Cole Buxton|Columbia|Comme des Garçons|Converse|Corneliani|Daily Paper|Dickies|Diesel|Dime|Dior|Dolce & Gabbana|Dondup|Dries Van Noten|Drôle de Monsieur|Drumohr|Dsquared2|Eastpak|Edwin|Ellesse|Engineered Garments|Entire Studios|Etro|Fear of God|Fear of God Essentials|Fendi|Ferragamo|Filson|Folk|Fred Perry|FrizmWORKS|GCDS|Givenchy|Goodhood Worldwide|Gramicci|Gucci|Helmut Lang|Herno|Heron Preston|Hugo Boss|Human Made|ICECREAM|Isabel Marant|Jacob Cohen|Jacquemus|Jil Sander|Jordan|JW Anderson|K-Way|Kappa|KAVU|Kenzo|Klättermusen|Ksubi|Lacoste|Lanvin|Lardini|Lemaire|Les Deux|Levi's|Loewe|Loro Piana|Low Brand|MM6 Maison Margiela|Maison Margiela|Maison Kitsuné|Malo|Manastash|Marcelo Burlon|Marni|Martine Rose|Massimo Osti|Mastercraft Union|MASTERMIND WORLD|Mellow Clo|Merely Made|Mitchell & Ness|MKI|Moncler|Moorer|Moose Knuckles|Moschino|MSGM|Nanamica|Napapijri|Needles|Neighborhood|Neil Barrett|New Balance|Nigel Cabourn|Nike|NN07|Noah|No Problemo|Norse Projects|Nudie Jeans|OAMC|Obey|Observe|Off-White|Oliver Spencer|Orslow|Our Legacy|Palm Angels|Palace|Palmes|Parajumpers|Parra|Patagonia|Patta|Paul Smith|Paul & Shark|Pawa Speed Sports|Pleasures|Polar Skate Co.|Polo Ralph Lauren|Pop Trading Company|Portuguese Flannel|POSTAL|Prada|Puma|PT Torino|Purple Brand|Purple Mountain Observatory|Rains|Randy's Garments|Reebok|Represent|Rhude|Rick Owens|ROA|Salomon|Saint Laurent|Samsøe Samsøe|Sacai|Second Layer|Séfr|Sergio Tacchini|Service Works|Snow Peak|Soulland|Stan Ray|Stone Island|Story mfg.|Stüssy|Sunspel|Tagliatore|Ten C|The North Face|thisisneverthat|Timberland|Tom Ford|Tommy Hilfiger|Tommy Jeans|Umbro|Undercover|Universal Works|Valentino|Vans|Versace|Vilebrequin|Wasted Paris|Wax London|White Mountaineering|Wood Wood|Won Hundred|Woolrich|WTAPS|Wrangler|Y-3|Zegna|Zanone|Fay|Fedeli|Peuterey|Colmar|Tatras|Canali|Incotex|Slowear|Kiton|Lee|Penfield|Helly Hansen|Napapijri|Han Kjøbenhavn|Sporty & Rich|Hoka|On|Under Armour|Ellesse|Lyle & Scott|Pretty Green|Weekend Offender|Farah|Gant|Hartford|Closed|Denham|Replay|G-Star|Scotch & Soda|Deus Ex Machina|Dockers|Market|Chinatown Market|The Hundreds|HUF|RIPNDIP|Thrasher|Santa Cruz|Volcom|Element|Butter Goods|Passport|Awake|Honor The Gift|Nahmias|Gallery Dept.|Advisory Board Crystals|Online Ceramics|Bode|Kapital|Visvim|Wacko Maria|Sasquatchfabrix|Junya Watanabe|Yohji Yamamoto|Issey Miyake|Homme Plissé Issey Miyake|Kolor|Botter|Y/Project|Vivienne Westwood|Ann Demeulemeester|Raf Simons|Courrèges|Balmain|Philipp Plein|John Richmond|Iceberg|Family First|Barrow|Sundek|MC2 Saint Barth|Peregrine|Private White V.C.|Albam|Kestin|YMC|Studio Nicholson|Officine Générale|Brixton|Parlez|Libertine-Libertine|OLAF|Houdini|Flâneur|Stockholm Surfboard Club|Wales Bonner|Margaret Howell|Fraser Croll|Hodakova|Judy Turner|Helas|Quasi|Bronze 56K|Sunnei|Bedwin|Thames MMXX|Liberaiders|Uniform Experiment|F.C. Real Bristol|Museum of Peace & Quiet|Nocta|Thom Browne|South2 West8|ERL|Rassvet|44 Label Group|Kiko Kostadinov|McQ|Golden Goose|Briglia 1949|Cash Only|Bye Jeremy|Yardsale|Fucking Awesome|Magliano|Willy Chavarria|Sunflower|XLarge|Metalwood|Department 5|Trapstar|Sp5der|MISBHV|032C|Hellstar|Denim Tears|Madhappy|Eric Emanuel|Corteiz|Supreme|Kith|Who Decides War|3.Paradis|Kidsuper|Maharishi|Nude Project|Cold Culture|Scuffers|mnml|Avnier|Post Archive Faction|Hiking Patrol|San San Gear|GR10K|Objects IV Life|Griffin|Andersson Bell|Wooyoungmi|Ambush|Cav Empt|66 North|Goldwin|Mackage|Pyrenex|Nobis|Walk In Paris|Edmmond Studios|Evisu|Schott|Avirex|Alexander Wang|Doublet|CLOT|Sophnet`.split('|');
const ALIASES = {'nike jordan': 'Jordan', 'air jordan': 'Jordan', 'jordan brand': 'Jordan', carhartt: 'Carhartt WIP', 'adidas originals': 'adidas',
  'ralph lauren': 'Polo Ralph Lauren', dsquared: 'Dsquared2', apc: 'A.P.C.', 'cp company': 'C.P. Company', margiela: 'Maison Margiela',
  boss: 'Hugo Boss', hugo: 'Hugo Boss', bape: 'A Bathing Ape', bbc: 'Billionaire Boys Club', essentials: 'Fear of God Essentials',
  'oamc peacemaker': 'OAMC', 'valentino garavani': 'Valentino', 'salvatore ferragamo': 'Ferragamo', 'ermenegildo zegna': 'Zegna',
  'ami alexandre mattiussi': 'Ami Paris', ami: 'Ami Paris', 'acne': 'Acne Studios', 'obey clothing': 'Obey', 'levis': "Levi's",
  'palm angels mens': 'Palm Angels', 'marcelo burlon county of milan': 'Marcelo Burlon', 'saint laurent paris': 'Saint Laurent',
  'c p company': 'C.P. Company', 'a p c': 'A.P.C.', 'represent clo': 'Represent', 'tommy hilfiger menswear': 'Tommy Hilfiger',
  polar: 'Polar Skate Co.', 'adidas y 3': 'Y-3', 'maison margiela mm6': 'MM6 Maison Margiela', 'by parra': 'Parra', 'adidas equipment': 'adidas',
  'corneliani cc collection': 'Corneliani', 'massimo osti studio': 'Massimo Osti', 'levi s redtab': "Levi's", 'ralph lauren polo': 'Polo Ralph Lauren', 'nn 07': 'NN07', mcqueen: 'Alexander McQueen', 'golden goose deluxe brand': 'Golden Goose', 'dime mtl': 'Dime',
  'comme des garcons homme plus': 'Comme des Garçons', 'comme des garcons shirt': 'Comme des Garçons', 'comme des garcons play': 'Comme des Garçons',
  'comme des garcons black': 'Comme des Garçons', 'comme des garcons homme': 'Comme des Garçons', 'rick owens drkshdw': 'Rick Owens', drkshdw: 'Rick Owens',
  'yardsale skateboards': 'Yardsale', 'a cold wall': 'A-Cold-Wall', 'the museum of peace and quiet': 'Museum of Peace & Quiet',
  'museum of peace and quiet': 'Museum of Peace & Quiet', 'musee de la paix': 'Museum of Peace & Quiet', bronze: 'Bronze 56K', 'a bathing ape bape': 'A Bathing Ape', 'aape by a bathing ape': 'AAPE', aape: 'AAPE', stussy: 'Stüssy',
  'cp company': 'C.P. Company', 'stone island shadow project': 'Stone Island', 'stone island ghost': 'Stone Island', 'moncler grenoble': 'Moncler', 'moncler genius': 'Moncler', 'arc teryx': 'Arc\'teryx', arcteryx: 'Arc\'teryx',
  'off white c o virgil abloh': 'Off-White', 'carhartt work in progress': 'Carhartt WIP', 'roa hiking': 'ROA', 'fog essentials': 'Fear of God Essentials', 'fear of god essential': 'Fear of God Essentials',
  'the salvages': 'The Salvages', 'y 3 yohji yamamoto': 'Y-3', 'mm6': 'MM6 Maison Margiela', 'maison martin margiela': 'Maison Margiela', 'human made inc': 'Human Made', 'neighborhood co': 'Neighborhood', nbhd: 'Neighborhood'};

export const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/[^a-z0-9]+/g, ' ').trim();
const KNOWN = new Map([...BRANDS.map(b => [plain(b), b]), ...Object.entries(ALIASES)]);
const KNOWN_KEYS = [...KNOWN.keys()].sort((a, b) => b.length - a.length);
// Mots trop courants pour être reconnus comme marque ailleurs que dans une étiquette « brand ».
const COMMON = new Set(['on', 'lee', 'market', 'element', 'passport', 'closed', 'noah', 'awake', 'dime', 'folk', 'observe', 'needles',
  'postal', 'palace', 'represent', 'aries', 'champion', 'hugo', 'boss', 'gant', 'fay', 'obey', 'essentials', 'universal store', 'ami',
  'acne', 'bbc', 'roa', 'replay', 'barrow', 'kolor', 'bode', 'diesel', 'converse', 'jordan', 'market', 'casablanca', 'columbia', 'patta',
  'polar', 'former', 'quasi', 'thames', 'sunflower', 'bronze', 'nocta', 'houdini', 'parlez', 'universal works']);
// Mots qui ne sont jamais une marque, même en tête de titre ou de collection.
const NOT_BRAND = /^(all|tous?|toutes?|sale|soldes?|new|latest|clothing|apparel|vetements?|abbigliamento|kleidung|homme|men|mens|man|uomo|herren|unisex|women|designers?|brands?|collabs?|graphic|basic|classic|logo|oversized?|relaxed|slim|regular|crew|heavy|light|wool|cotton|cotone|coton|denim|leather|suede|knit|knitted|nylon|fleece|linen|black|white|grey|gray|blue|green|navy|red|brown|beige|pink|cream|orange|yellow|purple|nero|noir|blanc|small|medium|large|size .*|color .*|colou?r|season.*|archive.*|outlet|products?|tops?|bottoms?|sweat|short|long|zip|print|striped?|washed|vintage|t shirts?|t|made in .*|ss ?\d\d|fw ?\d\d|aw ?\d\d|sp ?\d\d|\d+)$/;

const words = texts => new Set(texts.join(' ').toLowerCase().replace(/['’]/g, '').match(/\p{L}+/gu) || []);
const has = (set, other) => { for (const w of other) if (set.has(w)) return true; return false; };

const LETTERS = {XXSMALL: 'XXS', XSMALL: 'XS', EXTRASMALL: 'XS', SMALL: 'S', MEDIUM: 'M', LARGE: 'L', XLARGE: 'XL', EXTRALARGE: 'XL',
  XXLARGE: 'XXL', EXTRAEXTRALARGE: 'XXL', '2XLARGE': 'XXL', XSM: 'XS', SM: 'S', SML: 'S', MD: 'M', MED: 'M', LG: 'L', LRG: 'L',
  TTP: 'XXS', TP: 'XS', P: 'S', G: 'L', TG: 'XL', TTG: 'XXL', '2XS': 'XXS', '2XL': 'XXL', '3XL': 'XXXL', XXX: 'XXXL', '4XL': 'XXXXL',
  TRESPETIT: 'XS', TRESPETITE: 'XS', PETIT: 'S', PETITE: 'S', MOYEN: 'M', MOYENNE: 'M', GRAND: 'L', GRANDE: 'L',
  TRESGRAND: 'XL', TRESGRANDE: 'XL', TRESGRANDETAILLE: 'XL', TRESTRESGRAND: 'XXL', TRESTRESGRANDETAILLE: 'XXL', KLEIN: 'S', MITTEL: 'M', GROSS: 'L',
  0: 'XS', 1: 'S', 2: 'M', 3: 'L', 4: 'XL', 5: 'XXL'};      // tailles chiffrées des créateurs et du Japon
export const LETTER_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
const ITALIAN = {44: 'XS', 46: 'S', 48: 'M', 50: 'L', 52: 'XL', 54: 'XXL', 56: 'XXXL', 58: 'XXXXL', 60: 'XXXXL'};
const WAIST = [[27, 'XS'], [30, 'S'], [33, 'M'], [36, 'L'], [38, 'XL'], [43, 'XXL']];
const COLLAR = [[36, 'XS'], [38, 'S'], [40, 'M'], [42, 'L'], [43, 'XL'], [45, 'XXL']];  // chemises, tour de cou
const CHEST = [[35, 'XS'], [37, 'S'], [39, 'M'], [41, 'L'], [43, 'XL'], [45, 'XXL']];   // vestes, tour de poitrine US/UK

// « Medium », « 50 IT », « W32/L34 », « 3 (M) », « Très petit »... → tailles S, M, L.
export function normalizeSize(label, category = '') {
  const letter = x => LETTER_SIZES.includes(x) ? x : LETTERS[x];
  const s = label.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split('|').pop()
    .replace(/[\s\-."”]/g, '').replace(/^(SIZE|TAILLE|TAGLIA|GROSSE)(?=.)/, '');
  if (letter(s)) return [letter(s)];
  const parts = s.split(/[/()]+/).filter(Boolean);
  // « S/M » vaut pour les deux ; « L/BLACK », « 3/M » ou « XL(44) » donnent la lettre.
  const real = parts.filter(x => LETTER_SIZES.includes(x) || (LETTERS[x] && !/^\d$/.test(x)));
  if (real.length) return [...new Set(real.map(letter))];
  const waist = s.match(/W(?:AIST)?(\d{2})/) || s.match(/(\d{2})(?:W|INCHW|POUCES|USA?\b)/);
  const n = +(waist || s.match(/^(?:IT|EU|FR|T)?(\d{2})(?!\d(?!\d))/) || [])[1];
  if (n) {
    const scale = waist || ['Jeans', 'Pantalons', 'Shorts'].includes(category) ? WAIST : category === 'Chemises' ? COLLAR : CHEST;
    if (!waist && ITALIAN[n]) return [ITALIAN[n]];
    for (const [top, size] of scale) if (n >= 24 && n <= top) return [size];
  }
  const japan = s.match(/^0?(\d)(?:JP|JAP|JPN)?$/);
  return [japan && LETTERS[japan[1]] || s];
}
// Titre, puis tags, puis collections : les collections mélangent souvent les deux genres.
export function isMenswear(title, tags, collections, menOnly) {
  for (const w of [words([title]), words(tags), words(collections.map(c => c.handle.replace(/-/g, ' ') + ' ' + c.title))]) {
    if (has(MEN, w)) return true;
    if (has(WOMEN, w)) return false;
  }
  return !!menOnly;
}

export function findCategory(title, taxonomy, tags, collections) {
  const t = title.toLowerCase();
  for (const [name, re] of GARMENTS) if (re.test(t)) return name;
  if (NOT_CLOTHES.test(t) || (taxonomy && !taxonomy.startsWith('aa-1'))) return null;
  for (const [prefix, name] of TAXONOMY) if (taxonomy === prefix || taxonomy.startsWith(prefix + '-')) return name;
  const votes = {};
  for (const text of [...tags, ...collections.map(c => c.handle.replace(/-/g, ' '))]) {
    if (text.length > 50) continue;
    const hit = GARMENTS.find(([, re]) => re.test(text.toLowerCase()));
    if (hit?.[0]) votes[hit[0]] = (votes[hit[0]] || 0) + 1;
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

export const canon = name => {
  name = name.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();
  // Marques inconnues criées : « ROBERTO COLLINA » → « Roberto Collina ».
  return KNOWN.get(plain(name)) || (name.length > 5 && name === name.toUpperCase() || name === name.toLowerCase()
    ? name.toLowerCase().replace(/(^|[\s\-.&])\p{L}/gu, c => c.toUpperCase()) : name);
};

export function findBrand(title, tags, collections, {firstWord = false, handle = '', source = ''} = {}) {
  for (const tag of tags) {
    const m = tag.match(/^(?:filter-)?(?:brand|marca|vendor_name|designer|BR)(?:::|:|_)\s*(.+)$/i);
    if (m && /[a-z]/.test(plain(m[1])) && !GENERIC.test(plain(m[1]))) return canon(m[1]);
  }
  const all = collections.find(c => / \| All$/.test(c.title));   // « Herno | All » : Bruna Rosso
  if (all) return canon(all.title.slice(0, -6));
  if (/^END\b/.test(title)) return 'END.';
  if (/^vetements\s/i.test(title)) return 'Vetements';   // jamais ailleurs : c'est aussi le mot « vêtements »
  const padded = ` ${plain(title)} `;
  // « stone-island_felpa... » : certaines boutiques séparent la marque dans l'adresse.
  const split = handle.match(/^([a-z0-9-]{3,})_/);
  if (split) return canon(split[1].replace(/-/g, ' '));
  const path = `${plain(handle).replace(/^(uomo|homme|men|mens) /, '')} `;
  for (const k of KNOWN_KEYS) if (padded.startsWith(` ${k} `) && (k.length > 3 || !COMMON.has(k))) return KNOWN.get(k);
  // Une étiquette ou collection qui ouvre aussi le titre ou l'adresse est presque toujours la marque.
  const opening = [...collections.map(c => c.title), ...tags, source].map(l => [plain(l), l])
    .filter(([k, l]) => k.length > 2 && l.length < 40 && !NOT_BRAND.test(k) && !GENERIC.test(k) && !GARMENTS.some(([, re]) => re.test(k))
      && (padded.startsWith(` ${k} `) || path.startsWith(k + ' '))).sort((a, b) => b[0].length - a[0].length)[0];
  if (opening) return canon(opening[1].replace(/^[a-z0-9]+(-[a-z0-9]+)+$/, x => x.replace(/-/g, ' ')));
  for (const k of KNOWN_KEYS) if (path.startsWith(k + ' ') && !COMMON.has(k)) return KNOWN.get(k);
  const labels = new Set([...tags, ...collections.map(c => c.title)].map(plain));
  labels.delete('market');
  for (const k of KNOWN_KEYS) if (labels.has(k)) return KNOWN.get(k);
  const handles = new Map(collections.map(c => [c.handle, c.title]));
  for (const h of handles.keys()) {
    const m = h.match(/^vetements-homme-(.+)$/);   // The Double F
    if (m) return canon(m[1].replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()));
  }
  // Une collection « herno » jumelée à « herno-men », « herno-for-men » ou « uomo-herno ».
  for (const [h, name] of handles) {
    if (['-men', '-man', '-for-men', '-uomo', '-homme'].some(s => handles.has(h + s)) || handles.has('uomo-' + h) || handles.has('homme-' + h)) {
      if (!/cloth|solde|sale|new|vetement|outlet|jacket|shirt|coat|all|abbigliamento|saldi|knit|trouser|jean/.test(h)) return canon(name);
    }
  }
  for (const k of KNOWN_KEYS) if (k.length > 3 && !COMMON.has(k) && padded.includes(` ${k} `)) return KNOWN.get(k);
  return firstWord ? title.split(' ')[0] : '';
}

const tidy = t => {
  t = t.replace(/\s+/g, ' ').trim();
  // Titres criés : « BLACK WOOL JACKET » → « Black wool jacket ».
  return t.length > 6 && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t;
};

// Convertit un produit de l'API ; null si ce n'est pas un vêtement homme en promo et en stock.
export function parse(source, p, {menOnly = false, brand = '', firstWord = false} = {}) {
  const tags = p.tags || [], collections = p.collections || [], media = (p.media || []).filter(m => /^https:/.test(m.url));
  if (!media.length || !p.url || WOMEN_TITLE.test(p.title) || KIDS.test(p.title)) return null;
  if (!isMenswear(p.title, tags, collections, menOnly)) return null;
  let title = p.title.replace(/^\d{3,4}~/, '').replace(/^Men['’]?s /i, '').replace(/\s*-?\s*\b(uomo|homme)$/i, '').trim();
  const taxonomy = (p.categories || []).map(c => c.value.split('/').pop()).find(v => v.startsWith('aa-')) || '';
  const category = findCategory(title, taxonomy, tags, collections);
  if (!category) return null;

  const offers = [];
  for (const v of p.variants) {
    const price = v.price.amount, old = v.list_price?.amount || 0;
    if (v.price.currency !== 'EUR' || !v.availability.available || !(price > 0 && price < old)) continue;
    const size = (v.options || []).find(o => /size|taille|taglia|größe|talla|storlek/i.test(o.name))?.label || v.title;
    offers.push([price, old, normalizeSize(size, category)]);
  }
  if (!offers.length) return null;
  const [price, old] = offers.reduce((a, b) => b[0] < a[0] ? b : a);
  const discount = Math.round(100 * (1 - price / old));
  if (discount < KEEP_FROM) return null;

  // « Craig Green - Men's Quilt Jacket » : Dover Street Market.
  const named = !brand && title.match(/^(.{2,40}?) [-–] Men['’]?s (.+)$/i);
  if (named) { brand = canon(named[1]); title = named[2]; }
  brand = brand || findBrand(title, tags, collections, {firstWord, source, handle: p.handle || p.url.split(/[?#]/)[0].split('/').pop()});
  if (brand && title.toLowerCase().startsWith(brand.toLowerCase() + ' ')) title = title.slice(brand.length).replace(/^[\s|–—:,-]+/, '') || title;
  return {
    id: `${source}:${p.id.split('/').pop()}`, source, url: p.url, title: tidy(title), brand, category,
    image: media[0].url, price: price / 100, old_price: old / 100, discount,
    sizes: [...new Set(offers.filter(o => o[0] === price).flatMap(o => o[2]))],
    labels: [p.handle || p.url.split(/[?#]/)[0].split('/').pop(), ...collections.map(c => c.title)],   // retiré par finish()
  };
}

// Deuxième passe : les marques apprises sur l'ensemble servent à compléter et unifier.
export function finish(items) {
  const spelling = new Map();
  for (const p of items) {
    if (!p.brand) continue;
    const k = plain(p.brand), count = spelling.get(k) || new Map();
    count.set(p.brand, (count.get(p.brand) || 0) + 1);
    spelling.set(k, count);
  }
  const best = new Map([...spelling].map(([k, c]) => [k, KNOWN.get(k) || [...c].sort((a, b) => b[1] - a[1])[0][0]]));
  const frequent = new Set([...spelling].filter(([k, c]) => k.length > 3 && !COMMON.has(k) && [...c.values()].reduce((a, b) => a + b) >= 3).map(([k]) => k));
  return items.map(({labels, ...p}) => {
    if (p.brand) return {...p, brand: best.get(plain(p.brand)) || p.brand};
    const hit = (labels || []).map(plain).find(l => frequent.has(l))
      || [...frequent].find(k => plain(p.title).startsWith(k + ' ') || plain(labels[0]).startsWith(k + ' '));
    return hit ? {...p, brand: best.get(hit)} : p;
  }).filter(p => tierOf(p) > 0);   // basiques et marques maison : jamais dans l'app
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function search(host, query, cursor, signal) {
  const body = {jsonrpc: '2.0', id: 1, method: 'tools/call', params: {name: 'search_catalog', arguments: {
    meta: {'ucp-agent': {profile: PROFILE}},
    catalog: {query, context: {address_country: 'FR', currency: 'EUR'}, pagination: {limit: 50, ...(cursor && {cursor})}}}}};
  const headers = {'Content-Type': 'application/json', Accept: 'application/json, text/event-stream'};
  if (typeof window === 'undefined') headers['User-Agent'] = 'SoldesSwipe/0.2 (personal sale tracker)';
  const timeout = AbortSignal.timeout(20000);
  const r = await fetch(`https://${host}/api/ucp/mcp`, {method: 'POST', headers, body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout});
  if (!r.ok) throw Error('HTTP ' + r.status);
  const {result} = await r.json();
  const data = result?.structuredContent || JSON.parse(result?.content?.[0]?.text || '{}');
  if (!data.products) throw Error('réponse inattendue');
  return data;
}

// Fiche en direct : description et tailles ; avec selected, prix et stock de cette taille.
export async function details(host, p, selected) {
  const body = {jsonrpc: '2.0', id: 1, method: 'tools/call', params: {name: 'get_product', arguments: {
    meta: {'ucp-agent': {profile: PROFILE}},
    catalog: {id: 'gid://shopify/Product/' + p.id.split(':').pop(), context: {address_country: 'FR', currency: 'EUR'}, ...(selected && {selected: [selected]})}}}};
  const r = await fetch(`https://${host}/api/ucp/mcp`, {method: 'POST', signal: AbortSignal.timeout(10000), body: JSON.stringify(body),
    headers: {'Content-Type': 'application/json', Accept: 'application/json, text/event-stream'}});
  if (!r.ok) throw Error('HTTP ' + r.status);
  const {result} = await r.json();
  const data = result?.structuredContent || JSON.parse(result?.content?.[0]?.text || '{}');
  return data.product || null;
}

// Une file par site, requêtes espacées. S'arrête au premier refus : on n'insiste pas.
export async function collectSite([source, host, options], {pages = 3, queries = QUERIES, brands = BRAND_QUERIES, pause = 1200, signal} = {}) {
  const found = new Map();
  let read = 0;
  try {
    // En veille : une question d'abord, le reste seulement si une promo apparaît.
    // Multimarques : les marques fortes sont demandées par leur nom, sinon elles se noient dans la masse.
    const asks = [...(options.watch ? [['mens sale outlet', 1]] : []), ...queries.map(q => [`mens sale ${q}`, pages]), ...(options.brand ? [] : brands.map(b => [`${b} men sale`, 1]))];
    for (const [n, [text, depth]] of asks.entries()) {
      if (options.watch && n === 1 && !found.size) break;
      let cursor;
      for (let i = 0; i < depth; i++) {
        const data = await search(host, text, cursor, signal);
        read += data.products.length;
        for (const raw of data.products) {
          const p = parse(source, raw, options);
          if (p) found.set(p.id, p);
        }
        await sleep(pause);
        cursor = data.pagination?.cursor;
        if (!data.pagination?.has_next_page || !cursor) break;
      }
    }
  } catch (e) {
    return {source, items: [...found.values()], read, error: e.message || String(e)};
  }
  return {source, items: [...found.values()], read, error: null};
}

// Lance tous les sites, quelques-uns à la fois. onProgress(résultat, nombre terminé).
export async function collectAll(sites, {parallel = 24, onProgress = () => {}, ...options} = {}) {
  const queue = [...sites], results = [];
  const worker = async () => {
    while (queue.length && !options.signal?.aborted) {
      const r = await collectSite(queue.shift(), options);
      results.push(r);
      onProgress(r, results.length);
    }
  };
  await Promise.all(Array.from({length: Math.min(parallel, sites.length)}, worker));
  return results;
}

// Ce qu'on retient des prix : le plus bas, le plus petit prix barré vu (ref), les changements datés (hist).
export function memory(p, b, today) {
  const hist = [...(b?.hist || (b ? [[b.since || b.first_seen || today, b.price]] : []))];
  const before = hist.length ? hist[hist.length - 1][1] : null;
  // Sous 3 %, c'est le taux de change ou un arrondi, pas une promo.
  if (before === null || Math.abs(p.price - before) > .03 * before) hist.push([today, p.price]);
  // Une baisse reste signalée une semaine.
  const [last, prev] = [hist[hist.length - 1], hist[hist.length - 2]];
  const recent = prev && prev[1] > last[1] && Date.parse(today) - Date.parse(last[0]) < 7 * 864e5;
  return {low: Math.min(p.price, b?.low ?? p.price), ref: Math.min(p.old_price, b?.ref ?? b?.old_price ?? p.old_price),
    ...(hist.length > 1 && {hist: hist.slice(-12)}), ...(recent && {drop: prev[1]})};
}

// Reporte date de découverte et prix le plus bas. Un site en panne garde ses articles un jour.
export function merge(old, results, today) {
  const before = new Map(old.map(p => [p.id, p])), out = new Map();
  const yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  const failed = new Set(results.filter(r => r.error).map(r => r.source));
  for (const p of old) if (failed.has(p.source) && (p.seen || '') >= yesterday) out.set(p.id, p);
  for (const p of finish(results.flatMap(r => r.items))) {
    const b = before.get(p.id);
    out.set(p.id, {...p, since: b?.since || b?.first_seen || today, seen: today,
      ...memory(p, b, today)});
  }
  return [...out.values()];
}
