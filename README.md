# Et si... ? — Studio vidéo TikTok

Une appli web pour créer des vidéos verticales (1080×1920) **en 3D réaliste** du type
**« Qu'est-ce qui se passerait si... ? »** avec des personnages humains articulés style film d'animation
(marche, course, sauts, chutes réalistes), un rendu HDR (reflets du ciel, halo lumineux, nuages, ombres douces),
une caméra cinéma, des effets à particules (feu, explosions, fumée, étincelles, tsunami...),
des sous-titres animés mot par mot, de la musique et des bruitages.
Les scénarios fournis durent **plus d'une minute**.

Exemple : *« Qu'est-ce qui se passerait s'il n'y avait plus d'air sur Terre pendant 10 secondes ? »*
→ ciel noir, silence total, oiseaux qui tombent, océans qui bouillent, tempête au retour de l'air...

### Deux styles de vidéo

- **Cinéma « What if? »** (par défaut) : caméra à hauteur d'homme qui avance derrière les personnages
  sur une grande avenue vers la skyline, texte élégant à empattements, chrono « TEMPS ÉCOULÉ » au millième
  avec anneau de progression, compte à rebours pendant l'intro. Les personnages se retournent vers la
  caméra quand il se passe quelque chose.
- **TikTok classique** : gros sous-titres avec contour, emojis géants, caméra de face.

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
| `js/three/character3d.js` | Personnages humains 3D articulés (visages, coiffures, couleurs de peau variées) |
| `js/three/poses.js` | Animations : marche, course, sauts, chutes, étouffement, danse... |
| `js/three/world3d.js` | Décors 3D, rendu HDR + halo, caméra, particules (tsunami, météorites, feu...) |
| `js/three/textures.js` | Textures générées (visages, fenêtres, planète...) |
| `js/scenarios.js` | Scénarios prêts à l'emploi |
| `js/player.js` | Timeline, sous-titres, intro / fin, lecture |
| `js/audio.js` | Musique et bruitages générés (Web Audio) |
| `js/app.js` | Interface, éditeur, export vidéo |

Ton projet est sauvegardé automatiquement dans le navigateur.
