# Démarque

Streetwear et créateurs en grosse promo, à swiper, triés selon tes goûts.

**L'app : https://cdcman95.github.io/demarque/**

## Comment ça marche

- `robot/` tourne sur GitHub Actions environ deux fois par jour. Il interroge le catalogue officiel d'une centaine de boutiques, en surveille une trentaine d'autres jusqu'à leurs soldes, analyse les photos nouvelles avec un réseau de neurones spécialisé mode ([Marqo-FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP), Apache 2.0) et publie l'app.
- `web/` est l'app : de simples fichiers, sans serveur ni base de données. Les swipes, les réglages et le modèle de goût restent sur l'appareil.
- Le bouton de mise à jour interroge les boutiques directement depuis le téléphone, sans passer par le robot.

| Fichier | Rôle |
| --- | --- |
| `web/sites.js` | la liste des boutiques ; une ligne suffit pour en ajouter une |
| `web/brands.js` | univers et niveau des marques, marques demandées par leur nom |
| `web/fits.js` | composition des tenues |
| `web/mine.js` | tes critères, l'intérêt d'une pièce pour toi, le récap du soir |
| `web/sw.js`, `web/push.js` | la notification du soir, préparée sur l'appareil |
| `web/catalog.js` | collecte, tailles, marques, catégories, historique des prix |
| `web/deals.js` | prix habituel, prix barrés gonflés, conseil d'achat, articles similaires |
| `web/taste.js` | apprentissage des goûts |
| `web/shipping.js` | prix livré : port relevé dans le panier des boutiques, douane et TVA |
| `web/app.js` | l'interface |
| `web/tests.js` | les tests, lancés avant chaque collecte |
| `robot/status.json` | bilan de la dernière collecte, boutique par boutique |

## Réveil automatique

GitHub déclenche ses tâches planifiées en retard, parfois pas du tout. `relais.yml` prend le relais : il patiente une heure grâce au minuteur de l'environnement `relais` (Settings → Environments, 60 minutes), lance une collecte si les prix ont plus de 9 heures, puis passe la main au suivant.

## Lancer une collecte à la main

Onglet **Actions** → **Soldes du jour** → **Run workflow**.

## Avant d'ouvrir au public

- Vérifier les conditions d'utilisation des boutiques.
- Remplacer dans `web/catalog.js` le profil d'exemple de Shopify (`PROFILE`) par le nôtre.
