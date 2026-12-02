# Série Studio — épisodes TikTok qui se suivent

Une appli web pour créer des vidéos verticales (1080×1920) **en 3D réaliste** sous forme de **série** :
chaque vidéo est un épisode qui reprend là où le précédent s'est arrêté, avec les mêmes personnages.
Histoires absurdes façon « brainrot », intro « Épisode N », « Précédemment… », et fin « À suivre… ».

Série fournie : **Le Roi Pigeon — saison 1** (6 épisodes de plus d'une minute) :
1. L'atterrissage — un pigeon géant couronné devient Roi de la ville
2. Le canard des profondeurs — un canard en plastique géant sort de la mer
3. Le prof requin — un requin en baskets devient prof de sport
4. La pluie de baguettes — il pleut du pain (puis des vaches)
5. Le croissant de l'espace — un croissant-OVNI enlève le Roi
6. La grande T-pose — final de saison… et suspense pour la saison 2

### Créer la suite

- Remplis **Série**, **Épisode n°**, **Titre**, **Précédemment…** et **Prochain épisode**.
- Le bouton **➕ Créer l'épisode suivant** charge l'épisode suivant s'il existe, sinon prépare un nouvel
  épisode qui reprend la fin du précédent (le résumé est rempli automatiquement).
- La consigne **🤖 IA** demande à ChatGPT / Claude d'écrire l'épisode qui suit, avec un cliffhanger.

## Lancer l'appli

Rien à installer : ouvre `index.html` dans **Chrome** ou **Edge** (sur ordinateur).

Pour la mettre en ligne gratuitement : GitHub → *Settings* → *Pages* → publier la branche,
puis ouvrir l'adresse donnée.

## Utilisation

1. Choisis un **scénario prêt** dans le menu en haut (air, rotation de la Terre, gravité, Lune, Soleil, saut géant),
   ou clique sur **+ Nouveau**.
2. Écris ta question, puis modifie les **scènes** :
   - **Chrono** affiché (ex. `3 s`, `1 jour`)
   - **Texte** (sous-titre animé)
   - **Emoji** géant
   - **Décor** : ville, campagne, plage, désert, espace
   - **Ciel** : jour, nuit, noir, orage, rouge… ou une transition (jour → noir)
   - **Personnages** : se promènent, paniquent, étouffent, flottent, sont projetés, gèlent, dansent…
   - **Effets** : oiseaux qui tombent, eau qui bout, tsunami, météorites, vent, silence, immeubles qui s'effondrent…
3. Appuie sur ▶ (ou Espace) pour l'aperçu. Clique sur le bouton d'une scène pour y aller directement.
4. Le compteur ⏱ à côté de « Scènes » devient vert au-delà d'une minute. Le bouton
   **Passer à 1 min+** rallonge automatiquement les scènes.
5. **Exporter la vidéo** : la vidéo est enregistrée en temps réel (MP4 sur Chrome récent, sinon WebM),
   puis un bouton de téléchargement apparaît. Garde l'onglet visible pendant l'export.
   Si l'aperçu saccade, choisis la **Qualité 3D** « Moyenne » ou « Rapide ».

### La voix

- Coche **🎙️ Enregistrer ma voix** pour lire les sous-titres au micro pendant l'export.
- Ou bien clique sur **Copier le texte** et utilise la synthèse vocale intégrée à TikTok.
- L'option « Voix (aperçu) » lit le texte avec la voix du navigateur, mais seulement pendant l'aperçu.

### Générer un scénario avec une IA

Dans « 🤖 Créer un scénario avec une IA », copie la consigne, colle-la dans ChatGPT / Claude,
puis colle le JSON obtenu dans la zone d'import.

## Structure

| Fichier | Rôle |
| --- | --- |
| `js/vendor/three.min.js` | Moteur 3D Three.js (r149, licence MIT) |
| `js/catalog.js` | Liste des décors / actions / effets + effets 2D par-dessus l'image |
| `js/three/character3d.js` | Personnages humains 3D à silhouette fine et formes lisses (visages, coiffures, peaux variées) |
| `js/three/poses.js` | Animations : marche, course, sauts, chutes, étouffement, danse... |
| `js/three/world3d.js` | Décors 3D, rendu HDR + halo, caméra, particules (tsunami, météorites, feu...) |
| `js/three/props.js` | Arbres, buissons, montagnes, animaux (vache, chien, oiseaux) |
| `js/three/textures.js` | Textures générées (visages, fenêtres, planète...) |
| `js/scenarios.js` | Scénarios prêts à l'emploi |
| `js/player.js` | Timeline, sous-titres, intro / fin, lecture |
| `js/audio.js` | Musique et bruitages générés (Web Audio) |
| `js/app.js` | Interface, éditeur, export vidéo |

Ton projet est sauvegardé automatiquement dans le navigateur.
