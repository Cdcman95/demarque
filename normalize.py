"""Ramène les produits de toutes les boutiques au même format.

Chaque boutique range genre, marque, type et tailles à sa façon (tags, collections,
titre, taxonomie Shopify), en anglais, français, italien, espagnol ou allemand.
"""
import re

KEEP_FROM = 30  # % de réduction minimum pour garder un article

MEN = {"men", "mens", "man", "homme", "hommes", "uomo", "hombre", "heren", "herren", "unisex"}
WOMEN = {"women", "womens", "woman", "femme", "femmes", "donna", "mujer", "dames", "damen"}
WOMEN_TITLE = r"^W |^(?i:wmns|women)|\b(?i:femme|donna|women'?s)\b"

# L'ordre compte : « sweat shorts » est un short, « shirt jacket » une veste.
GARMENTS = [
    ("Shorts", r"\bshorts\b|bermuda|\bshort$|cargo short|sweat short|maillot de bain|costume da bagno"),
    ("Jeans", r"\bjeans?\b|denim (pant|trouser)|wide leg denim"),
    ("Pantalons", r"trouser|\bpants?\b|pantalon|\bchinos?\b|jogger|jogging|track ?pant|\bhosen?\b|sweatpant"),
    ("Manteaux", r"\bcoat\b|\bcoats\b|manteau|cappotto|parka|trench|overcoat|\bmac\b"),
    ("Vestes", r"jacket|\bvestes?\b|blouson|giacca|giubb|piumino|bomber|puffer|doudoune|anorak|windbreaker"
               r"|blazer|gilet|\bvest\b|\bjacke\b|chaqueta|track top|surchemise|overshirt|varsity|harrington"),
    ("Polos", r"\bpolos?\b"),
    ("Sweats", r"hoodie|hooded|hoody|sweatshirt|\bsweat\b|felpa|crew ?sweat|zip[- ]up|quarter zip|half zip|fleece"),
    ("Mailles", r"knit|sweater|jumper|cardigan|\bpull\b|maglia|maglione|turtleneck|pullover|crewneck wool|\bcrew$"),
    ("T-shirts", r"t-?shirts?\b|\btee\b|\btees\b|tank top|long ?sleeve|maglietta|jersey|débardeur"),
    ("Chemises", r"\bshirts?\b|chemise|camicia|\bcamisa"),
]
# Taxonomie standard de Shopify, utilisée quand le titre ne dit rien.
TAXONOMY = [("aa-1-10", "Vestes"), ("aa-1-12", "Pantalons"), ("aa-1-13-12", "Mailles"), ("aa-1-13-3", "Mailles"),
            ("aa-1-13-13", "Sweats"), ("aa-1-13-14", "Sweats"), ("aa-1-13-6", "Polos"), ("aa-1-13-7", "Chemises"),
            ("aa-1-13-5", "Chemises"), ("aa-1-13-8", "T-shirts"), ("aa-1-14", "Shorts")]
NOT_CLOTHES = (r"\bshoes?\b|sneaker|\bboots?\b|loafer|sandal|\bbags?\b|backpack|\bbeanie\b|\bhat\b|\bscarf\b|\bsocks?\b"
               r"|wallet|gloves|sunglass|\bmug\b|\bcap$|chaussette|chaussure|casquette|bonnet|écharpe|\bsac\b|boxers?\b|underwear")

