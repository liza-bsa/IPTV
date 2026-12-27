# Télé Libre — interface IPTV

Interface web type « bouquet TV » qui affiche des chaînes gratuites sous forme de grille,
avec un lecteur intégré (HLS.js). La liste de chaînes est chargée en direct depuis la
playlist publique **iptv-org/iptv** (licence CC0), filtrée sur la France.

## Fichiers
- `index.html` — structure de la page
- `style.css` — habillage visuel
- `app.js` — récupération/parsing de la playlist M3U, grille, lecteur

## Mettre ça dans ton dépôt `liza-bsa/IPTV`

```bash
git clone https://github.com/liza-bsa/IPTV.git
cd IPTV
# copie les 3 fichiers (index.html, style.css, app.js) à la racine du dépôt
git add .
git commit -m "Ajout de l'interface TV"
git push
```

## Activer GitHub Pages
1. Sur GitHub, va dans **Settings → Pages** du dépôt.
2. Dans *Source*, choisis la branche `main` et le dossier `/ (root)`.
3. Enregistre : le site sera servi à une adresse du type
   `https://liza-bsa.github.io/IPTV/`.

## Personnaliser la sélection de chaînes
Dans `app.js`, la constante `PLAYLIST_URL` pointe vers :
```
https://iptv-org.github.io/iptv/countries/fr.m3u
```
Tu peux la remplacer par une autre playlist du même projet (par exemple
`.../categories/news.m3u`, `.../languages/fra.m3u`), ou par ta propre playlist
`.m3u` hébergée dans le dépôt (ex: `channels.m3u`) si tu veux composer
toi-même la liste exacte des chaînes (France 2, France 3, Arte, etc.).

## À savoir
- Ce sont des flux publics tiers répertoriés par iptv-org : certains peuvent être
  hors ligne, géo-restreints ou changer d'adresse sans préavis. Le site gère
  l'erreur proprement (message affiché) si un flux ne répond pas.
- Aucune vidéo n'est hébergée dans ce dépôt — on ne fait que lire des liens
  publics, dans un lecteur côté client.

## Pistes d'évolution
- Grouper les chaînes par bouquet (régional / national) avec des onglets.
- Ajouter une grille de programme (EPG) via `iptv-org/epg`.
- Mémoriser la dernière chaîne regardée (`localStorage`).
- Ajouter une playlist "favoris" éditable.
