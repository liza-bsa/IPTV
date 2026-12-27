# Télé Libre — interface IPTV gratuite

Interface web en grille avec lecteur modal pour parcourir et regarder des chaînes TV publiques gratuites directement dans le navigateur (sans serveur ni build, prête pour GitHub Pages).

Les listes de chaînes sont chargées en direct depuis **iptv-org/iptv** (CC0), avec possibilité d'ajouter d'autres playlists publiques légales (comme **Free-TV/IPTV**) ou tes propres fichiers `.m3u` / `.m3u8`.

## Fonctionnalités
- **Bouquet par défaut « Tout FR »** : fusion dédoublonnée de la France, de la francophonie, Pluto TV FR, Rakuten TV FR, BFM / RMC et Trace+.
- **Accès rapide par catégories** : Films, Séries, Cinéma classique, Documentaires, Animation, Enfants, Comédie, Sport, Musique, Info, Divertissement, Culture, Science, Cuisine, Voyage, Monde entier (10 000+ chaînes), etc.
- **Plateformes gratuites (FAST)** : Pluto TV, Rakuten TV, Samsung TV Plus, Roku, Tubi, Plex, Trace+ (FR, US, UK, CA, DE, ES, IT).
- **Sélecteur par pays et par langue** : Belgique, Suisse, Canada, Maghreb, Afrique francophone, Outre-mer, Royaume-Uni, États-Unis, Espagne, Allemagne, Italie, Japon, Corée, etc.
- **Favoris & historique** : étoile `★` sur chaque chaîne et onglet « Récents » enregistrés dans `localStorage`.
- **Import « + Source »** : ajout d'une URL `.m3u` / `.m3u8`, import d'un fichier local, et préréglages `Free-TV/IPTV` en 1 clic.
- **Lecteur modal amélioré** : indicateur de chargement, reprise automatique en cas d'erreur réseau/média HLS, zapping précédent/suivant (`‹`/`›` ou `←`/`→`), sélecteur de qualité et de piste audio, copie du flux, gestion des liens externes (YouTube/Dailymotion/pages web).
- **Filtres utiles** : recherche instantanée, catégories traduites en français avec compteurs, filtre `HTTPS seul` (utile sur GitHub Pages), masquage des chaînes hors ligne détectées dans la session, et pagination fluide pour les grosses listes mondiales.

## Fichiers
- `index.html` — structure de la page et modales (lecteur + sources)
- `style.css` — thème sombre/ambre responsive
- `sources.js` — catalogue des bouquets (`iptv-org/iptv`, `Free-TV/IPTV`) et traduction des genres
- `app.js` — parsing M3U robuste, fusion/dédoublonnage, favoris, import, lecture HLS

## Ajouter ses propres sources
- **Depuis l'interface** : clique sur **« + Source »** pour coller une URL `.m3u`/`.m3u8` ou importer un fichier local.
- **En dur dans le dépôt** : place un fichier `channels.m3u` à la racine et ajoute son entrée dans le tableau `BOUQUETS` de `sources.js`.

## Activer GitHub Pages
1. Sur GitHub, va dans **Settings → Pages** du dépôt.
2. Dans *Source*, choisis la branche `main` et le dossier `/ (root)`.
3. Enregistre : le site sera servi à `https://liza-bsa.github.io/IPTV/`.

## À savoir
- Aucune vidéo n'est hébergée dans ce dépôt : ce sont des liens publics tiers. Certains flux peuvent être hors ligne, géo-restreints ou bloqués en `http://` depuis une page `https://`.
- Ce projet ne scrape pas de sites de streaming protégés ou non autorisés.