BRANDS = """1989 Studio|A Bathing Ape|A-Cold-Wall|A.P.C.|about:blank|Acne Studios|adidas|Alexander McQueen|Alpha Industries
Altea|Ami Paris|Amiri|and wander|Arc'teryx|Armani|Arte Antwerp|Aries|Asics|Aspesi|Auralee|Autry|Awake NY|Balenciaga|Balmain|Baracuta
Barbour|Beams Plus|Billionaire Boys Club|Boglioli|Bottega Veneta|Brain Dead|Brioni|Brunello Cucinelli|Burberry|C.P. Company
C2H4|Canada Goose|Carhartt WIP|Carter Young|Casablanca|Champion|Cole Buxton|Columbia|Comme des Garçons|Converse|Corneliani|Daily Paper|Dickies
Diesel|Dime|Dior|Dolce & Gabbana|Dondup|Dries Van Noten|Drumohr|Dsquared2|Edwin|Emporio Armani|Engineered Garments|Entire Studios|Etro
Fear of God|Fendi|Ferragamo|Filson|Folk|FrizmWORKS|Garment Workshop|Givenchy|Goodhood Worldwide|Gramicci|Gucci|Helmut Lang|Herno|Heron Preston
Human Made|ICECREAM|Isabel Marant|Jacob Cohen|Jacquemus|Jil Sander|Jordan|JW Anderson|K-Way|Kappa|KAVU|Kenzo|Klättermusen|Lacoste|Lanvin|Lardini|Lemaire
Levi's|Loewe|Loro Piana|MM6 Maison Margiela|Maison Margiela|Maison Kitsuné|Malo|Manastash|Marni|Martine Rose|Massimo Osti|MASTERMIND WORLD|Mellow Clo
Merely Made|Mitchell & Ness|MKI|Moncler|Moorer|Moschino|Nanamica|Needles|Neighborhood|Neil Barrett|New Balance|Nike|Norse Projects|NN07|Obey|Observe|Off-White|Orslow
Our Legacy|Palm Angels|Palace|Parra|Patagonia|Patta|Paul Smith|Pawa Speed Sports|Pleasures|Polo Ralph Lauren|Pop Trading Company|Portuguese Flannel|POSTAL|Prada|Puma|PT Torino
Purple Mountain Observatory|Rains|Randy's Garments|Represent|Rhude|Rick Owens|Roa|Salomon|Saint Laurent|Sacai|Samsøe Samsøe|Second Layer|Séfr|Service Works|Snow Peak
Stan Ray|Stone Island|Story mfg.|Stüssy|Tagliatore|Ten C|The North Face|thisisneverthat|Timberland|Tom Ford|Tommy Jeans|Umbro|Undercover|Universal Works|Valentino
Vans|Versace|Vetements|Wasted Paris|Wax London|Won Hundred|Woolrich|WTAPS|Wrangler|Y-3|Zegna""".replace("\n", "|").split("|")

LETTERS = {"XSMALL": "XS", "EXTRASMALL": "XS", "SMALL": "S", "MEDIUM": "M", "LARGE": "L", "XLARGE": "XL",
           "EXTRALARGE": "XL", "TG": "XL", "XXLARGE": "XXL", "EXTRAEXTRALARGE": "XXL", "2XL": "XXL", "2XLARGE": "XXL"}
ALPHA = r"XXS|XS|S|M|L|XL|XXL"
ITALIAN = {44: "XS", 46: "S", 48: "M", 50: "L", 52: "XL", 54: "XXL"}
WAIST = ((27, "XS"), (30, "S"), (33, "M"), (36, "L"), (38, "XL"))
COLLAR = ((36, "XS"), (38, "S"), (40, "M"), (42, "L"), (43, "XL"))   # chemises, tour de cou
CHEST = ((35, "XS"), (37, "S"), (39, "M"), (41, "L"), (43, "XL"))    # vestes, tour de poitrine US/UK


def _words(texts):
    return set(re.findall(r"[^\W\d_]+", " ".join(texts).lower().replace("'", "").replace("’", "")))


def _plain(text):
    return re.sub(r"[^a-z0-9]+", " ", text.lower().replace("é", "e").replace("ü", "u").replace("ä", "a")).strip()


BRAND_KEYS = sorted(((_plain(b), b) for b in BRANDS), key=lambda kb: -len(kb[0]))


def normalize_size(label, category=""):
    """Renvoie la liste des tailles S, M, L... correspondant à une étiquette."""
    s = re.sub(r"[\s\-.\"]", "", label.upper().split("|")[-1])
    s = re.sub(r"^SIZE", "", s)
    s = LETTERS.get(s, s)
    s = re.sub(r"INCH(WAIST|LEG)?", "", s)             # « 32 inch waist x 32 inch leg »
    s = re.sub(r"^(\d{2})X\d{2}$", r"\1", s)           # « 32x34 » : seul le tour de taille compte
    s = re.sub(rf"^\d\(({ALPHA})\)$", r"\1", s)        # « 3 (M) »
    s = re.sub(r"^([A-Z]+)\(\d\)$", r"\1", s)          # « M (3) »
    s = LETTERS.get(s, s)
    if re.fullmatch(rf"({ALPHA})/({ALPHA})", s):       # « M/L » va aux deux
        return s.split("/")
    number = re.fullmatch(r"(?:IT|W|EU)?(\d{2})(?:IT|W|L\d{2})?", s)
    if number:
        n = int(number[1])
        if n in ITALIAN:
            return [ITALIAN[n]]
        scale = WAIST if category in ("Jeans", "Pantalons", "Shorts") else COLLAR if category == "Chemises" else CHEST
        for top, letter in scale:
            if 26 <= n <= top:
                return [letter]
    return [s]


def is_menswear(tags, collections, men_only):
    """Les tags priment : les collections mélangent souvent les deux genres."""
    for words in (_words(tags), _words(c["handle"].replace("-", " ") + " " + c["title"] for c in collections)):
        if words & MEN:
            return True
        if words & WOMEN:
            return False
    return men_only


