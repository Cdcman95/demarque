// Ce qu'on sait des marques : leur univers et leur niveau.
// Niveau 3 : marque forte. 2 : soignée. 1 : basique. 0 : jamais proposée.
export const WORLDS = {street: 'Streetwear', tech: 'Technique', japon: 'Japon', luxe: 'Luxe', skate: 'Skate', work: 'Workwear', chic: 'Casual chic', sport: 'Sport'};

const LIST = {
  street: {
    3: `A Bathing Ape|Stüssy|Supreme|Off-White|Palm Angels|Amiri|Rhude|Represent|Cole Buxton|Casablanca|Fear of God|Fear of God Essentials|Gallery Dept.|Aimé Leon Dore|Kith|Corteiz|Trapstar|Sp5der|Billionaire Boys Club|ICECREAM|Awake NY|Denim Tears|Aries|Martine Rose|Brain Dead|Cav Empt|Patta|A-Cold-Wall|MISBHV|032C|44 Label Group|ERL|Rassvet|Nocta|Vetements|Heron Preston|Ambush|Entire Studios|Kidsuper|Advisory Board Crystals|Online Ceramics|Willy Chavarria|Who Decides War|3.Paradis|Ksubi|Madhappy|Hellstar|Eric Emanuel|Alexander Wang`,
    2: `Daily Paper|Arte Antwerp|Drôle de Monsieur|Pleasures|Market|Chinatown Market|The Hundreds|Honor The Gift|Purple Brand|Filling Pieces|GCDS|1989 Studio|Cold Culture|Nude Project|Scuffers|Avnier|Wasted Paris|Walk In Paris|Marcelo Burlon|Barrow|Family First|Family First Milano|Ih Nom Uh Nit|Vision Of Super|Slam Jam|Carrots|Sporty & Rich|Museum of Peace & Quiet|No Problemo|Metalwood|XLarge|Liberaiders|thisisneverthat|Lourdes New York|Chito|Bryan Jimenez|MSFTSrep|Public Possession|Heresy|Sams-E-Sams-E|Mister Green|Perks and Mini (P.A.M.)|Perks And Mini|P.A.M.|Fuct|aNYthing|Undefeated|Goodhood Worldwide|mnml|Jaded London|Edmmond Studios|Flâneur|Palmes|Stockholm Surfboard Club|BoTT|LC23|Danilo Paura|Numeri 123456789|Darkpark|MKI|END.|Obey`,
  },
  tech: {
    3: `Stone Island|C.P. Company|Arc'teryx|Moncler|Canada Goose|ROA|Salomon|and wander|Massimo Osti|Ten C|GR10K|Goldwin|66 North|Klättermusen|Moose Knuckles|Mackage|Parajumpers|RANRA|Hiking Patrol|Objects IV Life|Nike ACG|Post Archive Faction (Paf)|Post Archive Faction|Maharishi|Griffin|Christopher Raeburn|San San Gear`,
    2: `The North Face|Patagonia|Napapijri|Snow Peak|Gramicci|Purple Mountain Observatory|Houdini|Herno|K-Way|Tatras|Pyrenex|Nobis|Woolrich|Belstaff|Barbour|Laminar|Peuterey|Colmar|Cayl|Mountain Research|Manastash|Penfield|Rains|Helly Hansen|Oakley|Columbia|JOTT|Dedicated|Finisterre|Berghaus|Montbell|Fusalp`,
  },
  japon: {
    3: `Neighborhood|WTAPS|Human Made|Undercover|Comme des Garçons|Junya Watanabe|Junya Watanabe MAN|Yohji Yamamoto|Y-3|Sacai|Issey Miyake|Homme Plissé Issey Miyake|Visvim|Kapital|Needles|South2 West8|White Mountaineering|MASTERMIND WORLD|Wacko Maria|F.C. Real Bristol|Sophnet|Uniform Experiment|Engineered Garments|Auralee|Kolor|CLOT|Number (N)ine|Doublet|Sasquatchfabrix|Bedwin|TDR`,
    2: `Beams Plus|Beams|Nanamica|F/CE|Edwin|FrizmWORKS|Daiwa Pier39|Porter Yoshida|Toga Virilis|Haversack|Descente|Mizuno|Evisu|Andersson Bell|Amomento|Wooyoungmi|Poliquant|Pawa Speed Sports`,
  },
  luxe: {
    3: `Rick Owens|Maison Margiela|MM6 Maison Margiela|Balenciaga|Givenchy|Gucci|Prada|Dior|Fendi|Saint Laurent|Burberry|Bottega Veneta|Loewe|Jacquemus|Marni|Acne Studios|Our Legacy|Dries Van Noten|Raf Simons|Jil Sander|Lanvin|Alexander McQueen|McQ|Valentino|Versace|Helmut Lang|OAMC|Wales Bonner|Kiko Kostadinov|Magliano|JW Anderson|Ann Demeulemeester|Thom Browne|Diesel|Balmain|Y/Project|Courrèges|Vivienne Westwood|Simone Rocha|Bode|Botter|Random Identities|Song For The Mute|Lemaire|Namacheko|Second Layer|Sunnei|Hodakova`,
    2: `Dolce & Gabbana|Dsquared2|Kenzo|MSGM|Moschino|Neil Barrett|Etro|Tom Ford|Ferragamo|Zegna|Brunello Cucinelli|Kiton|Moorer|Golden Goose|Ami Paris|A.P.C.|Isabel Marant|Études|Séfr|about:blank|Cmmn Swdn|Berner Kuhl|Henrik Vibskov|Viktor & Rolf|Roberto Cavalli|Laneus|Rier|Mastercraft Union|Jacob Cohen|Emporio Armani|Giorgio Armani|Loro Piana|Low Brand|_j.L-A.L_|Jean-Luc A. Lavelle|J Eongl I|4sdesigns|Han Kjøbenhavn|Paul Smith|Autry|Premiata|Philipp Plein|Iceberg|John Richmond`,
  },
  skate: {
    3: `Palace|Dime|Fucking Awesome|Bronze 56K|Noah|Bye Jeremy`,
    2: `Polar Skate Co.|HUF|Butter Goods|Passport|Pop Trading Company|Yardsale|Quasi|Helas|Parra|Thrasher|RIPNDIP|Santa Cruz|Former|Cash Only|Poetic Collective|Element|Independent|Vans|New Amsterdam Surf Association|Hockey|Alltimers|Akomplice|Welcome|Dark Seas|Volcom|Cleptomanicx`,
  },
  work: {
    3: `Carhartt WIP|Nigel Cabourn|Story mfg.|Service Works`,
    2: `Dickies|Stan Ray|Universal Works|Alpha Industries|Avirex|Filson|Levi's|Nudie Jeans|Garbstore|Denham|Orslow|Randy's Garments|Schott|Deus Ex Machina|Wrangler|Lee|Barena Venezia|YMC|YMC You Must Create|Pilgrim Surf + Supply|Rowing Blazers|Albam|Folk|Battenwear|Red Wing|Lois|Gander|Merely Made|Mellow Clo|Wax London|Portuguese Flannel|Kestin|Brixton`,
  },
  chic: {
    3: `Polo Ralph Lauren|Studio Nicholson|Officine Générale`,
    2: `BonneGueule|Oliver Spencer|Percival|Norse Projects|Wood Wood|NN07|Les Deux|Samsøe Samsøe|Forét|Soulland|Maison Kitsuné|Harmony|Drapeau Noir|Sunflower|Hope|Libertine-Libertine|Orlebar Brown|Tagliatore|Lardini|Altea|Aspesi|Incotex|PT Torino|Briglia 1949|Roberto Collina|Drumohr|Malo|Fedeli|Eleventy|Corneliani|Dondup|Department 5|Fay|Circolo 1901|Zanone|Transit|Costumein|Margaret Howell|Private White V.C.|Baracuta|Fred Perry|Lacoste|Hugo Boss|Closed|Won Hundred|Howlin'|Ron Dorff|HEVO|Majestic Filatures|Gant|Calvin Klein|Aquascutum|Chevignon|Peregrine|Massimo Alba|OLAF`,
    1: `Scotch & Soda|Tommy Hilfiger|Tommy Jeans|KnowledgeCotton Apparel|Pompeii|Makia|Lyle & Scott|Sundek|MC2 Saint Barth|BARBA|Rrd|Armani Exchange|Outerknown|J.Lindeberg`,
  },
  sport: {
    3: `Jordan`,
    2: `Nike|adidas|New Balance|Asics|Mitchell & Ness|Over The Pitch|New Era|Hoka|On`,
    1: `Puma|Reebok|Umbro|Champion|Under Armour|Converse|Sergio Tacchini|Picture Organic|Timberland|Parlez|Ellesse|Kappa`,
  },
};
// Basiques, marques maison des boutiques et labels sans intérêt pour cette app.
const NEVER = `Rules|TITUS|Feature|Luke 1977|Gym King|Admiral|Religion|Vicomte A.|Peaceful Hooligan|Hoodrich|Devred|IZAC|Serge Blanco|Australian|La Martina|Savile Row Company|Teddy Smith|Passenger|Farah|Merc|Distretto12|Pretty Green|Home Grown|Baskèts|Flea-T|NON|TSG|Footdistrict|Urban Industry|Overkill|Red Bull|Bad Bunny x adidas|Home Party|Starcow|Asphaltgold|Nugnes 1920|Al Duca d'Aosta|Franzese Collection|Amaranto|Cali|Reell|Cultura|Homeboy|Beefbar X Alberto Bresci|Kings Will Dream|Crosshatch|Dolly Noire|Jack & Jones|Slam City Skates|Lorenz`;

