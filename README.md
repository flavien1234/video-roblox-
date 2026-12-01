# Et si... ? — Studio vidéo TikTok

Une appli web pour créer des vidéos verticales (1080×1920) du type
**« Qu'est-ce qui se passerait si... ? »** avec des personnages en blocs
façon jeu de construction, des sous-titres animés mot par mot, de la musique et des bruitages.

Exemple : *« Qu'est-ce qui se passerait s'il n'y avait plus d'air sur Terre pendant 10 secondes ? »*
→ ciel noir, silence total, oiseaux qui tombent, océans qui bouillent, tempête au retour de l'air...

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
4. **Exporter la vidéo** : la vidéo est enregistrée en temps réel (MP4 sur Chrome récent, sinon WebM),
   puis un bouton de téléchargement apparaît. Garde l'onglet visible pendant l'export.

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
| `js/characters.js` | Dessin des personnages en blocs et de leurs expressions |
| `js/world.js` | Décors, actions des personnages, effets spéciaux |
| `js/scenarios.js` | Scénarios prêts à l'emploi |
| `js/player.js` | Timeline, sous-titres, intro / fin, lecture |
| `js/audio.js` | Musique et bruitages générés (Web Audio) |
| `js/app.js` | Interface, éditeur, export vidéo |

Ton projet est sauvegardé automatiquement dans le navigateur.
