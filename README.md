# Démarque

Les soldes homme de 24 boutiques, à swiper. Aucun serveur ni PC allumé : chaque matin,
GitHub Actions collecte les promos et publie l'app sur GitHub Pages.
Tes swipes et ton modèle de goût restent sur ton téléphone.

## Mise en ligne (une seule fois)
1. Crée un dépôt **public** sur GitHub (Pages gratuit l'exige) et envoie-y ces fichiers,
   y compris le dossier `.github`.
2. Dans le dépôt : Settings → Pages → Source : **GitHub Actions**.
3. Onglet Actions → « Soldes du jour » → **Run workflow**.
4. Ouvre l'adresse affichée sur ton téléphone, puis « Ajouter à l'écran d'accueil ».

## En local
- `python collect.py` : collecte les soldes
- `python -m http.server 8765 --bind 127.0.0.1 -d web` : ouvre l'app sur http://localhost:8765
- `python -m unittest` : lance les tests

| Fichier | Rôle |
|---|---|
| `collect.py` | liste des boutiques, collecte via l'interface catalogue officielle (UCP) de Shopify |
| `normalize.py` | genre, marque, type, tailles : un format commun à toutes les boutiques |
| `web/` | l'app ; `taste.js` est le modèle de goût, `products.json` les articles du jour |
| `.github/workflows/daily.yml` | le robot quotidien |

Pour ajouter une boutique Shopify : une ligne dans `SITES`, dans `collect.py`.

## Limites connues
- Les tailles chiffrées sont converties approximativement (48 italien = M, taille 32 = M).
- Le modèle ne voit pas encore les photos.
- Boutiques britanniques (END., Goodhood, Urban Industry, Folk, Percival, Universal Works) :
  vérifier livraison et droits de douane avant de commander.
- Avant d'ouvrir au public : vérifier les conditions de chaque boutique et remplacer `PROFILE`
  (dans `collect.py`), qui est le profil d'exemple de la doc Shopify.
