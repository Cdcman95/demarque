# Démarque

Les grosses promos mode homme, à swiper, triées selon tes goûts.

**L'app : https://cdcman95.github.io/demarque/**

## Comment ça marche

- `robot/` tourne sur GitHub Actions deux fois par jour. Il interroge le catalogue officiel de 124 boutiques, analyse les photos nouvelles avec un réseau de neurones spécialisé mode ([Marqo-FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP), Apache 2.0) et publie l'app.
- `web/` est l'app : de simples fichiers, sans serveur ni base de données. Les swipes, les réglages et le modèle de goût restent sur l'appareil.
- Le bouton de mise à jour interroge les boutiques directement depuis le téléphone, sans passer par le robot.

| Fichier | Rôle |
| --- | --- |
| `web/sites.js` | la liste des boutiques ; une ligne suffit pour en ajouter une |
| `web/catalog.js` | collecte, tailles, marques, catégories, historique des prix |
| `web/deals.js` | prix habituel, prix barrés gonflés, top du jour, articles similaires |
| `web/taste.js` | apprentissage des goûts |
| `web/app.js` | l'interface |
| `web/tests.js` | les tests, lancés avant chaque collecte |
| `robot/status.json` | bilan de la dernière collecte, boutique par boutique |

## Lancer une collecte à la main

Onglet **Actions** → **Soldes du jour** → **Run workflow**.

## Avant d'ouvrir au public

- Vérifier les conditions d'utilisation des boutiques.
- Remplacer dans `web/catalog.js` le profil d'exemple de Shopify (`PROFILE`) par le nôtre.