const INFO = new Map();
for (const [world, tiers] of Object.entries(LIST)) for (const [tier, names] of Object.entries(tiers)) for (const n of names.split('|')) INFO.set(n, {world, tier: +tier});
for (const n of NEVER.split('|')) INFO.set(n, {world: null, tier: 0});

// Marque inconnue : le prix d'origine dit si la pièce est soignée.
const CAREFUL = {'T-shirts': 75, Polos: 95, Chemises: 125, Sweats: 125, Mailles: 160, Pantalons: 140, Jeans: 140, Shorts: 95, Vestes: 210, Manteaux: 300};
export const tierOf = p => INFO.get(p.brand)?.tier ?? (p.old_price >= (CAREFUL[p.category] ?? 150) ? 2 : 1);
export const worldOf = p => INFO.get(p.brand)?.world ?? null;
export const isStrong = brand => INFO.get(brand)?.tier === 3;
export const isKnown = brand => INFO.has(brand);
// De 0 à 1, pour le classement.
export const prestige = p => [0, .2, INFO.has(p.brand) ? .6 : .4, 1][tierOf(p)];

export const LEVELS = {fortes: ['Marques fortes', 3], soigne: ['Soigné', 2], tout: ['Tout', 1]};
// Proposées à l'accueil, dans cet ordre.
export const STARTERS = ['Stone Island', 'C.P. Company', 'A Bathing Ape', 'Stüssy', 'Represent', 'Off-White', 'Moncler', 'Amiri', 'Carhartt WIP', 'Casablanca', 'Palm Angels', 'Fear of God Essentials',
  'Arc\'teryx', 'Rick Owens', 'Rhude', 'Billionaire Boys Club', 'Neighborhood', 'Human Made', 'Maison Margiela', 'Aries', 'A-Cold-Wall', 'Cole Buxton', 'Patta', 'Dime', 'Salomon', 'Jacquemus', 'Our Legacy', 'ROA'];
// Demandées une par une aux boutiques multimarques : une simple recherche « vestes en solde » les rate.
export const BRAND_QUERIES = ['stone island', 'c.p. company', 'a bathing ape bape', 'stussy', 'moncler', 'off-white palm angels', 'amiri rhude', 'rick owens', 'represent cole buxton', 'arc\'teryx salomon',
  'neighborhood human made', 'casablanca jacquemus', 'maison margiela balenciaga', 'fear of god essentials', 'aries brain dead', 'carhartt wip', 'our legacy acne studios'];
