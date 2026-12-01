// Scénarios prêts à l'emploi.
// Chaque scène : label (chrono affiché), text (sous-titre), dur (secondes), bg (décor), sky (ciel),
// action (personnages), count (nb de personnages), emoji, fx (effets).
const PRESETS = [
  {
    id: 'air',
    question: "il n'y avait plus d'air sur Terre pendant 10 secondes ?",
    scenes: [
      { label: '0 s', text: 'Une journée normale. Tout le monde se balade tranquillement...', dur: 3.5, bg: 'city', sky: 'day', action: 'walk', count: 5, emoji: '', fx: ['birds', 'cars', 'sun'] },
      { label: '0 s', text: "Et d'un coup... TOUT l'air de la planète disparaît !", dur: 3, bg: 'city', sky: 'day', action: 'surprise', count: 5, emoji: '💨', fx: ['flash', 'shake', 'sun'] },
      { label: '1 s', text: 'Le ciel devient NOIR en plein jour : sans air, la lumière du Soleil ne se diffuse plus.', dur: 4.5, bg: 'city', sky: 'day>black', action: 'lookup', count: 5, emoji: '🌑', fx: ['stars', 'sun'] },
      { label: '1 s', text: 'Silence total. Le son a besoin d\'air pour voyager : plus aucun bruit !', dur: 3.5, bg: 'city', sky: 'black', action: 'surprise', count: 5, emoji: '🔇', fx: ['silence', 'stars', 'sun'] },
      { label: '2 s', text: 'La pression chute : tes tympans pourraient éclater !', dur: 3.5, bg: 'city', sky: 'black', action: 'panic', count: 5, emoji: '👂', fx: ['shake', 'stars', 'sun'] },
      { label: '3 s', text: 'Les oiseaux et les avions tombent : plus rien pour les porter dans le ciel.', dur: 4, bg: 'country', sky: 'black', action: 'panic', count: 4, emoji: '✈️', fx: ['birds_fall', 'plane_fall', 'stars', 'sun'] },
      { label: '4 s', text: "L'eau des océans se met à BOUILLIR, même froide, à cause de la pression nulle.", dur: 4, bg: 'ocean', sky: 'black', action: 'surprise', count: 4, emoji: '🌊', fx: ['boil', 'stars', 'sun'] },
      { label: '5 s', text: "Tous les feux s'éteignent : pas d'oxygène, pas de flammes.", dur: 3.5, bg: 'country', sky: 'black', action: 'surprise', count: 4, emoji: '🔥', fx: ['fire_out', 'stars'] },
      { label: '6 s', text: "Les coups de soleil arrivent en quelques secondes : plus aucune protection contre les UV.", dur: 4, bg: 'desert', sky: 'black', action: 'hot', count: 5, emoji: '☀️', fx: ['sun_hot', 'heat', 'stars'] },
      { label: '8 s', text: "On retient sa respiration... 10 secondes, le corps humain peut tenir !", dur: 4, bg: 'city', sky: 'black', action: 'choke', count: 5, emoji: '🫁', fx: ['stars', 'sun'] },
      { label: '10 s', text: "L'air revient d'un coup... et crée des vents plus violents qu'un ouragan !", dur: 4, bg: 'city', sky: 'black>day', action: 'flyaway', count: 5, emoji: '🌪️', fx: ['wind', 'shake', 'cars_fly', 'cracks'] },
      { label: 'Après', text: '10 secondes sans air, et la planète serait méconnaissable. Heureusement, c\'est impossible !', dur: 4, bg: 'city', sky: 'storm', action: 'ko', count: 5, emoji: '😵', fx: ['collapse', 'rain'] },
    ],
  },
  {
    id: 'rotation',
    question: "la Terre arrêtait de tourner d'un coup ?",
    scenes: [
      { label: 'Avant', text: "À l'équateur, la Terre tourne à 1 670 km/h. Tu ne le sens même pas.", dur: 4, bg: 'space', sky: 'space', action: 'idle', count: 4, emoji: '🌍', fx: [] },
      { label: '0 s', text: "Et si elle s'arrêtait net ? Tout ce qui n'est pas attaché continue d'avancer...", dur: 3.5, bg: 'city', sky: 'day', action: 'surprise', count: 5, emoji: '🛑', fx: ['shake', 'flash'] },
      { label: '1 s', text: 'Les gens, les voitures, les arbres : tout est projeté vers l\'est plus vite qu\'un avion de chasse !', dur: 4.5, bg: 'city', sky: 'day', action: 'flyaway', count: 5, emoji: '🚀', fx: ['wind', 'cars_fly', 'shake'] },
      { label: '1 min', text: 'Les océans déferlent sur les continents : des tsunamis de plusieurs kilomètres.', dur: 4.5, bg: 'ocean', sky: 'storm', action: 'panic', count: 4, emoji: '🌊', fx: ['tsunami', 'rain', 'shake'] },
      { label: '1 jour', text: 'Les immeubles s\'effondrent sous les vents et les séismes.', dur: 4, bg: 'city', sky: 'storm', action: 'panic', count: 4, emoji: '🏚️', fx: ['collapse', 'wind', 'shake'] },
      { label: '6 mois', text: 'Une journée durerait maintenant 6 mois... avec une chaleur infernale.', dur: 4, bg: 'desert', sky: 'red', action: 'hot', count: 4, emoji: '🥵', fx: ['sun_hot', 'heat'] },
      { label: '1 an', text: '...et une nuit de 6 mois, glaciale, de l\'autre côté de la planète.', dur: 4, bg: 'country', sky: 'night', action: 'freeze', count: 4, emoji: '🥶', fx: ['snow', 'ice', 'moon'] },
      { label: 'Fin', text: 'Bonne nouvelle : la Terre ralentit, mais de seulement 2 millisecondes par siècle.', dur: 4, bg: 'city', sky: 'day', action: 'cheer', count: 5, emoji: '😮‍💨', fx: ['birds'] },
    ],
  },
  {
    id: 'gravite',
    question: 'la gravité disparaissait pendant 5 secondes ?',
    scenes: [
      { label: '0 s', text: 'Une journée normale au parc...', dur: 3, bg: 'country', sky: 'day', action: 'walk', count: 5, emoji: '', fx: ['birds', 'sun'] },
      { label: '0 s', text: 'La gravité disparaît. La Terre tourne toujours... donc tu décolles !', dur: 4, bg: 'country', sky: 'day', action: 'float', count: 5, emoji: '🎈', fx: ['float_objects', 'sun'] },
      { label: '1 s', text: 'Voitures, rochers, vaches : tout ce qui n\'est pas fixé s\'envole.', dur: 4, bg: 'city', sky: 'day', action: 'float', count: 4, emoji: '🐄', fx: ['cars_float', 'float_objects'] },
      { label: '2 s', text: "L'air et l'eau des océans commencent à s'échapper vers l'espace.", dur: 4, bg: 'ocean', sky: 'day>night', action: 'float', count: 4, emoji: '💧', fx: ['float_objects', 'stars'] },
      { label: '5 s', text: 'Et quand la gravité revient... TOUT retombe en même temps !', dur: 4, bg: 'city', sky: 'day', action: 'fall', count: 5, emoji: '💥', fx: ['meteor', 'shake'] },
      { label: 'Après', text: "Le bilan : des dégâts partout. Il vaut mieux qu'elle reste, la gravité !", dur: 4, bg: 'city', sky: 'storm', action: 'ko', count: 5, emoji: '🍎', fx: ['cracks'] },
    ],
  },
  {
    id: 'lune',
    question: 'la Lune disparaissait ?',
    scenes: [
      { label: 'Ce soir', text: 'Une belle nuit de pleine lune...', dur: 3, bg: 'ocean', sky: 'night', action: 'idle', count: 4, emoji: '🌕', fx: ['moon'] },
      { label: '0 s', text: 'Pouf ! La Lune disparaît.', dur: 3, bg: 'ocean', sky: 'night', action: 'surprise', count: 4, emoji: '😳', fx: ['moon_gone'] },
      { label: '1 nuit', text: 'Les nuits deviennent beaucoup plus sombres. Plein d\'animaux nocturnes sont perdus.', dur: 4.5, bg: 'country', sky: 'black', action: 'lookup', count: 4, emoji: '🦉', fx: ['stars'] },
      { label: '1 jour', text: 'Les marées deviennent minuscules : les plages et les océans changent complètement.', dur: 4.5, bg: 'ocean', sky: 'day', action: 'surprise', count: 4, emoji: '🌊', fx: ['sun'] },
      { label: '1 000 ans', text: "Sans la Lune, l'axe de la Terre vacille : des saisons complètement folles !", dur: 4.5, bg: 'country', sky: 'storm', action: 'freeze', count: 4, emoji: '❄️', fx: ['snow', 'ice', 'wind'] },
      { label: '...', text: 'Puis des canicules extrêmes...', dur: 3, bg: 'desert', sky: 'red', action: 'hot', count: 4, emoji: '🔥', fx: ['sun_hot', 'heat'] },
      { label: 'Fin', text: 'La Lune, c\'est un peu le stabilisateur de notre planète. Merci la Lune !', dur: 4, bg: 'ocean', sky: 'night', action: 'cheer', count: 4, emoji: '🌙', fx: ['moon', 'stars'] },
    ],
  },
  {
    id: 'saut',
    question: 'tous les humains sautaient en même temps ?',
    scenes: [
      { label: 'Prêts ?', text: '8 milliards de personnes, au même endroit, prêtes à sauter...', dur: 4, bg: 'country', sky: 'day', action: 'idle', count: 7, emoji: '🌍', fx: ['sun'] },
      { label: '3, 2, 1...', text: 'SAUTEZ !', dur: 3, bg: 'country', sky: 'day', action: 'jump', count: 7, emoji: '🦘', fx: ['sun'] },
      { label: '0,5 s', text: "La Terre bouge... d'à peine un millième de la largeur d'un atome.", dur: 4, bg: 'space', sky: 'space', action: 'jump', count: 5, emoji: '🔬', fx: [] },
      { label: '1 s', text: "À l'atterrissage, un petit séisme se fait sentir... juste autour de vous.", dur: 4, bg: 'country', sky: 'day', action: 'surprise', count: 7, emoji: '📳', fx: ['shake', 'birds'] },
      { label: 'Après', text: 'Le vrai problème ? Rentrer chez soi : le plus gros embouteillage de l\'histoire !', dur: 4.5, bg: 'city', sky: 'sunset', action: 'panic', count: 7, emoji: '🚗', fx: ['cars'] },
      { label: 'Fin', text: 'Bref : la Terre ne sentirait presque rien. Mais ça ferait une sacrée fête !', dur: 4, bg: 'city', sky: 'night', action: 'dance', count: 6, emoji: '🎉', fx: ['stars'] },
    ],
  },
  {
    id: 'soleil',
    question: 'le Soleil s\'éteignait d\'un coup ?',
    scenes: [
      { label: '0 s', text: 'Le Soleil s\'éteint... mais tu ne le remarques pas tout de suite !', dur: 4, bg: 'country', sky: 'day', action: 'idle', count: 4, emoji: '☀️', fx: ['sun', 'birds'] },
      { label: '8 min', text: 'Sa lumière met 8 minutes à arriver. Et là... noir total.', dur: 4, bg: 'country', sky: 'day>black', action: 'surprise', count: 4, emoji: '🌑', fx: ['stars'] },
      { label: '1 semaine', text: 'La température chute sous les -15 °C partout sur Terre.', dur: 4, bg: 'city', sky: 'black', action: 'freeze', count: 5, emoji: '🥶', fx: ['snow', 'ice', 'stars'] },
      { label: '1 an', text: 'Les océans gèlent en surface, les plantes meurent sans lumière...', dur: 4, bg: 'ocean', sky: 'black', action: 'freeze', count: 4, emoji: '🧊', fx: ['ice', 'snow', 'stars'] },
      { label: 'Fin', text: "Heureusement, le Soleil a encore 5 milliards d'années devant lui !", dur: 4, bg: 'country', sky: 'black>day', action: 'cheer', count: 5, emoji: '😎', fx: ['sun', 'birds'] },
    ],
  },
];

const DEFAULT_SETTINGS = {
  intro: true,
  outro: true,
  outroText: 'Et toi, tu ferais quoi ? Dis-le en commentaire 👇',
  music: true,
  sfx: true,
  voice: false,
};
