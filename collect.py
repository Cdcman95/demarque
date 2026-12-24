"""Collecte quotidienne des soldes homme. Lancer : python collect.py

Interroge l'interface catalogue officielle des boutiques Shopify (UCP) et écrit
web/products.json, que l'app lit directement. Une file par site, requêtes espacées.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

from normalize import parse

OUT = Path(__file__).parent / "web" / "products.json"
# Profil d'exemple de la doc Shopify. À remplacer par le nôtre avant toute ouverture au public.
PROFILE = "https://shopify.dev/ucp/agent-profiles/2026-04-08/valid-with-capabilities.json"
PAUSE = 1.5  # secondes entre deux requêtes vers un même site
CATEGORIES = ["jackets", "coats", "knitwear", "hoodies sweatshirts", "t-shirts",
              "shirts", "polo", "trousers", "jeans", "shorts"]

# men_only : boutique homme qui n'indique pas le genre. brand : boutique d'une seule marque.
SITES = {
    "END.": ("www.endclothing.com", {"first_word": True}),
    "Glamood": ("www.glamood.com", {}),
    "Slam Jam": ("www.slamjam.com", {}),
    "The Double F": ("www.thedoublef.com", {}),
    "Goodhood": ("goodhoodstore.com", {}),
    "Overkill": ("www.overkillshop.com", {}),
    "Sneakersnstuff": ("www.sneakersnstuff.com", {}),
    "Asphaltgold": ("www.asphaltgold.com", {}),
    "Starcow": ("www.starcowparis.com", {}),
    "Caliroots": ("www.caliroots.com", {}),
    "Michele Franzese": ("www.michelefranzesemoda.com", {}),
    "Dope Factory": ("www.dope-factory.com", {}),
    "Suit Negozi": ("www.suitnegozi.com", {}),
    "Jofré": ("www.jofre.eu", {}),
    "Julian Fashion": ("www.julian-fashion.com", {}),
    "Nugnes 1920": ("www.nugnes1920.com", {}),
    "Italist": ("www.italist.com", {}),
    "Urban Industry": ("www.urbanindustry.co.uk", {"men_only": True}),
    "BonneGueule": ("www.bonnegueule.fr", {"men_only": True, "brand": "BonneGueule"}),
    "Daily Paper": ("www.dailypaperclothing.com", {"brand": "Daily Paper"}),
    "Folk": ("www.folkclothing.com", {"brand": "Folk"}),
    "Percival": ("percivalclo.com", {"men_only": True, "brand": "Percival"}),
    "Universal Works": ("www.universalworks.co.uk", {"men_only": True, "brand": "Universal Works"}),
    "Filling Pieces": ("www.fillingpieces.com", {"brand": "Filling Pieces"}),
}


def search(host, query, cursor=None):
    page = {"limit": 50, **({"cursor": cursor} if cursor else {})}
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {
        "name": "search_catalog", "arguments": {
            "meta": {"ucp-agent": {"profile": PROFILE}},
            "catalog": {"query": query, "pagination": page,
                        "context": {"address_country": "FR", "currency": "EUR"}}}}}
    req = urllib.request.Request(
        f"https://{host}/api/ucp/mcp", json.dumps(body).encode(),
        {"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
         "User-Agent": "SoldesSwipe/0.1 (personal sale tracker)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        answer = json.load(r)
    if "result" not in answer:
        raise ValueError(f"réponse inattendue : {str(answer)[:200]}")
    result = answer["result"]
    data = result.get("structuredContent") or json.loads(result["content"][0]["text"])
    if "products" not in data:
        raise ValueError(f"réponse inattendue : {str(data)[:200]}")
    return data


def collect_site(source, pages):
    """Renvoie (produits, nombre d'articles lus, erreur éventuelle)."""
    host, options = SITES[source]
    found, read = {}, 0
    for category in CATEGORIES:
        cursor = None
        for _ in range(pages):
            try:
                data = search(host, f"mens sale {category}", cursor)
            except urllib.error.HTTPError as e:
                # Limite atteinte ou refus : on n'insiste pas, on garde ce qu'on a.
                return found, read, f"HTTP {e.code}"
            except (OSError, ValueError) as e:
                return found, read, str(e)
            read += len(data["products"])
            for raw in data["products"]:
                p = parse(source, raw, **options)
                if p:
                    found[p["id"]] = p
            time.sleep(PAUSE)
            pagination = data.get("pagination") or {}
            cursor = pagination.get("cursor")
            if not pagination.get("has_next_page") or not cursor:
                break
    return found, read, None


def merge(old, found, failed_sources, today):
    """Reporte la date de découverte et l'historique des prix de la veille."""
    out = {}
    yesterday = (date.fromisoformat(today) - timedelta(days=1)).isoformat()
    for id_, p in old.items():
        # Site en panne : on garde ses articles un jour de plus.
        if p["source"] in failed_sources and p["last_seen"] >= yesterday:
            out[id_] = p
    for id_, p in found.items():
        before = old.get(id_)
        history = list(before["history"]) if before else []
        if not history or history[-1][1] != p["price"]:
            history.append([today, p["price"]])
        out[id_] = {**p, "first_seen": before["first_seen"] if before else today,
                    "last_seen": today, "history": history[-30:]}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", type=int, default=3, help="pages par catégorie (50 articles)")
    a = ap.parse_args()
    today = date.today().isoformat()
    old = {p["id"]: p for p in json.loads(OUT.read_text("utf-8"))["products"]} if OUT.exists() else {}
    found, failed = {}, set()
    with ThreadPoolExecutor(len(SITES)) as pool:
        jobs = {s: pool.submit(collect_site, s, a.pages) for s in SITES}
        for source, job in jobs.items():
            items, read, error = job.result()
            found |= items
            if error:
                failed.add(source)
            big = sum(p["discount"] >= 50 for p in items.values())
            print(f"{source:18} {read:5} lus {len(items):5} gardés {big:5} à -50 %"
                  + (f"   interrompu : {error}" if error else ""), flush=True)
    if not found:
        print("Rien récupéré : l'ancien fichier est conservé.")
        return 1
    products = list(merge(old, found, failed, today).values())
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"date": today, "products": products}, ensure_ascii=False,
                              separators=(",", ":")), "utf-8")
    print(f"Total : {len(products)} articles, {OUT.stat().st_size // 1024} Ko")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