def find_category(title, taxonomy, tags, collections):
    t = title.lower()
    for name, pattern in GARMENTS:
        if re.search(pattern, t):
            return name
    if re.search(NOT_CLOTHES, t) or (taxonomy and not taxonomy.startswith("aa-1")):
        return None
    for prefix, name in TAXONOMY:
        if taxonomy == prefix or taxonomy.startswith(prefix + "-"):
            return name
    votes = {}
    for text in [*tags, *(c["handle"].replace("-", " ") for c in collections)]:
        for name, pattern in GARMENTS:
            if len(text) < 50 and re.search(pattern, text.lower()):
                votes[name] = votes.get(name, 0) + 1
                break
    return max(votes, key=votes.get) if votes else None


def find_brand(title, tags, collections, first_word=False):
    for tag in tags:
        m = re.match(r"(?:filter-)?brand(?:::|:|_)\s*(.+)$", tag, re.I)
        if m:
            key = _plain(m[1])
            return next((b for k, b in BRAND_KEYS if k == key), m[1].strip())
    if title.startswith("END"):
        return "END."
    padded = f" {_plain(title)} "
    for key, brand in BRAND_KEYS:
        if padded.startswith(f" {key} "):
            return brand
    labels = {_plain(t) for t in tags} | {_plain(c["title"]) for c in collections}
    for key, brand in BRAND_KEYS:
        if key in labels:
            return brand
    # Une collection « herno » jumelée à « herno-men », « herno-for-men » ou « uomo-herno ».
    handles = {c["handle"]: c["title"] for c in collections}
    for h in handles:
        m = re.fullmatch(r"vetements-homme-(.+)", h)  # The Double F
        if m:
            key = m[1].replace("-", " ")
            return next((b for k, b in BRAND_KEYS if k == key), key.title())
    for h, name in handles.items():
        if {f"{h}-men", f"{h}-man", f"{h}-for-men", f"uomo-{h}", f"homme-{h}"} & set(handles) \
                and not re.search(r"cloth|sale|new|vetement|outlet|jacket|shirt|coat|all", h):
            return name
    for key, brand in BRAND_KEYS:
        if len(key) > 3 and f" {key} " in padded:
            return brand
    return title.split()[0] if first_word else ""


def parse(source, p, men_only=False, brand=None, first_word=False):
    """Convertit un produit ; None si ce n'est pas un vêtement homme en promo et en stock."""
    tags, collections, media = p.get("tags") or [], p.get("collections") or [], p.get("media") or []
    # Sans lien, l'article n'est plus en ligne sur la boutique.
    if not media or not p.get("url") or not is_menswear(tags, collections, men_only):
        return None
    # Glamood préfixe par un code couleur, Slam Jam et Percival par « Men's ».
    title = re.sub(r"^(\d{3,4}~|Men['’]s )", "", p["title"]).strip()
    # Pièces femme mal étiquetées : « W Duck Cargo Skirt », « Arctic Jacket Femme ».
    if re.search(WOMEN_TITLE, title):
        return None
    taxonomy = next((c["value"].rsplit("/", 1)[-1] for c in p.get("categories") or []
                     if "/aa-" in c["value"]), "")
    category = find_category(title, taxonomy, tags, collections)
    if not category:
        return None

    offers = []
    for v in p["variants"]:
        price, old = v["price"]["amount"], (v.get("list_price") or {}).get("amount") or 0
        if v["price"]["currency"] == "EUR" and v["availability"]["available"] and 0 < price < old:
            size = next((o["label"] for o in v.get("options", [])
                         if re.search("size|taille|taglia", o["name"], re.I)), v["title"])
            offers.append((price, old, normalize_size(size, category)))
    if not offers:
        return None
    price, old, _ = min(offers)
    discount = round(100 * (1 - price / old))
    if discount < KEEP_FROM:
        return None

    brand = brand or find_brand(title, tags, collections, first_word)
    if brand and title.lower().startswith(brand.lower() + " "):
        title = title[len(brand):].strip()
    image = media[0]["url"]
    if "cdn.shopify.com" in image or "/cdn/shop/" in image:
        image += ("&" if "?" in image else "?") + "width=900"
    return {"id": f"{source}:{p['id'].rsplit('/', 1)[-1]}", "source": source, "url": p["url"], "title": title,
            "brand": brand, "category": category, "image": image, "price": price / 100, "old_price": old / 100,
            "discount": discount, "sizes": list(dict.fromkeys(s for pr, _, ss in offers if pr == price for s in ss))}
