"""Tests hors ligne. Lancer : python -m unittest"""
import unittest

from collect import merge
from normalize import find_brand, find_category, normalize_size, parse


def variant(size, stock=True, price=5000, old=10000, currency="EUR"):
    return {"title": size, "price": {"amount": price, "currency": currency}, "list_price": {"amount": old},
            "availability": {"available": stock}, "options": [{"name": "Size", "label": size}]}


def raw(**kw):
    return {"id": "gid://shopify/Product/1", "title": "Diesel Zip Cardigan", "url": "https://x/p",
            "variants": [variant("Medium"), variant("Large", stock=False)],
            "media": [{"url": "https://cdn.shopify.com/i.jpg?v=1"}], "tags": ["gender:Mens"], "collections": [], **kw}


def cols(*handles):
    return [{"handle": h, "title": h.replace("-", " ").title()} for h in handles]


class Normalize(unittest.TestCase):
    def test_sizes(self):
        cases = [("Medium", "", ["M"]), ("X-Large", "", ["XL"]), ("Extra Extra Large", "", ["XXL"]), ("Xl", "", ["XL"]),
                 ("50 IT", "Vestes", ["L"]), ("IT48 | M", "Vestes", ["M"]), ("M (3)", "", ["M"]), ("Size 4 (L)", "", ["L"]),
                 ("M/L", "", ["M", "L"]), ("TG", "", ["XL"]), ('32"', "Jeans", ["M"]), ("34x32", "Pantalons", ["L"]),
                 ("30 inch waist x 32 inch leg", "Jeans", ["S"]), ("38", "Vestes", ["M"]), ("40", "Chemises", ["M"]),
                 ("One Size", "", ["ONESIZE"])]
        for label, category, want in cases:
            self.assertEqual(normalize_size(label, category), want, label)

    def test_categories(self):
        for title, want in {"Cotton Sweat Shorts": "Shorts", "Twill Shirt Jacket": "Vestes", "Zip Hoodie": "Sweats",
                            "Polo à manches courtes": "Polos", "Giubbino Herno": "Vestes", "Short-Sleeved Shirt": "Chemises",
                            "Wool Sweater": "Mailles", "Leather Sneaker": None, "Logo T-Shirt": "T-shirts"}.items():
            self.assertEqual(find_category(title, "", [], []), want, title)
        self.assertEqual(find_category("OG Detroit", "aa-1-10-2", [], []), "Vestes")
        self.assertIsNone(find_category("Mondo Suede", "aa-8-8", [], []))

    def test_brands(self):
        self.assertEqual(find_brand("Edmore Jacket", ["brand_Carhartt WIP", "brand-cluster_X"], []), "Carhartt WIP")
        self.assertEqual(find_brand("Rain Jacket", [], cols("clothing", "the-north-face")), "The North Face")
        self.assertEqual(find_brand("Wool Knit", [], cols("malo-x", "malo-x-men")), "Malo X")
        self.assertEqual(find_brand("Veste", [], cols("vetements-homme-fear-of-god")), "Fear of God")
        self.assertEqual(find_brand("END. x Diesel Pant", [], []), "END.")
        self.assertEqual(find_brand("Karma8a Tee", [], [], first_word=True), "Karma8a")

    def test_parse(self):
        p = parse("END.", raw())
        self.assertEqual((p["brand"], p["title"], p["category"], p["sizes"], p["price"], p["discount"]),
                         ("Diesel", "Zip Cardigan", "Mailles", ["M"], 50, 50))
        self.assertEqual(parse("X", raw(variants=[variant("M", price=26500, old=52900)]))["discount"], 50)

    def test_rejects(self):
        self.assertIsNone(parse("X", raw(tags=["gender:Womens"])))
        self.assertIsNone(parse("X", raw(tags=["Women"], collections=cols("men"))))  # les tags priment
        self.assertIsNone(parse("X", raw(tags=[])))
        self.assertIsNotNone(parse("X", raw(tags=[]), men_only=True))
        self.assertIsNone(parse("X", raw(title="W Duck Cargo Pant")))
        self.assertIsNone(parse("X", raw(title="Arctic Jacket Blue Femme")))
        self.assertIsNone(parse("X", raw(url=None)))
        self.assertIsNone(parse("X", raw(variants=[variant("M", currency="USD")])))
        self.assertIsNone(parse("X", raw(variants=[variant("M", stock=False)])))
        self.assertIsNone(parse("X", raw(variants=[variant("M", old=5500)])))


class Merge(unittest.TestCase):
    def test_history_and_outage(self):
        def item(id_, source, price):
            return {id_: {"id": id_, "source": source, "price": price}}
        day1 = merge({}, item("a", "A", 50) | item("b", "B", 80) | item("c", "A", 10), set(), "2026-12-24")
        # Le lendemain : a baisse, c disparaît, B est en panne.
        day2 = merge(day1, item("a", "A", 40), {"B"}, "2026-12-25")
        self.assertEqual(set(day2), {"a", "b"})
        self.assertEqual(day2["a"]["history"], [["2026-12-24", 50], ["2026-12-25", 40]])
        self.assertEqual((day2["a"]["first_seen"], day2["a"]["last_seen"]), ("2026-12-24", "2026-12-25"))
        # Toujours en panne le surlendemain : ses articles sont trop vieux.
        self.assertEqual(set(merge(day2, item("a", "A", 40), {"B"}, "2026-12-26")), {"a"})


if __name__ == "__main__":
    unittest.main()
