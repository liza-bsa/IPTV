# Télé Libre — interface IPTV

Interface web façon décodeur TV : une chaîne joue en plein écran en permanence, et un
tiroir de chaînes coulisse depuis la gauche par-dessus la vidéo (qui continue de jouer)
pour naviguer et changer de chaîne sans jamais quitter le direct. La liste de chaînes est
chargée en direct depuis la playlist publique **iptv-org/iptv** (licence CC0), filtrée sur
la France.

## Commandes
- **Flèches haut/bas** (ou les boutons ▲▼ à l'écran) : zapper d'une chaîne à l'autre.
- **Entrée** / **M** (ou le bouton « ☰ Chaînes ») : ouvrir/fermer le tiroir des chaînes.
- **Échap** (ou cliquer en dehors du tiroir) : fermer le tiroir.
- **Chiffres** : taper un numéro de chaîne (comme sur une télécommande) pour y sauter
  directement, validé après une courte pause.
- Dans le tiroir : recherche, filtre par genre, clic sur une chaîne pour en changer — le
  tiroir reste ouvert pour continuer à naviguer, la chaîne change derrière en direct.

## Fichiers
- `index.html` — structure de la page
- `style.css` — habillage visuel
- `app.js` — récupération/parsing de la playlist M3U, lecture, tiroir, zapping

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
